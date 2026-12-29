import { defineConfig, type Plugin } from "vite";
import preact from "@preact/preset-vite";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/** This build's id: the app knows it (__RUSHS_BUILD__), its worker uses it, version.json tells the phone the newest. */
const BUILD_ID = Date.now().toString(36);

/** The service worker gets the list of this build's files, so the whole app is on the phone after one visit. */
function precacheList(): Plugin {
  return {
    name: "precache-list",
    apply: "build",
    closeBundle() {
      const dist = resolve(__dirname, "dist");
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = join(d, f);
          if (statSync(p).isDirectory()) { if (f !== "packs") walk(p); }   // (Claude's files for one video: fetched fresh, never kept)
          else if (!/sw\.js$|\.map$|^version\.json$/.test(f)) files.push(relative(dist, p).split("\\").join("/"));
        }
      };
      walk(dist);
      const sw = join(dist, "sw.js");
      const id = BUILD_ID;
      writeFileSync(join(dist, "version.json"), JSON.stringify({ id }));
      writeFileSync(sw, readFileSync(sw, "utf8").replace('const BUILD = { id: "dev", files: [] };', `const BUILD = ${JSON.stringify({ id, files })};`));
    },
  };
}

/** Content security policy in a <meta> (GitHub Pages sends no headers): code only from the app itself; WebAssembly
 * and blob workers for the AAC sound encoder; the only other place it may talk to is the site's own server, for the reels
 * he posts ("Publier"). */
function csp(): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob: https://jmedorwtksxxnzwyjvbz.supabase.co",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
  ].join("; ");
  return {
    name: "csp",
    apply: "build",
    transformIndexHtml: (html) => html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  };
}

export default defineConfig(({ command }: { command: string }) => ({
  base: "./",
  define: { __RUSHS_BUILD__: JSON.stringify(command === "build" ? BUILD_ID : "dev") },
  plugins: [preact(), csp(), precacheList()],
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 1200 },
  worker: { format: "es" },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
}) as never);
