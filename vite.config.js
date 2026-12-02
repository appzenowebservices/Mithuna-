import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const publicRoot = normalize(join(here, "public"));
const vadRoot = normalize(join(publicRoot, "vad"));

const VAD_MIME = {
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".onnx": "application/octet-stream",
};

// onnxruntime-web dynamically import()s its wasm glue (*.mjs) at runtime. In
// dev, Vite's transform middleware 500s such requests for files under /public
// ("should not be imported from source code"), killing the VAD. Serve /vad/
// straight off disk before Vite's transforms so the raw Emscripten glue loads.
function vadStaticPlugin() {
  return {
    name: "vad-static-assets",
    configureServer(server) {
      server.middlewares.use("/vad", async (req, res, next) => {
        try {
          // Express strips the "/vad" mount prefix, leaving rel="/file".
          const rel = decodeURIComponent((req.url || "").split("?")[0]);
          const file = normalize(join(vadRoot, rel));
          if (!file.startsWith(vadRoot)) return next();
          const data = await readFile(file);
          const ext = file.slice(file.lastIndexOf(".")).toLowerCase();
          res.statusCode = 200;
          res.setHeader("Content-Type", VAD_MIME[ext] || "application/octet-stream");
          res.end(data);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

// Stamp every production build with its identity (package version + the exact
// git commit it was built from) into `dist/build-info.json`. This is the
// artifact the release smoke check #10 curls to prove "deployed commit equals
// release commit".
//
// Resolution order:
//   1. `git rev-parse HEAD` — the local/dev build (git is present).
//   2. `APP_COMMIT` env var — the Docker build, where `.dockerignore` keeps
//      `.git` out of the context; the compose build passes it as a build arg.
//   3. "unknown" — never fail the build over a missing stamp.
function buildInfoPlugin() {
  const pkg = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));
  let commit = "";
  try {
    commit = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();
  } catch {
    commit = "";
  }
  if (!commit) commit = process.env.APP_COMMIT || "unknown";
  return {
    name: "mithuna-build-info",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "build-info.json",
        source: JSON.stringify(
          { name: pkg.name, version: pkg.version, commit, builtAt: new Date().toISOString() },
          null,
          2,
        ),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const paperclipPort = parseInt(env.PAPERCLIP_PORT || "3100", 10);
  const hermesPort = parseInt(env.HERMES_PORT || "8765", 10);
  const paperclipOrigin = `http://localhost:${paperclipPort}`;

  return {
    plugins: [react(), vadStaticPlugin(), buildInfoPlugin()],
    root: ".",
    resolve: {
      // transformers.js (STT) and kokoro-js (TTS) each bring their own nested
      // onnxruntime-web builds (1.26.0-dev / 1.22.0-dev). The 1.26.0-dev build
      // fails to create a session for whisper's blockwise-int8 ONNX files
      // (TransposeDQWeightsForMatMulNBits: missing scale). Dedupe to the root
      // 1.27.0 build, which handles them (and is already the build the VAD uses).
      dedupe: ["onnxruntime-web"],
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
    },
    // The landing route lazy-loads Remotion; pre-bundle it so a first visit
    // doesn't trigger a mid-session dependency re-optimize.
    optimizeDeps: {
      include: ["remotion", "@remotion/player"],
    },
    server: {
      port: 3000,
      proxy: {
        "/api": {
          target: `http://localhost:${paperclipPort}`,
          changeOrigin: true,
          ws: true,
          headers: { Origin: paperclipOrigin },
          // Paperclip's Better Auth checks the Origin header. From Mithuna the
          // browser origin is localhost:3000, which the panel does not trust;
          // rewrite it to the upstream origin so sign-in and websockets are
          // accepted. Cookies are still issued to Mithuna's own origin.
          configure: (proxy) => {
            proxy.on("proxyReq", (proxyReq) => {
              proxyReq.setHeader("origin", paperclipOrigin);
            });
            proxy.on("proxyReqWs", (proxyReq) => {
              proxyReq.setHeader("origin", paperclipOrigin);
            });
            proxy.on("proxyRes", (proxyRes) => {
              const cookies = proxyRes.headers["set-cookie"];
              if (!cookies) return;
              proxyRes.headers["set-cookie"] = cookies.map((cookie) =>
                cookie
                  .replace(/;\s*Domain=[^;]+/gi, "")
                  .replace(/;\s*Secure/gi, "")
                  .replace(/;\s*SameSite=None/gi, "; SameSite=Lax")
              );
            });
          },
        },
        "/hermes": {
          target: `http://localhost:${hermesPort}`,
          changeOrigin: true,
          ws: true,
          rewrite: (path) => path.replace(/^\/hermes/, ""),
        },
      },
    },
  };
});
