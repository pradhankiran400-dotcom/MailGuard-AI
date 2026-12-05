import json
import os

from google_auth_oauthlib.flow import Flow
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request

from app.config import (
    CLIENT_SECRET_FILE,
    SCOPES,
)
from app.services.activity_db import (
    clear_user_gmail_token,
    get_user_gmail_token,
    save_user_gmail_token,
)

REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI", "http://localhost:8000/auth/callback")

# Allow http://localhost / http://127.0.0.1 OAuth callbacks in local development
if REDIRECT_URI.startswith(("http://localhost", "http://127.0.0.1")):
    os.environ.setdefault("OAUTHLIB_INSECURE_TRANSPORT", "1")
os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")


def create_oauth_flow(state=None, code_verifier=None):
    client_secret_json = (os.getenv("GOOGLE_CLIENT_SECRET_JSON") or "").strip()
    if client_secret_json:
        try:
            client_config = json.loads(client_secret_json)
        except json.JSONDecodeError as exc:
            raise RuntimeError(
                f"Invalid GOOGLE_CLIENT_SECRET_JSON format: {exc}"
            ) from exc
        flow = Flow.from_client_config(
            client_config,
            scopes=SCOPES,
            state=state,
            code_verifier=code_verifier,
            autogenerate_code_verifier=(code_verifier is None),
        )
    else:
        if not os.path.exists(CLIENT_SECRET_FILE):
            raise RuntimeError(
                "Google OAuth credentials are not configured on the server. "
                "Set GOOGLE_CLIENT_SECRET_JSON in Render Environment Variables."
            )
        flow = Flow.from_client_secrets_file(
            CLIENT_SECRET_FILE,
            scopes=SCOPES,
            state=state,
            code_verifier=code_verifier,
            autogenerate_code_verifier=(code_verifier is None),
        )

    flow.redirect_uri = REDIRECT_URI
    return flow


def get_credentials(user_email: str | None = None):
    """Load and refresh Gmail OAuth credentials strictly for the given session user."""
    if not user_email:
        return None

    token_json = get_user_gmail_token(user_email)
    if not token_json:
        return None

    creds = Credentials.from_authorized_user_info(json.loads(token_json), SCOPES)

    if creds and creds.expired and creds.refresh_token:
        creds.refresh(Request())
        save_credentials(creds, user_email)

    if creds and creds.valid:
        return creds

    return None


def save_credentials(creds, user_email: str):
    """Persist Gmail OAuth credentials for the specific user."""
    save_user_gmail_token(user_email, creds.to_json())


def disconnect_credentials(user_email: str | None = None) -> bool:
    """Remove stored OAuth token for the specific user."""
    return clear_user_gmail_token(user_email)
