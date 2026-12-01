// test/check-secrets.test.js
//
// Unit tests for the commit-time secret guardrail (scripts/check-secrets.mjs).
// Ported to the project's node:test convention from the Vitest suite on the
// chore/engineering-baseline branch. No external runner.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  findSecrets,
  isForbiddenEnvPath,
  scan,
} from "../scripts/check-secrets.mjs";

test("findSecrets flags a GitHub token on its line", () => {
  const text = ["const ok = 1;", "const token = 'ghp_" + "a".repeat(36) + "';"].join("\n");
  assert.deepEqual(findSecrets(text, "src/file.js"), [
    { filename: "src/file.js", line: 2, kind: "GitHub token" },
  ]);
});

test("findSecrets flags hard-coded secret assignments", () => {
  const text = 'password = "' + "x".repeat(24) + '"';
  assert.equal(findSecrets(text)[0].kind, "hard-coded secret assignment");
});

test("findSecrets flags an NVIDIA NIM key", () => {
  const text = "key: nvapi-" + "a1b2c3d4e5".repeat(3);
  assert.equal(findSecrets(text)[0].kind, "NVIDIA NIM token");
});

test("findSecrets flags an unquoted dotenv-style credential", () => {
  const text = "NVIDIA_NIM_API_KEY=" + "n".repeat(20);
  assert.equal(findSecrets(text)[0].kind, "dotenv-style secret assignment");
});

test("findSecrets does not flag non-credential lookalikes or empty values", () => {
  assert.deepEqual(findSecrets("tokenizer=huggingface/tokenizers"), []);
  assert.deepEqual(findSecrets("VLM_API_KEY="), []);
  assert.deepEqual(findSecrets("VLM_API_URL=https://api.example.com/vlm"), []);
});

test("findSecrets ignores prose and short values", () => {
  assert.deepEqual(findSecrets('password = "short"'), []);
  assert.deepEqual(findSecrets("// tokens are redacted by the logger"), []);
});

test("isForbiddenEnvPath flags .env variants but allows .env.example", () => {
  assert.equal(isForbiddenEnvPath(".env"), true);
  assert.equal(isForbiddenEnvPath("nested/.env.local"), true);
  assert.equal(isForbiddenEnvPath(".env.example"), false);
});

test("scan flags a committed .env but allows .env.example", () => {
  const findings = scan([".env", ".env.example"], () => "TOKEN=abc");
  assert.deepEqual(findings, [{ filename: ".env", line: 1, kind: "committed env file" }]);
});

test("scan skips binaries and lockfiles", () => {
  const findings = scan(
    ["public/logo.png", "package-lock.json"],
    () => "ghp_" + "a".repeat(36)
  );
  assert.deepEqual(findings, []);
});
