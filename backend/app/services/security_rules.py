
import re
from urllib.parse import urlparse, unquote


def check_suspicious_urls(email_text: str):
    """
    Detect suspicious URL patterns in email content.
    This is a heuristic check, not proof of phishing.
    """

    urls = re.findall(
        r'https?://[^\s<>"\']+|www\.[^\s<>"\']+',
        email_text,
        re.IGNORECASE
    )

    suspicious_urls = []
    reasons = []

    for url in urls:
        clean_url = url.rstrip(".,;:!?)]}")
        parsed = urlparse(
            clean_url if clean_url.startswith(("http://", "https://"))
            else "http://" + clean_url
        )

        hostname = (parsed.hostname or "").lower()
        decoded_url = unquote(clean_url).lower()

        url_reasons = []

        # IP address used instead of a domain name
        if re.fullmatch(r"\d{1,3}(?:\.\d{1,3}){3}", hostname):
            url_reasons.append("URL uses an IP address instead of a domain")

        # URL contains an @ symbol
        if "@" in parsed.netloc:
            url_reasons.append("URL contains an @ symbol")

        # Excessive subdomains
        if len(hostname.split(".")) > 4:
            url_reasons.append("URL contains many subdomains")

        # Suspicious keywords in URL
        suspicious_keywords = [
            "login", "verify", "account", "password",
            "secure", "update", "banking", "wallet"
        ]

        if any(keyword in decoded_url for keyword in suspicious_keywords):
            url_reasons.append("URL contains sensitive-action keywords")

        if url_reasons:
            suspicious_urls.append(clean_url)
            reasons.extend(url_reasons)

    return {
        "total_urls": len(urls),
        "suspicious_urls": list(set(suspicious_urls)),
        "reasons": list(set(reasons)),
        "is_suspicious": len(suspicious_urls) > 0
    }
