
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Backend directory path
BASE_DIR = os.path.dirname(
    os.path.dirname(os.path.abspath(__file__))
)

# Google credentials file
CLIENT_SECRET_FILE = os.getenv(
    "GOOGLE_CLIENT_SECRET_FILE",
    os.path.join(BASE_DIR, "credentials.json")
)

# OAuth token file
TOKEN_FILE = os.getenv(
    "GOOGLE_TOKEN_FILE",
    os.path.join(BASE_DIR, "token.json")
)

# Session secret
SESSION_SECRET = os.getenv("SESSION_SECRET")

# Frontend URL for CORS and OAuth callback redirects
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

# Gmail permissions (read inbox + send replies/emails)
SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.send",
]

if not SESSION_SECRET:
    raise RuntimeError("SESSION_SECRET is missing")
