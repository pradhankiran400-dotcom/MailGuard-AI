import hashlib
import hmac
import json
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "mailguard.db"


def _utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create users and activity_logs tables if they do not exist."""
    with _get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                first_login_at TEXT NOT NULL,
                last_login_at TEXT NOT NULL,
                total_logins INTEGER NOT NULL DEFAULT 1,
                total_emails_fetched INTEGER NOT NULL DEFAULT 0,
                total_spam_detected INTEGER NOT NULL DEFAULT 0,
                total_ham_detected INTEGER NOT NULL DEFAULT 0,
                last_status TEXT NOT NULL DEFAULT 'ACTIVE',
                password_hash TEXT,
                gmail_token_json TEXT
            )
            """
        )
        cols = [
            row["name"]
            for row in conn.execute("PRAGMA table_info(users)").fetchall()
        ]
        if "password_hash" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN password_hash TEXT")
        if "gmail_token_json" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN gmail_token_json TEXT")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                event_type TEXT NOT NULL,
                user_email TEXT,
                status TEXT NOT NULL,
                summary TEXT NOT NULL,
                details TEXT
            )
            """
        )
        conn.commit()


def record_user_login(email: str) -> None:
    """Insert or update a user's login record."""
    if not email:
        return
    now = _utc_now()
    with _get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?", (email,)
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE users
                SET last_login_at = ?,
                    total_logins = total_logins + 1,
                    last_status = 'ACTIVE'
                WHERE email = ?
                """,
                (now, email),
            )
        else:
            conn.execute(
                """
                INSERT INTO users (email, first_login_at, last_login_at, total_logins, last_status)
                VALUES (?, ?, ?, 1, 'ACTIVE')
                """,
                (email, now, now),
            )
        conn.commit()


def ensure_user_present(email: str) -> None:
    """Ensure an already-authenticated user appears in the users table."""
    if not email:
        return
    now = _utc_now()
    with _get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?", (email,)
        ).fetchone()
        if not existing:
            conn.execute(
                """
                INSERT INTO users (email, first_login_at, last_login_at, total_logins, last_status)
                VALUES (?, ?, ?, 1, 'ACTIVE')
                """,
                (email, now, now),
            )
            conn.commit()


def _hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        120_000,
    ).hex()
    return f"{salt}${digest}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, expected_digest = stored_hash.split("$", 1)
    except ValueError:
        return False
    actual = _hash_password(password, salt=salt).split("$", 1)[1]
    return hmac.compare_digest(actual, expected_digest)


def register_password_user(email: str, password: str) -> dict:
    """Register a brand-new email/password user (fails if password account already exists)."""
    normalized = (email or "").strip().lower()
    if not normalized or "@" not in normalized:
        raise ValueError("Please enter a valid email address.")
    if not password or len(password) < 4:
        raise ValueError("Password must be at least 4 characters.")

    now = _utc_now()
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?", (normalized,)
        ).fetchone()

        if row and row["password_hash"]:
            raise ValueError("An account with this email already exists. Please sign in.")

        pw_hash = _hash_password(password)
        if row:
            conn.execute(
                """
                UPDATE users
                SET password_hash = ?,
                    last_login_at = ?,
                    total_logins = total_logins + 1,
                    last_status = 'ACTIVE'
                WHERE email = ?
                """,
                (pw_hash, now, normalized),
            )
        else:
            conn.execute(
                """
                INSERT INTO users (email, first_login_at, last_login_at, total_logins, last_status, password_hash)
                VALUES (?, ?, ?, 1, 'ACTIVE', ?)
                """,
                (normalized, now, now, pw_hash),
            )
        conn.commit()
        return {"email": normalized, "created": True}


def authenticate_password_user(email: str, password: str) -> dict:
    """Sign in an existing email/password user (fails if account not found or wrong password)."""
    normalized = (email or "").strip().lower()
    if not normalized or "@" not in normalized:
        raise ValueError("Please enter a valid email address.")
    if not password:
        raise ValueError("Please enter your password.")

    now = _utc_now()
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?", (normalized,)
        ).fetchone()

        if not row or not row["password_hash"]:
            raise ValueError("No account found for this email. Please create an account (Sign Up) first.")

        if not _verify_password(password, row["password_hash"]):
            raise ValueError("Invalid email or password.")

        conn.execute(
            """
            UPDATE users
            SET last_login_at = ?,
                total_logins = total_logins + 1,
                last_status = 'ACTIVE'
            WHERE email = ?
            """,
            (now, normalized),
        )
        conn.commit()
        return {"email": normalized, "created": False}


def login_with_password(email: str, password: str) -> dict:
    """Backward-compatible helper that signs in or registers."""
    try:
        return authenticate_password_user(email, password)
    except ValueError as err:
        if "No account found" in str(err):
            return register_password_user(email, password)
        raise


def record_user_logout(email: str | None) -> None:
    """Mark a user's session status as SIGNED_OUT."""
    if not email:
        return
    with _get_conn() as conn:
        conn.execute(
            "UPDATE users SET last_status = 'SIGNED_OUT' WHERE email = ?",
            (email,),
        )
        conn.commit()


def save_user_gmail_token(email: str, token_json: str) -> None:
    """Store a user's Gmail OAuth token JSON in SQLite."""
    if not email or not token_json:
        return
    ensure_user_present(email)
    with _get_conn() as conn:
        conn.execute(
            "UPDATE users SET gmail_token_json = ? WHERE email = ?",
            (token_json, email.strip().lower()),
        )
        conn.commit()


def get_user_gmail_token(email: str | None) -> str | None:
    """Retrieve a user's Gmail OAuth token JSON from SQLite."""
    if not email:
        return None
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT gmail_token_json FROM users WHERE email = ?",
            (email.strip().lower(),),
        ).fetchone()
        return row["gmail_token_json"] if row else None


def clear_user_gmail_token(email: str | None) -> bool:
    """Remove a user's stored Gmail OAuth token JSON."""
    if not email:
        return False
    with _get_conn() as conn:
        cur = conn.execute(
            "UPDATE users SET gmail_token_json = NULL WHERE email = ?",
            (email.strip().lower(),),
        )
        conn.commit()
        return cur.rowcount > 0


def record_user_scan_stats(email: str | None, total: int, spam: int, ham: int) -> None:
    """Increment cumulative email scan stats for a user."""
    if not email or total <= 0:
        return
    ensure_user_present(email)
    with _get_conn() as conn:
        conn.execute(
            """
            UPDATE users
            SET total_emails_fetched = total_emails_fetched + ?,
                total_spam_detected = total_spam_detected + ?,
                total_ham_detected = total_ham_detected + ?
            WHERE email = ?
            """,
            (total, spam, ham, email),
        )
        conn.commit()


def log_activity(
    event_type: str,
    status: str,
    summary: str,
    user_email: str | None = None,
    details: dict | str | None = None,
) -> None:
    """Append an audit log entry to SQLite."""
    details_str = (
        json.dumps(details, ensure_ascii=False)
        if isinstance(details, dict)
        else (str(details) if details is not None else None)
    )
    with _get_conn() as conn:
        conn.execute(
            """
            INSERT INTO activity_logs (timestamp, event_type, user_email, status, summary, details)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (_utc_now(), event_type, user_email, status, summary, details_str),
        )
        conn.commit()


def get_activity_snapshot(limit: int = 100, event_type: str | None = None) -> dict:
    """Return users list, recent activity logs, and summary counts."""
    with _get_conn() as conn:
        users = [
            dict(row)
            for row in conn.execute(
                "SELECT * FROM users ORDER BY last_login_at DESC"
            ).fetchall()
        ]

        if event_type and event_type != "ALL":
            logs = [
                dict(row)
                for row in conn.execute(
                    """
                    SELECT * FROM activity_logs
                    WHERE event_type = ?
                    ORDER BY id DESC
                    LIMIT ?
                    """,
                    (event_type, limit),
                ).fetchall()
            ]
        else:
            logs = [
                dict(row)
                for row in conn.execute(
                    """
                    SELECT * FROM activity_logs
                    ORDER BY id DESC
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
            ]

        total_events = conn.execute("SELECT COUNT(*) FROM activity_logs").fetchone()[0]
        error_events = conn.execute(
            "SELECT COUNT(*) FROM activity_logs WHERE status IN ('ERROR', 'WARNING')"
        ).fetchone()[0]
        fetch_events = conn.execute(
            "SELECT COUNT(*) FROM activity_logs WHERE event_type = 'FETCH_EMAILS'"
        ).fetchone()[0]

    return {
        "database_engine": "SQLite (backend/app/mailguard.db)",
        "total_users": len(users),
        "total_events": total_events,
        "error_events": error_events,
        "fetch_events": fetch_events,
        "users": users,
        "logs": logs,
    }


init_db()
