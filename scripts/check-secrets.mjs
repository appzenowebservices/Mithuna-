#!/usr/bin/env node
// Guard against committing credentials.
//
// Scans tracked files only, so local .env files are not reported (they are
// ignored) while a committed .env or a pasted token fails the build.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ALLOWED_ENV_FILES = new Set([".env.example"]);
const SKIP_EXTENSIONS =
  /\.(png|jpe?g|gif|webp|avif|svg|ico|glb|gltf|exr|hdr|onnx|wasm|mp3|wav|ogg|webm|mp4|woff2?|ttf|otf|pdf|zip)$/i;
const SKIP_FILES = /(^|\/)(package-lock\.json|check-secrets\.mjs|.*\.test\.[a-z]+)$/;

const PATTERNS = [
  { name: "private key", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: "NVIDIA NIM token", re: /\bnvapi-[A-Za-z0-9_-]{20,}\b/ },
  // Unquoted KEY=value lines (dotenv style, copy-pasted from a .env) where the
  // name reads as a credential. Quoted values are covered by the pattern below.
  {
    name: "dotenv-style secret assignment",
    re: /^\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*(?:API_?KEY|_KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?)(?:_[A-Za-z0-9]+)*\s*=\s*[^\s#"'`]{12,}\s*$/im,
  },
  {
    name: "hard-coded secret assignment",
    re: /\b(?:api[_-]?key|secret|password|passwd|access[_-]?token|auth[_-]?token)\b\s*[:=]\s*["'`][^"'`\s]{16,}["'`]/i,
  },
];

/** Return findings for a block of text. Exported so it can be unit tested. */
export function findSecrets(text, filename = "<text>") {
  const findings = [];
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    for (const pattern of PATTERNS) {
      if (pattern.re.test(lines[index])) {
        findings.push({ filename, line: index + 1, kind: pattern.name });
      }
    }
  }
  return findings;
}

/** True for a credential-shaped env file that is allowed to be committed. */
export function isForbiddenEnvPath(file) {
  const base = file.split("/").pop();
  return (base === ".env" || base.startsWith(".env.")) && !ALLOWED_ENV_FILES.has(base);
}

export function scan(files, readText = (file) => readFileSync(file, "utf8")) {
  const findings = [];
  for (const file of files) {
    if (isForbiddenEnvPath(file)) {
      findings.push({ filename: file, line: 1, kind: "committed env file" });
      continue;
    }
    if (SKIP_EXTENSIONS.test(file) || SKIP_FILES.test(file)) continue;
    let text;
    try {
      text = readText(file);
    } catch {
      continue;
    }
    if (text.includes("\u0000")) continue; // binary
    findings.push(...findSecrets(text, file));
  }
  return findings;
}

function trackedFiles() {
  const output = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" });
  return output.split("\u0000").filter(Boolean);
}

function main() {
  const findings = scan(trackedFiles());
  if (findings.length === 0) {
    console.log("check-secrets: no credential patterns found in tracked files");
    return;
  }
  console.error("check-secrets: potential credentials found");
  for (const finding of findings) {
    console.error(`  ${finding.filename}:${finding.line}  ${finding.kind}`);
  }
  console.error("Remove the value, rotate the credential, and use a gitignored .env file.");
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
