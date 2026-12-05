import json
import time

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from app.gmail.parser import parse_email


class GmailRateLimitError(RuntimeError):
    """Raised when Gmail API quota/rate limit persists after retries."""


def _is_rate_limit_error(error) -> bool:
    if not isinstance(error, HttpError):
        return False
    status = getattr(error.resp, "status", None)
    if status == 429:
        return True
    if status == 403:
        content = str(error).lower()
        if "ratelimitexceeded" in content or "userratelimitexceeded" in content or "quota exceeded" in content:
            return True
        try:
            payload = json.loads(error.content.decode("utf-8"))
            reasons = [d.get("reason", "") for d in payload.get("error", {}).get("errors", [])]
            return any(r in ("rateLimitExceeded", "userRateLimitExceeded", "quotaExceeded") for r in reasons)
        except Exception:
            return False
    return False


def _execute_with_backoff(callable_fn, max_retries: int = 3):
    """Execute a Gmail API call with exponential backoff on rate limits."""
    delay = 2.0
    for attempt in range(max_retries + 1):
        try:
            return callable_fn()
        except HttpError as error:
            if _is_rate_limit_error(error):
                if attempt < max_retries:
                    time.sleep(delay)
                    delay = min(delay * 2.5, 20.0)
                    continue
                raise GmailRateLimitError(f"Gmail API error: {error}") from error
            raise RuntimeError(f"Gmail API error: {error}") from error


def get_gmail_profile(credentials):
    """Fetch the connected user's Gmail address and message totals."""
    service = build("gmail", "v1", credentials=credentials)
    profile = _execute_with_backoff(
        lambda: service.users().getProfile(userId="me").execute()
    )
    return {
        "email_address": profile.get("emailAddress", ""),
        "messages_total": profile.get("messagesTotal", 0),
        "threads_total": profile.get("threadsTotal", 0),
    }


def _fetch_messages_batch(service, message_refs):
    """Fetch and parse message IDs using Gmail batch requests with rate-limit retries."""
    if not message_refs:
        return []

    parsed_by_id = {}
    ordered_ids = [msg["id"] for msg in message_refs]
    pending_ids = list(ordered_ids)

    chunk_size = 25
    max_rounds = 4
    backoff = 2.0

    for round_idx in range(max_rounds):
        retry_ids = []
        rate_limited = False

        for start in range(0, len(pending_ids), chunk_size):
            chunk = pending_ids[start : start + chunk_size]

            def _callback(request_id, response, exception):
                nonlocal rate_limited
                if exception is None and response is not None:
                    parsed_by_id[request_id] = parse_email(response)
                elif _is_rate_limit_error(exception):
                    rate_limited = True
                    retry_ids.append(request_id)

            batch = service.new_batch_http_request(callback=_callback)
            for msg_id in chunk:
                batch.add(
                    service.users().messages().get(
                        userId="me",
                        id=msg_id,
                        format="full",
                    ),
                    request_id=msg_id,
                )

            try:
                batch.execute()
            except HttpError as error:
                if _is_rate_limit_error(error):
                    rate_limited = True
                    retry_ids.extend(mid for mid in chunk if mid not in parsed_by_id)
                else:
                    raise RuntimeError(f"Gmail API error: {error}") from error

        if not retry_ids:
            break

        if round_idx == max_retries_index(max_rounds) and rate_limited:
            raise GmailRateLimitError(
                "Gmail API rate limit exceeded while fetching email details. Please wait a moment and resume."
            )

        pending_ids = list(dict.fromkeys(retry_ids))
        time.sleep(backoff)
        backoff = min(backoff * 2.5, 20.0)

    return [parsed_by_id[mid] for mid in ordered_ids if mid in parsed_by_id]


def max_retries_index(max_rounds: int) -> int:
    return max_rounds - 1


def fetch_emails_page(
    credentials,
    limit: int = 25,
    page_token: str | None = None,
    query: str | None = None,
    include_spam_trash: bool = False,
):
    """
    Fetch one page of emails from the Gmail account (all mail unless filtered by query).
    Returns emails along with next_page_token for full-account pagination.
    """
    service = build("gmail", "v1", credentials=credentials)

    list_kwargs = {
        "userId": "me",
        "maxResults": limit,
        "includeSpamTrash": include_spam_trash,
    }
    if page_token:
        list_kwargs["pageToken"] = page_token
    if query and query.strip():
        list_kwargs["q"] = query.strip()

    results = _execute_with_backoff(
        lambda: service.users().messages().list(**list_kwargs).execute()
    )
    messages = results.get("messages", [])
    emails = _fetch_messages_batch(service, messages)

    return {
        "emails": emails,
        "next_page_token": results.get("nextPageToken"),
        "result_size_estimate": results.get("resultSizeEstimate", len(emails)),
    }


def fetch_all_emails(
    credentials,
    batch_size: int = 25,
    query: str | None = None,
    include_spam_trash: bool = False,
    page_delay_seconds: float = 1.2,
):
    """Fetch every matching email from the Gmail account with rate-limit safe pacing."""
    all_emails = []
    page_token = None
    total_estimate = 0

    while True:
        page = fetch_emails_page(
            credentials=credentials,
            limit=batch_size,
            page_token=page_token,
            query=query,
            include_spam_trash=include_spam_trash,
        )
        all_emails.extend(page["emails"])
        if not total_estimate:
            total_estimate = page["result_size_estimate"]
        page_token = page["next_page_token"]
        if not page_token:
            break
        if page_delay_seconds > 0:
            time.sleep(page_delay_seconds)

    return {
        "emails": all_emails,
        "next_page_token": None,
        "result_size_estimate": max(total_estimate, len(all_emails)),
    }


def fetch_latest_emails(credentials, limit=10):
    """Fetch latest emails (kept for backward compatibility)."""
    page = fetch_emails_page(credentials=credentials, limit=limit)
    return page["emails"]
