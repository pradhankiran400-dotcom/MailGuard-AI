
from app.services.security_rules import check_suspicious_urls

email = """
Your account has been suspended.
Please verify your account:
http://192.168.1.10/login
"""

result = check_suspicious_urls(email)

print(result)
