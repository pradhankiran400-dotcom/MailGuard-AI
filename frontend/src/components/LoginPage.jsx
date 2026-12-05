import React, { useState } from "react";
import { getLoginUrl, loginWithPassword, registerWithPassword } from "../api.js";

export default function LoginPage({
  backendOnline,
  authBanner,
  onDismissBanner,
  onRetryConnection,
  onPasswordSuccess,
}) {
  const [mode, setMode] = useState("login"); // "login" (existing user) | "register" (new user)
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
        <div className="login-brand">
          <div className="brand-crest" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2L4 5.5V11.5C4 16.8 7.4 21.6 12 23C16.6 21.6 20 16.8 20 11.5V5.5L12 2Z"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M9 12.2L11 14.2L15.2 10"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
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

        {/* Switch between Existing User (Login) & New User (Sign Up) */}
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

        {/* Email & Password Form */}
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
            className="btn btn-secondary login-btn-full"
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

        {/* Gmail OAuth Login */}
        <div className="gmail-login-group">
          <a
            href={getLoginUrl()}
            className={`btn btn-primary login-btn-full ${
              backendOnline === false ? "btn-disabled-link" : ""
            }`}
          >
            Continue with Gmail
          </a>
          <p className="preferred-note">With Gmail preferred — enables full inbox sync</p>
        </div>

        <div className="login-status">
          Backend:{" "}
          {backendOnline === true
            ? "Online"
            : backendOnline === false
            ? "Offline"
            : "Checking..."}
        </div>
      </div>
    </div>
  );
}
