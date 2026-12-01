// Mithuna's Paperclip gate. The panel runs in authenticated mode, so the
// console needs a board session. The sign-in call goes through the same
// /api proxy as the rest of the app, which means Better Auth issues its
// httpOnly session cookie for THIS origin (localhost:3000) instead of :3100.

import { useCallback, useEffect, useRef, useState } from "react";
import { AuthContext } from "./authContext";
import { paperclipStore } from "../networking/sync/paperclipStore";
import { paperclipEvents } from "../networking/websocket/paperclipEvents";
import "./simhud.css";
import "./auth.css";

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function timeoutSignal(ms = 10000) {
  try {
    return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(ms)
      : undefined;
  } catch {
    return undefined;
  }
}

async function checkCompanies() {
  try {
    const response = await fetch("/api/companies", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal: timeoutSignal(8000),
    });
    if (response.ok) return "authed";
    if (response.status === 401 || response.status === 403) return "anon";
    return "offline";
  } catch {
    return "offline";
  }
}

function clearPaperclip() {
  paperclipEvents.disconnect();
  paperclipStore.reset();
}

async function signInRequest(email, password) {
  const response = await fetch("/api/auth/sign-in/email", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, password }),
    signal: timeoutSignal(12000),
  });
  const data = await readJson(response);
  if (!response.ok) {
    throw new Error(
      data?.message ?? data?.error ?? `Paperclip rejected the sign-in (${response.status})`
    );
  }
  return data;
}

function SignOutDialog({ busy, onCancel, onConfirm }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="auth-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="signout-title"
      >
        <div className="auth-modal-kicker">Paperclip session</div>
        <h2 id="signout-title">Sign out of the console?</h2>
        <p>
          This ends your Paperclip session on Mithuna and closes the live feed. You can
          sign back in any time.
        </p>
        <div className="auth-modal-actions">
          <button
            type="button"
            className="auth-cancel"
            onClick={onCancel}
            disabled={busy}
            autoFocus
          >
            CANCEL
          </button>
          <button
            type="button"
            className="auth-danger"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "SIGNING OUT..." : "SIGN OUT"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AuthGate({ children }) {
  const [status, setStatus] = useState("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signedInAs, setSignedInAs] = useState("");
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const successTimer = useRef(null);

  useEffect(
    () => () => {
      if (successTimer.current) clearTimeout(successTimer.current);
    },
    []
  );

  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setStatus("checking");
    const next = await checkCompanies();
    if (next === "authed") {
      setStatus("authed");
      setError("");
    } else if (next === "anon") {
      clearPaperclip();
      setStatus("anon");
    } else if (!silent) {
      setStatus("offline");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (status !== "authed") return undefined;
    const interval = setInterval(() => void refresh({ silent: true }), 60000);
    const onFocus = () => void refresh({ silent: true });
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [status, refresh]);

  const submit = useCallback(
    async (event) => {
      event.preventDefault();
      if (busy) return;
      setBusy(true);
      setError("");
      try {
        await signInRequest(email.trim(), password);
        const next = await checkCompanies();
        if (next === "authed") {
          clearPaperclip();
          setPassword("");
          setSignedInAs(email.trim());
          setStatus("success");
          if (successTimer.current) clearTimeout(successTimer.current);
          successTimer.current = setTimeout(() => {
            successTimer.current = null;
            setStatus("authed");
          }, 1700);
        } else if (next === "anon") {
          setStatus("anon");
          setError(
            "Paperclip accepted the credentials but did not issue a session to this origin. Use the same host for Mithuna and Paperclip (both localhost)."
          );
        } else {
          setStatus("offline");
          setError("Signed in, but Paperclip became unreachable. Check the panel and retry.");
        }
      } catch (err) {
        setStatus("anon");
        setError(err?.message ?? "Sign-in failed");
      } finally {
        setBusy(false);
      }
    },
    [busy, email, password]
  );

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
        signal: timeoutSignal(6000),
      });
    } finally {
      clearPaperclip();
      setConfirmSignOut(false);
      setSigningOut(false);
      setSignedInAs("");
      setStatus("anon");
      setError("");
    }
  }, []);

  const requestSignOut = useCallback(() => setConfirmSignOut(true), []);

  if (status === "authed") {
    return (
      <AuthContext.Provider value={{ requestSignOut }}>
        {children}
        {confirmSignOut ? (
          <SignOutDialog
            busy={signingOut}
            onCancel={() => {
              if (!signingOut) setConfirmSignOut(false);
            }}
            onConfirm={() => void signOut()}
          />
        ) : null}
      </AuthContext.Provider>
    );
  }

  if (status === "success") {
    const displayName = signedInAs.split("@")[0] || signedInAs;
    return (
      <div className="auth-shell">
        <div className="auth-card auth-success" role="status" aria-live="polite">
          <div className="auth-success-visual" aria-hidden="true">
            <img src="/avatar/hari/face.png" alt="" />
            <span className="auth-success-badge">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path
                  d="M20 6 9 17l-5-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </div>
          <div className="auth-brand">
            MITHUNA <span>/ ENGINE</span>
          </div>
          <div className="auth-kicker">Paperclip link</div>
          <h1>You&apos;re in</h1>
          <p className="auth-success-copy">
            Welcome back, <b>{displayName}</b>. Warming up the console...
          </p>
          <div className="auth-progress" aria-hidden="true">
            <span />
          </div>
        </div>
      </div>
    );
  }

  const offline = status === "offline";

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-face" aria-hidden="true">
          <img src="/avatar/hari/face.png" alt="" />
        </div>
        <div className="auth-brand">
          MITHUNA <span>/ ENGINE</span>
        </div>
        <div className="auth-kicker">Paperclip link</div>
        <h1>Sign in to the console</h1>

        {offline ? (
          <div className="auth-offline">
            Paperclip is not answering at <b>/api</b>. Start it at{" "}
            <code>127.0.0.1:3100</code>, then retry.
          </div>
        ) : null}

        <form className="auth-form" onSubmit={submit}>
          <label>
            <span>Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              required
            />
          </label>
          <label>
            <span>Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="password"
              required
            />
          </label>

          {error ? <div className="auth-error">{error}</div> : null}

          <button
            type="submit"
            className="auth-submit"
            disabled={busy || status === "checking"}
          >
            {busy ? "SIGNING IN..." : "SIGN IN"}
          </button>
        </form>

        <div className="auth-foot">
          <button type="button" className="auth-retry" onClick={() => void refresh()}>
            {status === "checking" ? "CHECKING..." : "RETRY CONNECTION"}
          </button>
          <span>PAPERCLIP // AUTHENTICATED</span>
        </div>
      </div>
    </div>
  );
}
