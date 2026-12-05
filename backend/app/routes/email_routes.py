from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from app.config import FRONTEND_URL, SESSION_SECRET
from app.gmail.fetcher import (
    GmailRateLimitError,
    fetch_all_emails,
    fetch_emails_page,
    get_gmail_profile,
)
from app.gmail.oauth import (
    create_oauth_flow,
    disconnect_credentials,
    get_credentials,
    save_credentials,
)
from app.gmail.sender import send_gmail_message
from app.ml.predict import predict_spam
from app.schemas.email_schemas import (
    AnalyzeEmailRequest,
    PasswordLoginRequest,
    SendEmailRequest,
)
from app.services.activity_db import (
    authenticate_password_user,
    ensure_user_present,
    get_activity_snapshot,
    log_activity,
    record_user_login,
    record_user_logout,
    record_user_scan_stats,
    register_password_user,
)
from app.services.llm_services import analyze_email, build_fallback_analysis

router = APIRouter()

_TOKEN_SERIALIZER = URLSafeTimedSerializer(SESSION_SECRET, salt="mailguard-auth-v1")
_TOKEN_MAX_AGE = 60 * 60 * 24 * 7  # 7 days


def _create_auth_token(gmail_email: str | None = None, local_email: str | None = None) -> str:
    return _TOKEN_SERIALIZER.dumps({
        "gmail_user_email": gmail_email,
        "local_user_email": local_email,
    })


def _get_auth_context(request: Request) -> tuple[str | None, str | None]:
    """Read session identity from Bearer token first, then cookie session."""
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        raw_token = auth_header[7:].strip()
        if raw_token:
            try:
                data = _TOKEN_SERIALIZER.loads(raw_token, max_age=_TOKEN_MAX_AGE)
                return data.get("gmail_user_email"), data.get("local_user_email")
            except (BadSignature, SignatureExpired):
                pass

    return (
        request.session.get("gmail_user_email"),
        request.session.get("local_user_email"),
    )


def _get_current_user_email(credentials) -> str | None:
    if not credentials:
        return None
    try:
        profile = get_gmail_profile(credentials)
        return profile.get("email_address") or None
    except Exception:
        return None


def _attach_spam_assessment(email: dict) -> dict:
    """Compute spam percentage and URL risk before setting the final SPAM/HAM decision."""
    email_text = f"{email.get('subject', '')}\n{email.get('body', '') or email.get('snippet', '')}"
    assessment = predict_spam(email_text)

    enriched = dict(email)
    enriched["spam_percentage"] = assessment["spam_percentage"]
    enriched["ml_spam_percentage"] = assessment["ml_spam_percentage"]
    enriched["ham_percentage"] = assessment["ham_percentage"]
    enriched["threshold_percentage"] = assessment["threshold_percentage"]
    enriched["risk_level"] = assessment["risk_level"]
    enriched["spam_prediction"] = assessment["prediction"]
    enriched["spam_label"] = assessment["label"]
    enriched["security_check"] = assessment["security_check"]
    return enriched


# Start Google OAuth login
@router.get("/auth/login")
def login(request: Request):
    try:
        flow = create_oauth_flow()

        authorization_url, state = flow.authorization_url(
            access_type="offline",
            include_granted_scopes="true",
            prompt="consent",
        )

        request.session["oauth_state"] = state
        request.session["oauth_code_verifier"] = flow.code_verifier

        return RedirectResponse(authorization_url)
    except Exception as error:
        log_activity(
            event_type="LOGIN_FAILED",
            status="ERROR",
            summary="Failed to start Google OAuth login",
            details=str(error),
        )
        params = urlencode({"auth": "error", "message": str(error)})
        return RedirectResponse(f"{FRONTEND_URL.rstrip('/')}/?{params}")


# Handle Google OAuth callback
@router.get("/auth/callback")
def auth_callback(request: Request):
    state = request.session.get("oauth_state")
    code_verifier = request.session.get("oauth_code_verifier")

    if not state or not code_verifier:
        log_activity(
            event_type="LOGIN_FAILED",
            status="ERROR",
            summary="OAuth callback missing state or PKCE code verifier",
        )
        params = urlencode({"auth": "error", "message": "Missing OAuth state or code verifier"})
        return RedirectResponse(f"{FRONTEND_URL.rstrip('/')}/?{params}")

    try:
        flow = create_oauth_flow(
            state=state,
            code_verifier=code_verifier,
        )
        flow.fetch_token(authorization_response=str(request.url))

        user_email = _get_current_user_email(flow.credentials) or "unknown@gmail"
        record_user_login(user_email)
        save_credentials(flow.credentials, user_email)

        local_email = request.session.get("local_user_email")
        request.session.pop("oauth_state", None)
        request.session.pop("oauth_code_verifier", None)
        request.session["gmail_user_email"] = user_email

        auth_token = _create_auth_token(gmail_email=user_email, local_email=local_email)

        log_activity(
            event_type="LOGIN",
            status="SUCCESS",
            user_email=user_email,
            summary=f"User {user_email} signed in via Google OAuth2",
        )

        return RedirectResponse(f"{FRONTEND_URL.rstrip('/')}/?auth=connected#token={auth_token}")
    except Exception as error:
        log_activity(
            event_type="LOGIN_FAILED",
            status="ERROR",
            summary="Google OAuth token exchange failed",
            details=str(error),
        )
        params = urlencode({"auth": "error", "message": str(error)})
        return RedirectResponse(f"{FRONTEND_URL.rstrip('/')}/?{params}")


@router.post("/auth/password-login")
def password_login(payload: PasswordLoginRequest, request: Request):
    try:
        result = authenticate_password_user(payload.email, payload.password)
    except ValueError as error:
        log_activity(
            event_type="LOGIN_FAILED",
            status="ERROR",
            user_email=payload.email.strip().lower(),
            summary="Email/password sign-in failed",
            details=str(error),
        )
        raise HTTPException(status_code=401, detail=str(error))

    email = result["email"]
    gmail_email, _ = _get_auth_context(request)
    request.session["local_user_email"] = email
    auth_token = _create_auth_token(gmail_email=gmail_email, local_email=email)
    log_activity(
        event_type="LOGIN",
        status="SUCCESS",
        user_email=email,
        summary=f"User {email} signed in with email & password",
        details={"auth_method": "password", "new_account": False},
    )

    return {
        "authenticated": True,
        "auth_method": "password",
        "gmail_connected": bool(get_credentials(gmail_email)),
        "auth_token": auth_token,
        "profile": {"email_address": email},
    }


@router.post("/auth/password-register")
def password_register(payload: PasswordLoginRequest, request: Request):
    try:
        result = register_password_user(payload.email, payload.password)
    except ValueError as error:
        log_activity(
            event_type="LOGIN_FAILED",
            status="ERROR",
            user_email=payload.email.strip().lower(),
            summary="New account sign-up failed",
            details=str(error),
        )
        raise HTTPException(status_code=400, detail=str(error))

    email = result["email"]
    gmail_email, _ = _get_auth_context(request)
    request.session["local_user_email"] = email
    auth_token = _create_auth_token(gmail_email=gmail_email, local_email=email)
    log_activity(
        event_type="LOGIN",
        status="SUCCESS",
        user_email=email,
        summary=f"New user {email} registered and signed in",
        details={"auth_method": "password", "new_account": True},
    )

    return {
        "authenticated": True,
        "auth_method": "password",
        "gmail_connected": bool(get_credentials(gmail_email)),
        "auth_token": auth_token,
        "profile": {"email_address": email},
    }


@router.get("/auth/status")
def auth_status(request: Request):
    gmail_email, local_email = _get_auth_context(request)
    credentials = get_credentials(gmail_email)

    if credentials:
        try:
            profile = get_gmail_profile(credentials)
            if profile.get("email_address"):
                ensure_user_present(profile["email_address"])
            return {
                "authenticated": True,
                "auth_method": "gmail",
                "gmail_connected": True,
                "profile": profile,
            }
        except Exception as error:
            return {
                "authenticated": True,
                "auth_method": "gmail",
                "gmail_connected": True,
                "profile": {"email_address": gmail_email},
                "warning": str(error),
            }

    if local_email:
        ensure_user_present(local_email)
        return {
            "authenticated": True,
            "auth_method": "password",
            "gmail_connected": False,
            "profile": {"email_address": local_email},
        }

    return {
        "authenticated": False,
        "auth_method": None,
        "gmail_connected": False,
        "profile": None,
    }


@router.post("/auth/logout")
def logout(request: Request):
    gmail_email, local_email = _get_auth_context(request)
    user_email = gmail_email or local_email
    request.session.clear()
    removed = disconnect_credentials(gmail_email)
    record_user_logout(user_email)
    log_activity(
        event_type="LOGOUT",
        status="SUCCESS",
        user_email=user_email,
        summary=f"User {user_email or 'session'} signed out",
        details={"token_removed": removed},
    )
    return {
        "authenticated": False,
        "disconnected": removed,
    }


# Fetch emails from Gmail (paginated or full account)
@router.get("/emails")
def get_emails(
    request: Request,
    limit: int = 25,
    page_token: str | None = None,
    fetch_all: bool = False,
    query: str | None = None,
    include_spam_trash: bool = False,
):
    if not 1 <= limit <= 100:
        raise HTTPException(
            status_code=400,
            detail="Limit must be between 1 and 100",
        )

    gmail_email, _ = _get_auth_context(request)
    credentials = get_credentials(gmail_email)
    if not credentials:
        raise HTTPException(
            status_code=401,
            detail="Gmail not connected. Visit /auth/login",
        )

    user_email = gmail_email or _get_current_user_email(credentials)

    try:
        if fetch_all:
            result = fetch_all_emails(
                credentials=credentials,
                batch_size=limit,
                query=query,
                include_spam_trash=include_spam_trash,
            )
        else:
            result = fetch_emails_page(
                credentials=credentials,
                limit=limit,
                page_token=page_token,
                query=query,
                include_spam_trash=include_spam_trash,
            )

        scored_emails = [_attach_spam_assessment(email) for email in result["emails"]]
        spam_count = sum(1 for item in scored_emails if item["spam_prediction"] == "SPAM")
        ham_count = len(scored_emails) - spam_count
        suspicious_url_count = sum(
            1 for item in scored_emails if item["security_check"].get("is_suspicious")
        )

        record_user_scan_stats(user_email, len(scored_emails), spam_count, ham_count)
        log_activity(
            event_type="FETCH_EMAILS",
            status="SUCCESS",
            user_email=user_email,
            summary=f"Scanned {len(scored_emails)} emails ({spam_count} SPAM, {ham_count} NON-SPAM)",
            details={
                "total": len(scored_emails),
                "spam_count": spam_count,
                "ham_count": ham_count,
                "suspicious_url_count": suspicious_url_count,
                "query": query or "",
                "include_spam_trash": include_spam_trash,
                "has_next_page": bool(result["next_page_token"]),
            },
        )

        return {
            "total": len(scored_emails),
            "spam_count": spam_count,
            "ham_count": ham_count,
            "suspicious_url_count": suspicious_url_count,
            "next_page_token": result["next_page_token"],
            "result_size_estimate": result["result_size_estimate"],
            "emails": scored_emails,
        }

    except GmailRateLimitError as error:
        log_activity(
            event_type="RATE_LIMIT",
            status="WARNING",
            user_email=user_email,
            summary="Gmail API quota rate limit reached during fetch",
            details=str(error),
        )
        raise HTTPException(
            status_code=429,
            detail=str(error),
        )
    except Exception as error:
        log_activity(
            event_type="ERROR",
            status="ERROR",
            user_email=user_email,
            summary="Failed to fetch emails from Gmail",
            details=str(error),
        )
        raise HTTPException(
            status_code=500,
            detail=str(error),
        )


@router.post("/emails/analyze")
def analyze_single_email(payload: AnalyzeEmailRequest, request: Request):
    gmail_email, local_email = _get_auth_context(request)
    user_email = gmail_email or local_email

    email_dict = payload.model_dump()
    email_text = f"{payload.subject}\n{payload.body or payload.snippet}"
    spam_assessment = predict_spam(email_text)

    ai_error = None
    ai_source = "groq"
    try:
        analysis = analyze_email(email_dict, spam_info=spam_assessment)
    except Exception as error:
        ai_error = str(error)
        ai_source = "fallback"
        analysis = build_fallback_analysis(email_dict, spam_info=spam_assessment)

    log_activity(
        event_type="ANALYZE_EMAIL",
        status="WARNING" if ai_source == "fallback" else "SUCCESS",
        user_email=user_email,
        summary=(
            f"Analyzed '{(payload.subject or '(No Subject)')[:60]}' -> "
            f"{spam_assessment['spam_percentage']}% ({spam_assessment['prediction']}) via {ai_source}"
        ),
        details={
            "sender": payload.sender,
            "spam_percentage": spam_assessment["spam_percentage"],
            "prediction": spam_assessment["prediction"],
            "ai_source": ai_source,
            "ai_error": ai_error,
        },
    )

    return {
        "email_id": payload.id,
        "spam_assessment": spam_assessment,
        "ai_analysis": analysis.model_dump(),
        "ai_source": ai_source,
        "ai_error": ai_error,
    }


@router.post("/emails/send")
def send_email_route(payload: SendEmailRequest, request: Request):
    gmail_email, _ = _get_auth_context(request)
    credentials = get_credentials(gmail_email)
    if not credentials:
        raise HTTPException(
            status_code=401,
            detail="Gmail not connected. Please Sign Out and Continue with Gmail to send emails.",
        )

    try:
        sent = send_gmail_message(
            credentials=credentials,
            to_email=payload.to,
            subject=payload.subject,
            body=payload.body,
            thread_id=payload.thread_id,
        )
        log_activity(
            event_type="SEND_EMAIL",
            status="SUCCESS",
            user_email=gmail_email,
            summary=f"Sent email to {payload.to} ({payload.subject[:50]})",
            details=sent,
        )
        return {
            "status": "sent",
            "id": sent.get("id"),
            "thread_id": sent.get("thread_id"),
        }
    except PermissionError as error:
        raise HTTPException(status_code=403, detail=str(error))
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception as error:
        log_activity(
            event_type="ERROR",
            status="ERROR",
            user_email=gmail_email,
            summary="Failed to send email via Gmail",
            details=str(error),
        )
        raise HTTPException(status_code=500, detail=str(error))


@router.get("/activity/logs")
def get_backend_activity(limit: int = 100, event_type: str | None = None):
    if not 1 <= limit <= 500:
        raise HTTPException(status_code=400, detail="Limit must be between 1 and 500")
    return get_activity_snapshot(limit=limit, event_type=event_type)
