import { execFileSync } from "node:child_process";
import { mkdirSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const cwd = fileURLToPath(new URL(".", import.meta.url));
const root = fileURLToPath(new URL("../", import.meta.url));
const run = (bin, args, dir, env = process.env) =>
  execFileSync(bin, args, { cwd: dir, env, stdio: "inherit" });
run(process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit"], root);
run(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "build",
    "--config",
    "desktop/vite.mjs",
    "--mode",
    "desktop",
    "--outDir",
    "desktop/assets",
    "--emptyOutDir",
  ],
  root,
);
for (const asset of ["icon192.png", "icon512.png", "manifest.webmanifest"]) {
  copyFileSync(
    new URL("../public/" + asset, import.meta.url),
    new URL("assets/" + asset, import.meta.url),
  );
}
mkdirSync(new URL("release", import.meta.url), { recursive: true });
run(
  "go",
  [
    "run",
    "github.com/akavel/rsrc@v0.10.2",
    "-arch",
    "amd64",
    "-manifest",
    "kapital.manifest",
    "-ico",
    "kapital.ico",
    "-o",
    "resources_windows_amd64.syso",
  ],
  cwd,
);
run(
  "go",
  [
    "build",
    "-buildvcs=false",
    "-trimpath",
    "-tags",
    "desktop,production,wv2runtime.browser",
    "-ldflags",
    "-s -w -H=windowsgui",
    "-o",
    "release/Kapital.exe",
    ".",
  ],
  cwd,
  { ...process.env, GOOS: "windows", GOARCH: "amd64", CGO_ENABLED: "0" },
);

mkdirSync(new URL("../public/downloads/", import.meta.url), {
  recursive: true,
});
copyFileSync(
  new URL("release/Kapital.exe", import.meta.url),
  new URL("../public/downloads/Kapital.exe", import.meta.url),
);
