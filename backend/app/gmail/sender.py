import base64
from email.message import EmailMessage

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError


def send_gmail_message(
    credentials,
    to_email: str,
    subject: str,
    body: str,
    thread_id: str | None = None,
) -> dict:
    """Send an email through the authenticated user's Gmail account."""
    if not to_email or not to_email.strip():
        raise ValueError("Recipient email address is required.")

    msg = EmailMessage()
    msg["To"] = to_email.strip()
    msg["Subject"] = subject or "(No Subject)"
    msg.set_content(body or "")

    raw_bytes = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")
    payload = {"raw": raw_bytes}
    if thread_id:
        payload["threadId"] = thread_id

    try:
        service = build("gmail", "v1", credentials=credentials)
        sent = service.users().messages().send(userId="me", body=payload).execute()
        return {
            "id": sent.get("id"),
            "thread_id": sent.get("threadId"),
        }
    except HttpError as error:
        status = getattr(error.resp, "status", None)
        if status == 403 and "insufficient" in str(error).lower():
            raise PermissionError(
                "Gmail send permission not granted yet. Please Sign Out and reconnect with Gmail."
            ) from error
        raise RuntimeError(f"Gmail send error: {error}") from error
