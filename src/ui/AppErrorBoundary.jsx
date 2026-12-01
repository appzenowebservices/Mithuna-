// Last line of defence for render-time crashes.
//
// A thrown component must not leave a blank page: log a structured record and
// show a recoverable, readable fallback.

import { Component } from "react";
import { logger } from "../shared/logging/logger.js";

const panelStyle = {
  minHeight: "100vh",
  display: "grid",
  placeItems: "center",
  padding: 24,
  background: "#FDF7F2",
  color: "#352A40",
  fontFamily: "Nunito, system-ui, sans-serif",
};

const cardStyle = {
  maxWidth: 520,
  padding: 24,
  border: "1px solid #ECDBE4",
  borderRadius: 12,
  background: "#FFFFFF",
};

export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    logger.error("react_render_error", {
      error,
      componentStack: info?.componentStack,
    });
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div style={panelStyle} role="alert" data-testid="app-error-boundary">
        <div style={cardStyle}>
          <h1 style={{ marginTop: 0, fontSize: 20 }}>Something went wrong</h1>
          <p style={{ lineHeight: 1.5 }}>
            The interface hit an unexpected error. It has been logged. Reload to continue.
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
