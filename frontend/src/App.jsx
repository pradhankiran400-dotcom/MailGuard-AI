import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  analyzeEmail,
  checkHealth,
  clearAuthToken,
  fetchEmailsPage,
  getAuthStatus,
  getLoginUrl,
  logoutGmail,
  setAuthToken,
} from "./api.js";
import ComposeModal from "./components/ComposeModal.jsx";
import Dashboard from "./components/Dashboard.jsx";
import EmailInspector from "./components/EmailInspector.jsx";
import LoginPage from "./components/LoginPage.jsx";
import SenderHistory from "./components/SenderHistory.jsx";
import SettingsPanel from "./components/SettingsPanel.jsx";
import TestEmailModal from "./components/TestEmailModal.jsx";

function ThemeIcon({ theme }) {
  if (theme === "dark") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
        <path
          d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function App() {
  const [backendOnline, setBackendOnline] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [auth, setAuth] = useState({ authenticated: false, profile: null });
  const [authBanner, setAuthBanner] = useState(null);

  const [emails, setEmails] = useState([]);
  const [nextPageToken, setNextPageToken] = useState(null);
  const [resultEstimate, setResultEstimate] = useState(0);
  const [loadingEmails, setLoadingEmails] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  const [includeSpamTrash, setIncludeSpamTrash] = useState(false);
  const [prefs, setPrefs] = useState(() => {
    try {
      const raw = localStorage.getItem("mailguard_prefs");
      return raw
        ? JSON.parse(raw)
        : { accent: "google", density: "comfortable", defaultSection: "DASHBOARD", showSnippets: true };
    } catch {
      return { accent: "google", density: "comfortable", defaultSection: "DASHBOARD", showSnippets: true };
    }
  });
  const [activeSection, setActiveSection] = useState(prefs.defaultSection || "DASHBOARD");
  const [localSearch, setLocalSearch] = useState("");
  const [senderFilter, setSenderFilter] = useState("");
  const [syncNotice, setSyncNotice] = useState(null);

  const [selectedEmailId, setSelectedEmailId] = useState(null);
  const [analysisCache, setAnalysisCache] = useState({});
  const [analyzingId, setAnalyzingId] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [composeModalOpen, setComposeModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("mailguard_theme") || "dark";
    } catch {
      return "dark";
    }
  });

  const userEmailKey = auth.profile?.email_address || "default";
  const [profile, setProfile] = useState({ displayName: "", roleTitle: "", replySignature: "" });

  const stopSyncRef = useRef(false);
  const inspectorRef = useRef(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`mailguard_profile_${userEmailKey}`);
      setProfile(raw ? JSON.parse(raw) : { displayName: "", roleTitle: "", replySignature: "" });
    } catch {
      setProfile({ displayName: "", roleTitle: "", replySignature: "" });
    }
  }, [userEmailKey]);

  function handleSaveProfile(nextProfile) {
    setProfile(nextProfile);
    try {
      localStorage.setItem(`mailguard_profile_${userEmailKey}`, JSON.stringify(nextProfile));
    } catch {
      // ignore
    }
  }

  function handleSavePrefs(nextPrefs) {
    setPrefs(nextPrefs);
    try {
      localStorage.setItem("mailguard_prefs", JSON.stringify(nextPrefs));
    } catch {
      // ignore
    }
  }

  function handleResetCustomization() {
    const defaults = { accent: "google", density: "comfortable", defaultSection: "DASHBOARD", showSnippets: true };
    setTheme("dark");
    handleSavePrefs(defaults);
  }

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-accent", prefs.accent || "google");
    document.documentElement.setAttribute("data-density", prefs.density || "comfortable");
    try {
      localStorage.setItem("mailguard_theme", theme);
    } catch {
      // ignore
    }
  }, [theme, prefs.accent, prefs.density]);

  function toggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  useEffect(() => {
    const hash = window.location.hash || "";
    if (hash.startsWith("#token=")) {
      const tokenValue = decodeURIComponent(hash.slice("#token=".length));
      if (tokenValue) {
        setAuthToken(tokenValue);
      }
    }

    const params = new URLSearchParams(window.location.search);
    const authParam = params.get("auth");
    const msgParam = params.get("message");
    if (authParam === "connected") {
      setAuthBanner({ type: "success", text: "Gmail connected successfully." });
      window.history.replaceState({}, "", window.location.pathname);
    } else if (authParam === "error") {
      setAuthBanner({
        type: "error",
        text: `Gmail sign-in failed: ${msgParam || "Unknown error"}`,
      });
      window.history.replaceState({}, "", window.location.pathname);
    } else if (hash.startsWith("#token=")) {
      window.history.replaceState({}, "", window.location.pathname + window.location.search);
    }

    initStatus();
  }, []);

  async function initStatus() {
    setAuthChecking(true);
    setBackendOnline(null);

    let online = false;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        await checkHealth();
        online = true;
        break;
      } catch {
        if (attempt < 5) {
          await new Promise((r) => setTimeout(r, 4000));
        }
      }
    }
    setBackendOnline(online);

    if (online) {
      try {
        const status = await getAuthStatus();
        setAuth(status);
        if (status.authenticated && status.gmail_connected) {
          loadFirstPage();
        }
      } catch {
        setAuth({ authenticated: false, profile: null });
      }
    } else {
      setAuth({ authenticated: false, profile: null });
    }
    setAuthChecking(false);
  }

  async function loadFirstPage() {
    setLoadingEmails(true);
    setFetchError(null);
    try {
      const data = await fetchEmailsPage({
        limit: 25,
        includeSpamTrash,
      });
      setEmails(data.emails || []);
      setNextPageToken(data.next_page_token || null);
      setResultEstimate(data.result_size_estimate || (data.emails || []).length);
      if ((data.emails || []).length > 0) {
        handleSelectEmail(data.emails[0]);
      } else {
        setSelectedEmailId(null);
      }
    } catch (err) {
      setFetchError(err.message);
    } finally {
      setLoadingEmails(false);
    }
  }

  async function loadNextPage() {
    if (!nextPageToken || loadingEmails) return;
    setLoadingEmails(true);
    setFetchError(null);
    try {
      const data = await fetchEmailsPage({
        limit: 25,
        pageToken: nextPageToken,
        includeSpamTrash,
      });
      setEmails((prev) => {
        const seen = new Set(prev.map((e) => e.id));
        const added = (data.emails || []).filter((e) => !seen.has(e.id));
        return [...prev, ...added];
      });
      setNextPageToken(data.next_page_token || null);
    } catch (err) {
      setFetchError(err.message);
    } finally {
      setLoadingEmails(false);
    }
  }

  async function handleFetchEveryMail(resumeFromToken = false) {
    if (syncingAll) {
      stopSyncRef.current = true;
      return;
    }

    stopSyncRef.current = false;
    setSyncingAll(true);
    setFetchError(null);
    setSyncNotice(null);

    let token = resumeFromToken ? nextPageToken : null;
    let firstBatch = !resumeFromToken;
    const accumulated = resumeFromToken ? [...emails] : [];
    const seenIds = new Set(accumulated.map((e) => e.id));

    try {
      while (!stopSyncRef.current) {
        let data;
        try {
          data = await fetchEmailsPage({
            limit: 25,
            pageToken: token,
            includeSpamTrash,
          });
        } catch (err) {
          if (err.status === 429 && !stopSyncRef.current) {
            setSyncNotice("Gmail rate limit reached — pausing 15s before resuming...");
            await new Promise((r) => setTimeout(r, 15000));
            setSyncNotice(null);
            continue;
          }
          throw err;
        }

        for (const item of data.emails || []) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id);
            accumulated.push(item);
          }
        }

        setEmails([...accumulated]);
        setResultEstimate((prev) =>
          Math.max(prev, data.result_size_estimate || accumulated.length)
        );
        setNextPageToken(data.next_page_token || null);

        if (firstBatch && accumulated.length > 0) {
          firstBatch = false;
          handleSelectEmail(accumulated[0]);
        }

        token = data.next_page_token;
        if (!token) break;

        await new Promise((r) => setTimeout(r, 1200));
      }
    } catch (err) {
      setFetchError(err.message);
    } finally {
      setSyncNotice(null);
      setSyncingAll(false);
    }
  }

  async function handleSelectEmail(email, forceRefresh = false) {
    setSelectedEmailId(email.id);
    setAnalysisError(null);

    if (window.innerWidth <= 960 && inspectorRef.current) {
      setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }

    if (!forceRefresh && analysisCache[email.id]) {
      return;
    }

    setAnalyzingId(email.id);
    try {
      const result = await analyzeEmail(email);
      setAnalysisCache((prev) => ({
        ...prev,
        [email.id]: result,
      }));
    } catch (err) {
      setAnalysisError(err.message);
    } finally {
      setAnalyzingId(null);
    }
  }

  function handleAnalyzeCustomEmail(customEmail) {
    setEmails((prev) => [customEmail, ...prev]);
    setActiveSection("ALL");
    setSenderFilter("");
    handleSelectEmail(customEmail, true);
  }

  async function handleLogout() {
    try {
      await logoutGmail();
      clearAuthToken();
      setAuth({ authenticated: false, profile: null });
      setEmails([]);
      setNextPageToken(null);
      setSelectedEmailId(null);
      setAnalysisCache({});
      setSenderFilter("");
      setActiveSection(prefs.defaultSection || "DASHBOARD");
      setAuthBanner({ type: "success", text: "Signed out." });
    } catch (err) {
      setFetchError(err.message);
    }
  }

  const stats = useMemo(() => {
    const total = emails.length;
    const spam = emails.filter((e) => e.spam_prediction === "SPAM").length;
    const ham = total - spam;
    const suspicious = emails.filter((e) => e.security_check?.is_suspicious).length;
    return { total, spam, ham, suspicious };
  }, [emails]);

  const filteredEmails = useMemo(() => {
    return emails.filter((email) => {
      if (activeSection === "SPAM" && email.spam_prediction !== "SPAM") return false;
      if (activeSection === "HAM" && email.spam_prediction !== "HAM") return false;
      if (activeSection === "SUSPICIOUS" && !email.security_check?.is_suspicious) return false;

      if (senderFilter) {
        const senderLower = (email.sender || "").toLowerCase();
        if (!senderLower.includes(senderFilter.toLowerCase())) return false;
      }

      if (localSearch.trim()) {
        const q = localSearch.toLowerCase();
        const hay = `${email.subject || ""} ${email.sender || ""} ${email.snippet || ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [emails, activeSection, senderFilter, localSearch]);

  const selectedEmail = useMemo(
    () => emails.find((e) => e.id === selectedEmailId) || null,
    [emails, selectedEmailId]
  );

  function handleFilterBySender(senderEmail, targetSection = "ALL") {
    setSenderFilter(senderEmail);
    setActiveSection(targetSection);
    const firstMatch = emails.find((e) => {
      const matchesSender = (e.sender || "").toLowerCase().includes(senderEmail.toLowerCase());
      if (!matchesSender) return false;
      if (targetSection === "SPAM") return e.spam_prediction === "SPAM";
      if (targetSection === "HAM") return e.spam_prediction === "HAM";
      return true;
    });
    if (firstMatch) {
      handleSelectEmail(firstMatch);
    }
  }

  if (authChecking) {
    return (
      <div className="session-check-box">
        <div className="spinner" />
        <span>Connecting to MailGuard server (may take up to 50s if waking up)...</span>
      </div>
    );
  }

  if (!auth.authenticated) {
    return (
      <LoginPage
        backendOnline={backendOnline}
        authBanner={authBanner}
        onDismissBanner={() => setAuthBanner(null)}
        onRetryConnection={initStatus}
        theme={theme}
        onToggleTheme={toggleTheme}
        onPasswordSuccess={(data) => {
          if (data.auth_token) {
            setAuthToken(data.auth_token);
          }
          setAuth(data);
          setAuthBanner({
            type: "success",
            text: `Signed in as ${data.profile?.email_address}.`,
          });
          if (data.gmail_connected) {
            loadFirstPage();
          }
        }}
      />
    );
  }

  const sectionLabels = {
    DASHBOARD: "Dashboard",
    ALL: "All Emails",
    SPAM: "Spam",
    HAM: "Non-Spam",
    SUSPICIOUS: "Suspicious Links",
    HISTORY: "Sender History",
    SETTINGS: "Settings",
  };

  const navItems = [
    { id: "DASHBOARD", label: "Dashboard", count: null, tone: "tone-blue", dot: "dot-blue" },
    { id: "ALL", label: "All Emails", count: stats.total, tone: "tone-blue", dot: "dot-blue" },
    { id: "SPAM", label: "Spam", count: stats.spam, tone: "tone-red", dot: "dot-red" },
    { id: "HAM", label: "Non-Spam", count: stats.ham, tone: "tone-green", dot: "dot-green" },
    { id: "SUSPICIOUS", label: "Suspicious Links", count: stats.suspicious, tone: "tone-yellow", dot: "dot-yellow" },
  ];

  function selectSection(id) {
    setActiveSection(id);
    setMobileMenuOpen(false);
  }

  return (
    <div className="layout">
      {/* Mobile Top App Bar (visible on phone/tablet) */}
      <div className="mobile-header">
        <div className="mobile-header-left">
          <button
            type="button"
            className="hamburger-btn"
            aria-label="Open navigation menu"
            onClick={() => setMobileMenuOpen(true)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M3 6H21M3 12H21M3 18H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <span className="mobile-title">MailGuard · {sectionLabels[activeSection]}</span>
        </div>
        <div className="mobile-header-actions">
          <button
            type="button"
            className="theme-icon-btn"
            aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            title={theme === "dark" ? "Light Mode" : "Dark Mode"}
            onClick={toggleTheme}
          >
            <ThemeIcon theme={theme} />
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setTestModalOpen(true)}
          >
            Test Email
          </button>
        </div>
      </div>

      {/* Mobile Slide-Over Backdrop */}
      <div
        className={`sidebar-backdrop ${mobileMenuOpen ? "sidebar-backdrop-open" : ""}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      {/* Left Sidebar (Desktop sticky + Mobile Slidebar Drawer) */}
      <aside className={`sidebar ${mobileMenuOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-top">
          <div className="sidebar-stripe-wrap">
            <div className="google-stripe" />
          </div>

          <div className="sidebar-brand-row">
            <div className="brand">
              <div className="brand-crest" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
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
              </div>
              <div>
                <h1>MailGuard</h1>
                <p className="brand-sub">Email Security</p>
              </div>
            </div>
            <button
              type="button"
              className="sidebar-close-btn"
              aria-label="Close menu"
              onClick={() => setMobileMenuOpen(false)}
            >
              ✕
            </button>
          </div>

          <nav className="sidebar-nav" aria-label="Mailbox Sections">
            <span className="nav-section-label">Mailbox</span>
            {navItems.map((item) => (
              <button
                key={item.id}
                className={`sidebar-item ${item.tone} ${
                  activeSection === item.id ? "sidebar-item-active" : ""
                }`}
                onClick={() => selectSection(item.id)}
              >
                <span className="sidebar-item-label">
                  <span className={`nav-dot ${item.dot}`} />
                  {item.label}
                </span>
                {item.count !== null && <span className="sidebar-count">{item.count}</span>}
              </button>
            ))}

            <span className="nav-section-label">Analytics &amp; Account</span>
            <button
              className={`sidebar-item ${
                activeSection === "HISTORY" ? "sidebar-item-active" : ""
              }`}
              onClick={() => selectSection("HISTORY")}
            >
              <span className="sidebar-item-label">
                <span className="nav-dot dot-dark" />
                Sender History
              </span>
            </button>
            <button
              className={`sidebar-item ${
                activeSection === "SETTINGS" ? "sidebar-item-active" : ""
              }`}
              onClick={() => selectSection("SETTINGS")}
            >
              <span className="sidebar-item-label">
                <span className="nav-dot dot-dark" />
                Settings
              </span>
            </button>
          </nav>
        </div>

        <div className="sidebar-bottom">
          {auth.gmail_connected ? (
            <button
              className="btn btn-primary"
              onClick={() => {
                setMobileMenuOpen(false);
                setComposeModalOpen(true);
              }}
            >
              Compose Email
            </button>
          ) : (
            <a className="btn btn-google" href={getLoginUrl()}>
              Connect Gmail
            </a>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => {
              setMobileMenuOpen(false);
              setTestModalOpen(true);
            }}
          >
            Test Any Email
          </button>
          <div className="user-chip">
            <span className="user-chip-label">
              {profile.roleTitle || (auth.auth_method === "gmail" ? "Gmail Account" : "Password Account")}
            </span>
            <span className="user-chip-email">
              {profile.displayName || auth.profile?.email_address || "Account"}
            </span>
          </div>
          <button className="btn btn-ghost" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <h2>{sectionLabels[activeSection]}</h2>
            <div className="inline-stats">
              <span>
                {stats.total}
                {resultEstimate > stats.total ? ` / ~${resultEstimate}` : ""} scanned
              </span>
              <span>·</span>
              <span className="text-danger">{stats.spam} spam</span>
              <span>·</span>
              <span className="text-safe">{stats.ham} safe</span>
            </div>
          </div>

          <div className="topbar-controls">
            {activeSection !== "DASHBOARD" &&
              activeSection !== "HISTORY" &&
              activeSection !== "SETTINGS" && (
                <input
                  type="text"
                  className="input search-input"
                  placeholder="Search loaded emails..."
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                />
              )}
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={includeSpamTrash}
                onChange={(e) => setIncludeSpamTrash(e.target.checked)}
              />
              Include Spam/Trash
            </label>
            <button
              className="btn btn-secondary"
              onClick={loadFirstPage}
              disabled={!auth.gmail_connected || loadingEmails || syncingAll}
            >
              {loadingEmails ? "Fetching..." : "Latest 25"}
            </button>
            <button
              className={`btn ${syncingAll ? "btn-danger" : "btn-primary"}`}
              onClick={() => handleFetchEveryMail(false)}
              disabled={!auth.gmail_connected || loadingEmails}
            >
              {syncingAll ? `Stop (${emails.length})` : "Fetch All Emails"}
            </button>
            {nextPageToken && !syncingAll && (
              <button
                className="btn btn-secondary"
                onClick={() => handleFetchEveryMail(true)}
                disabled={loadingEmails}
              >
                Resume
              </button>
            )}
            <button
              type="button"
              className="theme-icon-btn desktop-only-theme"
              aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              title={theme === "dark" ? "Light Mode" : "Dark Mode"}
              onClick={toggleTheme}
            >
              <ThemeIcon theme={theme} />
            </button>
          </div>
        </header>

        {authBanner && (
          <div className={`banner ${authBanner.type === "error" ? "banner-err" : "banner-ok"}`}>
            <span>{authBanner.text}</span>
            <button className="btn-link" onClick={() => setAuthBanner(null)}>
              Dismiss
            </button>
          </div>
        )}

        {senderFilter &&
          activeSection !== "DASHBOARD" &&
          activeSection !== "HISTORY" &&
          activeSection !== "SETTINGS" && (
          <div className="banner banner-info">
            <span>
              Filtered by sender: <strong>{senderFilter}</strong>
            </span>
            <button className="btn-link" onClick={() => setSenderFilter("")}>
              Clear
            </button>
          </div>
        )}

        {syncNotice && (
          <div className="banner banner-info">
            <span>{syncNotice}</span>
          </div>
        )}

        {fetchError && (
          <div className="banner banner-err">
            <span>{fetchError}</span>
          </div>
        )}

        {activeSection === "DASHBOARD" ? (
          <Dashboard
            emails={emails}
            resultEstimate={resultEstimate}
            gmailConnected={auth.gmail_connected}
            onNavigate={selectSection}
            onSelectEmail={handleSelectEmail}
            onOpenTestModal={() => setTestModalOpen(true)}
          />
        ) : activeSection === "SETTINGS" ? (
          <SettingsPanel
            userEmail={auth.profile?.email_address}
            authMethod={auth.auth_method}
            theme={theme}
            onSetTheme={setTheme}
            prefs={prefs}
            onSavePrefs={handleSavePrefs}
            profile={profile}
            onSaveProfile={handleSaveProfile}
            onResetAll={handleResetCustomization}
          />
        ) : activeSection === "HISTORY" ? (
          <SenderHistory emails={emails} onFilterBySender={handleFilterBySender} />
        ) : (
          <main className="workspace">
            <aside className="email-list-pane">
              {filteredEmails.length === 0 ? (
                <div className="empty-list">
                  <h4>No emails here</h4>
                  {!auth.gmail_connected ? (
                    <p>
                      Connect Gmail to sync your inbox, or click <strong>Test Any Email</strong>{" "}
                      to analyze a message right away.
                    </p>
                  ) : (
                    <p>Click Latest 25 or Fetch All Emails to load your messages.</p>
                  )}
                </div>
              ) : (
                <>
                  {filteredEmails.map((email) => {
                    const isSelected = email.id === selectedEmailId;
                    const pct = email.spam_percentage ?? 0;
                    const isSpam = email.spam_prediction === "SPAM";
                    const rawTs = email.timestamp || email.date;
                    const parsedTs = rawTs ? new Date(rawTs) : null;
                    const timeLabel =
                      parsedTs && !Number.isNaN(parsedTs.getTime())
                        ? parsedTs.toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "";
                    return (
                      <button
                        key={email.id}
                        className={`email-row ${isSelected ? "email-row-selected" : ""}`}
                        onClick={() => handleSelectEmail(email)}
                      >
                        <div className="email-row-top">
                          <span className="email-sender">{email.sender || "Unknown Sender"}</span>
                          <span className={`badge ${isSpam ? "badge-spam" : "badge-ham"}`}>
                            {pct.toFixed(0)}% {isSpam ? "Spam" : "Safe"}
                          </span>
                        </div>
                        <div className="email-subject">{email.subject || "(No Subject)"}</div>
                        {timeLabel && <div className="email-time">{timeLabel}</div>}
                        {prefs.showSnippets !== false && (
                          <div className="email-snippet">{email.snippet || email.body || ""}</div>
                        )}
                        <div className="row-meter">
                          <div
                            className={`row-meter-fill ${isSpam ? "meter-spam" : "meter-ham"}`}
                            style={{ width: `${Math.min(100, Math.max(3, pct))}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}

                  {nextPageToken && !syncingAll && (
                    <div className="load-more-wrap">
                      <button
                        className="btn btn-secondary"
                        onClick={loadNextPage}
                        disabled={loadingEmails}
                      >
                        {loadingEmails ? "Loading..." : "Load Next 25"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </aside>

            <section className="inspector-pane" ref={inspectorRef}>
              <EmailInspector
                email={selectedEmail}
                analysisResult={selectedEmail ? analysisCache[selectedEmail.id] : null}
                analyzing={Boolean(selectedEmail && analyzingId === selectedEmail.id)}
                analysisError={analysisError}
                onReanalyze={(em) => handleSelectEmail(em, true)}
                gmailConnected={auth.gmail_connected}
                replySignature={profile.replySignature}
              />
            </section>
          </main>
        )}
      </div>

      <TestEmailModal
        isOpen={testModalOpen}
        onClose={() => setTestModalOpen(false)}
        onAnalyzeCustom={handleAnalyzeCustomEmail}
      />

      <ComposeModal
        isOpen={composeModalOpen}
        onClose={() => setComposeModalOpen(false)}
        defaultSignature={profile.replySignature}
      />
    </div>
  );
}
