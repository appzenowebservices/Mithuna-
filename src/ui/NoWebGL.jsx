// src/ui/NoWebGL.jsx
//
// Graceful degradation for environments where WebGL is unavailable (GPU
// disabled, hardware acceleration off, GPU process crashed and blocked).
// Renders a themed 2D placeholder so the app and the LIVE voice call keep
// working even though the 3D simulation can't start.

import { useState } from "react";

const shell = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "var(--background)",
  color: "var(--hud-text)",
  textAlign: "center",
  padding: 24,
  boxSizing: "border-box",
  fontFamily: "inherit",
};

const card = {
  width: "min(460px, 100%)",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 10,
  padding: "30px 26px",
  borderRadius: 22,
  background: "var(--surface)",
  border: "1px solid var(--border)",
  boxShadow: "0 24px 60px rgba(53, 42, 64, 0.12)",
};

const title = {
  fontFamily: "var(--font-display)",
  fontSize: 17,
  fontWeight: 700,
  letterSpacing: "0.08em",
  color: "var(--text)",
};

const sub = {
  fontSize: 11,
  letterSpacing: "0.16em",
  color: "var(--text-muted)",
  maxWidth: 340,
  lineHeight: 1.7,
};

const btn = {
  marginTop: 4,
  padding: "10px 22px",
  border: "1px solid var(--border-strong)",
  background: "var(--surface-2)",
  color: "var(--text)",
  cursor: "pointer",
  fontFamily: "var(--font-mono)",
  fontWeight: 700,
  fontSize: 10,
  letterSpacing: "0.16em",
  borderRadius: 999,
};

const hint = {
  fontSize: 11,
  color: "var(--text-muted)",
  maxWidth: 360,
  lineHeight: 1.7,
  marginTop: 4,
};

export function NoWebGL({ onRetry }) {
  const [showHint, setShowHint] = useState(false);

  return (
    <div style={shell}>
      <div style={card}>
        <div style={title}>3D VIEW UNAVAILABLE</div>
        <div style={sub}>WEBGL COULD NOT BE INITIALIZED</div>
        <button
          type="button"
          className="ui-interactive"
          style={btn}
          onClick={onRetry}
        >
          RETRY 3D
        </button>
        <button
          type="button"
          className="ui-interactive"
          style={{ ...btn, marginTop: 0, background: "transparent" }}
          onClick={() => setShowHint((v) => !v)}
        >
          {showHint ? "HIDE TROUBLESHOOTING" : "TROUBLESHOOTING"}
        </button>
        {showHint && (
          <p style={hint}>
            The simulation needs a WebGL-capable GPU. Enable "Use graphics
            acceleration when available" in your browser's system settings (or
            restart the browser after a GPU crash), then press RETRY 3D. Voice
            calls, chat, and panels keep working in the meantime.
          </p>
        )}
      </div>
    </div>
  );
}
