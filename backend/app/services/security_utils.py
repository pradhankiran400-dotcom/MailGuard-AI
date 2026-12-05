
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode


SENSITIVE_PARAMS = {
    "token",
    "otptoken",
    "access_token",
    "refresh_token",
    "auth",
    "authorization",
    "code",
    "session",
    "sessionid",
    "password",
    "key"
}


def sanitize_url(url: str) -> str:
    """Redact sensitive query parameters from a URL."""

    try:
        parts = urlsplit(url)

        safe_query = [
            (key, "[REDACTED]" if key.lower() in SENSITIVE_PARAMS else value)
            for key, value in parse_qsl(
                parts.query,
                keep_blank_values=True
            )
        ]

        return urlunsplit((
            parts.scheme,
            parts.netloc,
            parts.path,
            urlencode(safe_query),
            parts.fragment
        ))

    except Exception:
        return "[URL REDACTED]"
