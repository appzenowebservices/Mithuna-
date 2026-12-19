import { useEffect, useRef, useState } from "react";
import { usePaperclipStore } from "../../networking/sync/paperclipStore";

function CompanyMark({ company, size = 22 }) {
  const [failed, setFailed] = useState(false);
  const url = company?.logoUrl;
  if (url && !failed) {
    return (
      <img
        className="cs-logo"
        src={url}
        alt=""
        width={size}
        height={size}
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
      />
    );
  }
  const initial = (company?.name ?? "?").trim().charAt(0).toUpperCase();
  return (
    <span className="cs-logo cs-logo-fallback" style={{ width: size, height: size }}>
      {initial}
    </span>
  );
}

export function CompanySwitcher() {
  const connected = usePaperclipStore((s) => s.connected);
  const companies = usePaperclipStore((s) => s.companies);
  const company = usePaperclipStore((s) => s.company);
  const setActiveCompany = usePaperclipStore((s) => s.setActiveCompany);
  const fetchCompanies = usePaperclipStore((s) => s.fetchCompanies);
  const connect = usePaperclipStore((s) => s.connect);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const disabled = !connected || companies.length === 0;

  return (
    <div className="company-switcher" ref={ref}>
      <label className="cs-label">COMPANY</label>
      <button
        type="button"
        className={`cs-active ui-interactive ${open ? "open" : ""}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title={company?.name ?? "Select company"}
      >
        <CompanyMark company={company} size={24} />
        <span className="cs-active-name">{company?.name ?? (connected ? "Select…" : "offline")}</span>
        <span className="cs-chevron" aria-hidden="true">▾</span>
      </button>

      {open && (
        <div className="cs-menu" role="listbox">
          {companies.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={c.id === company?.id}
              className={`cs-opt ui-interactive ${c.id === company?.id ? "on" : ""}`}
              onClick={() => {
                setOpen(false);
                if (c.id !== company?.id) setActiveCompany(c.id);
              }}
            >
              <CompanyMark company={c} size={26} />
              <span className="cs-opt-text">
                <span className="cs-opt-name">{c.name}</span>
                <span className="cs-opt-prefix">{c.issuePrefix ?? ""}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      <button
        className="cs-refresh"
        title={connected ? "Refresh companies" : "Retry connecting to the control panel"}
        onClick={() => {
          if (connected) fetchCompanies();
          else connect("The Delegation");
        }}
      >
        ↻
      </button>
    </div>
  );
}
