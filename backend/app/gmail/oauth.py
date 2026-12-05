
import json
import os

from google_auth_oauthlib.flow import Flow
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request

from app.config import (
    CLIENT_SECRET_FILE,
    TOKEN_FILE,
    SCOPES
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



def get_credentials():

    creds = None

    if os.path.exists(TOKEN_FILE):

        creds = Credentials.from_authorized_user_file(
            TOKEN_FILE,
            SCOPES
        )

    if creds and creds.expired and creds.refresh_token:

        creds.refresh(Request())
        save_credentials(creds)

    if creds and creds.valid:
        return creds

    return None


def save_credentials(creds):

    with open(TOKEN_FILE, "w") as token:

        token.write(creds.to_json())


def disconnect_credentials():
    """Remove stored OAuth token to disconnect the Gmail account."""
    if os.path.exists(TOKEN_FILE):
        os.remove(TOKEN_FILE)
        return True
    return False
