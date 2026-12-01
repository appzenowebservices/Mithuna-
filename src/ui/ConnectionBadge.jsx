// src/ui/ConnectionBadge.jsx
//
// Small presentational component for the console's three-state connection health
// (live / stale / disconnected). Used in the topbar (pill) and the agents panel
// (title dot) so a board member can always tell fresh data from a dead feed.

import { useConnectionStatus } from "../networking/sync/useConnectionStatus.js";

const META = {
  live: {
    label: "LIVE",
    color: "var(--success)",
    title: "Connected and fresh — state matches Paperclip",
  },
  stale: {
    label: "STALE",
    color: "var(--warning)",
    title: "Connected but data may be stale — no event or poll recently",
  },
  disconnected: {
    label: "OFFLINE",
    color: "var(--danger)",
    title: "Disconnected — cannot reach Paperclip",
  },
};

export function ConnectionBadge({ mode = "dot" }) {
  const { status, socketConnected } = useConnectionStatus();
  const meta = META[status];
  const title =
    status === "live" && !socketConnected
      ? "Connected via polling — live stream is down"
      : meta.title;

  if (mode === "pill") {
    return (
      <span className="conn-badge" title={title} data-state={status}>
        <span className="conn-badge-dot" style={{ background: meta.color }} aria-hidden="true" />
        {meta.label}
      </span>
    );
  }

  return (
    <span className="title-dot" style={{ color: meta.color }} title={title}>
      {meta.label}
    </span>
  );
}
