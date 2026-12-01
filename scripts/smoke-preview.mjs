#!/usr/bin/env node
// Deployment smoke check: fail loudly when the built app is not serving.
//
//   node scripts/smoke-preview.mjs http://127.0.0.1:8080/healthz
//   node scripts/smoke-preview.mjs http://127.0.0.1:4173/

const url = process.argv[2] ?? "http://127.0.0.1:8080/healthz";
const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS ?? 5000);

try {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  const body = (await response.text()).trim().slice(0, 200);
  if (!response.ok) {
    console.error(`smoke: ${url} -> HTTP ${response.status}: ${body}`);
    process.exit(1);
  }
  console.log(`smoke: ${url} -> HTTP ${response.status} (${body.length} bytes)`);
} catch (error) {
  console.error(`smoke: ${url} -> ${error?.message ?? error}`);
  process.exit(1);
}
