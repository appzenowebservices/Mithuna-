import { describe, expect, it } from "vitest";
import { findSecrets, isForbiddenEnvPath, scan } from "./check-secrets.mjs";

describe("findSecrets", () => {
  it("finds a GitHub token on its line", () => {
    const text = ["const ok = 1;", "const token = 'ghp_" + "a".repeat(36) + "';"].join("\n");
    expect(findSecrets(text, "src/file.js")).toEqual([
      { filename: "src/file.js", line: 2, kind: "GitHub token" },
    ]);
  });

  it("finds hard-coded secret assignments", () => {
    const text = 'password = "' + "x".repeat(24) + '"';
    expect(findSecrets(text)[0].kind).toBe("hard-coded secret assignment");
  });

  it("ignores prose and short values", () => {
    expect(findSecrets('password = "short"')).toEqual([]);
    expect(findSecrets("// tokens are redacted by the logger")).toEqual([]);
  });
});

describe("scan", () => {
  it("flags a committed .env but allows .env.example", () => {
    expect(isForbiddenEnvPath(".env")).toBe(true);
    expect(isForbiddenEnvPath("nested/.env.local")).toBe(true);
    expect(isForbiddenEnvPath(".env.example")).toBe(false);

    const findings = scan([".env", ".env.example"], () => "TOKEN=abc");
    expect(findings).toEqual([{ filename: ".env", line: 1, kind: "committed env file" }]);
  });

  it("skips binaries and lockfiles", () => {
    const findings = scan(["public/logo.png", "package-lock.json"], () => "ghp_" + "a".repeat(36));
    expect(findings).toEqual([]);
  });
});
