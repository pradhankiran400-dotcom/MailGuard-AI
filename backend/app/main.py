import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware

from app.config import FRONTEND_URL, SESSION_SECRET
from app.routes.email_routes import router

app = FastAPI(
    title="MailGuard AI",
    description="AI-powered Gmail Security Assistant",
    version="0.2.0",
)

allowed_origins = list({
    FRONTEND_URL.rstrip("/"),
    "http://localhost:5173",
    "http://127.0.0.1:5173",
})

cookie_secure = os.getenv("COOKIE_SECURE", "false").lower() == "true"

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(
    SessionMiddleware,
    secret_key=SESSION_SECRET,
    same_site="none" if cookie_secure else "lax",
    https_only=cookie_secure,
)

app.include_router(router)


@app.get("/")
def home():
    return {
        "project": "MailGuard AI",
        "status": "running",
    }


@app.get("/health")
def health():
    return {"status": "healthy"}
