import React, { useState } from "react";
import { getLoginUrl, loginWithPassword, registerWithPassword } from "../api.js";

function GoogleColorLogo({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 2L4 5.5V11.5H12V2Z" fill="#EA4335" />
      <path d="M12 2L20 5.5V11.5H12V2Z" fill="#4285F4" />
      <path d="M4 11.5C4 16.8 7.4 21.6 12 23V11.5H4Z" fill="#FBBC05" />
      <path d="M20 11.5C20 16.8 16.6 21.6 12 23V11.5H20Z" fill="#34A853" />
      <path
        d="M9 12.2L11 14.2L15.2 10"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GoogleGIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.4 7.3 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.7c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.3 2.6 1.3 6.6l4 3.1c.9-2.9 3.6-5 6.7-5z"
      />
    </svg>
  );
}

export default function LoginPage({
  backendOnline,
  authBanner,
  onDismissBanner,
  onRetryConnection,
  theme = "dark",
  onToggleTheme,
  onPasswordSuccess,
}) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const isRegister = mode === "register";

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);

    if (isRegister && password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const data = isRegister
        ? await registerWithPassword(email, password)
        : await loginWithPassword(email, password);
      onPasswordSuccess(data);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="google-stripe" />
        <div className="login-card-inner">
          {onToggleTheme && (
            <div className="login-theme-row">
              <button
                type="button"
                className="theme-icon-btn"
                aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
                title={theme === "dark" ? "Light Mode" : "Dark Mode"}
                onClick={onToggleTheme}
              >
                {theme === "dark" ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
                    <path
                      d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>
            </div>
          )}
          <div className="login-brand">
            <div className="brand-crest" aria-hidden="true">
              <GoogleColorLogo size={26} />
            </div>
            <h1>MailGuard</h1>
            <p>Sign in to scan emails, check spam probability, and get reply suggestions.</p>
          </div>

          {authBanner && (
            <div className={`banner ${authBanner.type === "error" ? "banner-err" : "banner-ok"}`}>
              <span>{authBanner.text}</span>
              <button className="btn-link" onClick={onDismissBanner}>
                Dismiss
              </button>
            </div>
          )}

          {formError && (
            <div className="banner banner-err">
              <span>{formError}</span>
            </div>
          )}

          {backendOnline === false && (
            <div className="banner banner-err">
              <span>Server is still waking up or unreachable.</span>
              {onRetryConnection && (
                <button className="btn-link" onClick={onRetryConnection}>
                  Retry
                </button>
              )}
            </div>
          )}

          <div className="auth-mode-switch" role="tablist">
            <button
              type="button"
              className={`auth-mode-btn ${!isRegister ? "auth-mode-active" : ""}`}
              onClick={() => {
                setMode("login");
                setFormError(null);
              }}
            >
              Login (Existing User)
            </button>
            <button
              type="button"
              className={`auth-mode-btn ${isRegister ? "auth-mode-active" : ""}`}
              onClick={() => {
                setMode("register");
                setFormError(null);
              }}
            >
              Sign Up (New User)
            </button>
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            <label className="field-label">
              Email Address
              <input
                type="email"
                className="input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label className="field-label">
              Password
              <input
                type="password"
                className="input"
                placeholder={isRegister ? "Create password (min 4 characters)" : "Enter your password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={4}
              />
            </label>

            {isRegister && (
              <label className="field-label">
                Confirm Password
                <input
                  type="password"
                  className="input"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={4}
                />
              </label>
            )}

            <button
              type="submit"
              className="btn btn-primary login-btn-full"
              disabled={submitting || backendOnline === false}
            >
              {submitting
                ? isRegister
                  ? "Creating account..."
                  : "Signing in..."
                : isRegister
                ? "Create Account & Sign In"
                : "Login with Email & Password"}
            </button>
          </form>

          <div className="login-divider">
            <span>or</span>
          </div>

          <div className="gmail-login-group">
            <a
              href={getLoginUrl()}
              className={`btn btn-google login-btn-full ${
                backendOnline === false ? "btn-disabled-link" : ""
              }`}
            >
              <GoogleGIcon />
              Continue with Gmail
            </a>
            <p className="preferred-note">With Gmail preferred — enables full inbox sync</p>
          </div>

          <div className="login-status">
            Server:{" "}
            {backendOnline === true
              ? "Online"
              : backendOnline === false
              ? "Offline"
              : "Connecting..."}
          </div>
        </div>
      </div>
    </div>
  );
}
