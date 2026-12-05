
import base64
from datetime import datetime, timezone
from email.header import decode_header
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from html import unescape



class HTMLToText(HTMLParser):

    BLOCK_TAGS = {
        "p", "div", "br", "tr", "li",
        "h1", "h2", "h3", "h4", "hr"
    }

    SKIP_TAGS = {
        "style", "script", "head", "title"
    }

    def __init__(self):
        super().__init__()
        self.text_parts = []
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):

        if tag in self.SKIP_TAGS:
            self.skip_depth += 1
            return

        if self.skip_depth:
            return

        if tag in self.BLOCK_TAGS:
            self.text_parts.append("\n")

    def handle_endtag(self, tag):

        if tag in self.SKIP_TAGS and self.skip_depth:
            self.skip_depth -= 1
            return

        if self.skip_depth:
            return

        if tag in self.BLOCK_TAGS:
            self.text_parts.append("\n")

    def handle_data(self, data):

        if self.skip_depth:
            return

        text = data.strip()

        if text:
            self.text_parts.append(text)

    def get_text(self):
        return " ".join(self.text_parts).strip()



def decode_mime_header(value):
    if not value:
        return ""

    decoded_parts = []

    for part, encoding in decode_header(value):
        if isinstance(part, bytes):
            decoded_parts.append(
                part.decode(encoding or "utf-8", errors="replace")
            )
        else:
            decoded_parts.append(part)

    return "".join(decoded_parts)


def decode_body(data):
    if not data:
        return ""

    decoded = base64.urlsafe_b64decode(
        data + "=" * (-len(data) % 4)
    )

    return decoded.decode("utf-8", errors="replace")


def html_to_text(html):
    if not html:
        return ""

    parser = HTMLToText()
    parser.feed(html)

    return unescape(parser.get_text())


def collect_body_parts(payload, plain_parts, html_parts):
    """Collect plain text and HTML from nested MIME parts."""

    mime_type = payload.get("mimeType", "")
    filename = payload.get("filename", "")

    # Ignore file attachments
    if filename:
        return

    if mime_type in ("text/plain", "text/html"):
        data = payload.get("body", {}).get("data")
        content = decode_body(data)

        if content:
            if mime_type == "text/plain":
                plain_parts.append(content)
            else:
                html_parts.append(content)

    for part in payload.get("parts", []):
        collect_body_parts(part, plain_parts, html_parts)


def extract_text(payload):
    """Prefer plain text, fallback to HTML."""

    plain_parts = []
    html_parts = []

    collect_body_parts(payload, plain_parts, html_parts)

    if plain_parts:
        return "\n".join(plain_parts)

    if html_parts:
        return "\n".join(
            html_to_text(html) for html in html_parts
        )

    return ""


def parse_email(message):
    """Convert Gmail API message into structured data."""

    payload = message.get("payload", {})
    headers = payload.get("headers", [])

    header_map = {
        h["name"].lower(): decode_mime_header(h["value"])
        for h in headers
    }

    body = extract_text(payload)

    raw_date = header_map.get("date", "")
    timestamp_iso = ""
    internal_ms = message.get("internalDate")
    if internal_ms:
        try:
            dt = datetime.fromtimestamp(int(internal_ms) / 1000.0, tz=timezone.utc)
            timestamp_iso = dt.isoformat()
        except Exception:
            pass
    if not timestamp_iso and raw_date:
        try:
            dt = parsedate_to_datetime(raw_date)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            timestamp_iso = dt.astimezone(timezone.utc).isoformat()
        except Exception:
            pass

    return {
        "id": message.get("id"),
        "thread_id": message.get("threadId"),
        "sender": header_map.get("from", ""),
        "to": header_map.get("to", ""),
        "subject": header_map.get("subject", ""),
        "date": raw_date,
        "timestamp": timestamp_iso,
        "snippet": message.get("snippet", ""),
        "body": body[:5000]
    }
