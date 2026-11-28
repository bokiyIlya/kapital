import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runInNewContext } from "node:vm";

test("Service worker кэширует вложенные ресурсы и возвращает страницу без сети", async () => {
  const root = mkdtempSync(join(tmpdir(), "kapital-sw-"));
  try {
    const files = [
      "index.html",
      "assets/app.js",
      "assets/css/style.css",
      "manifest.webmanifest",
      "icon192.png",
    ];
    for (const file of files) {
      const target = join(root, "dist", file);
      mkdirSync(join(target, ".."), { recursive: true });
      writeFileSync(target, file);
    }
    execFileSync(process.execPath, [resolve("offline.mjs")], { cwd: root });
    const origin = "https://example.test";
    const listeners = new Map();
    const entries = new Map();
    const cache = {
      addAll: async (paths: string[]) => {
        for (const path of paths) {
          entries.set(
            new URL(path, origin).href,
            readFileSync(join(root, "dist", path), "utf8"),
          );
        }
      },
      match: async (key: string | { url: string }) =>
        entries.get(
          new URL(typeof key === "string" ? key : key.url, origin).href,
        ),
    };
    runInNewContext(readFileSync(join(root, "dist/sw.js"), "utf8"), {
      URL,
      location: { origin },
      self: {
        addEventListener: (event: string, cb: Function) =>
          listeners.set(event, cb),
        skipWaiting: async () => {},
        clients: { claim: async () => {} },
      },
      caches: { open: async () => cache, keys: async () => [] },
      fetch: () => {
        throw Error("Сеть отключена");
      },
    });
    for (const event of ["install", "activate"]) {
      let done;
      listeners.get(event)({ waitUntil: (p: Promise<void>) => (done = p) });
      await done;
    }
    for (const file of files) {
      let result;
      listeners.get("fetch")({
        request: {
          method: "GET",
          mode: file === "index.html" ? "navigate" : "cors",
          url: origin + "/" + (file === "index.html" ? "" : file),
        },
        respondWith: (p: Promise<string>) => (result = p),
      });
      assert.equal(await result, file);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
