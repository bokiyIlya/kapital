import { readdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js")
  .map(
    (f) =>
      "./" +
      (f.parentPath + "/" + f.name)
        .replaceAll("\\", "/")
        .replace(/^dist\//, ""),
  )
  .filter((path) => !path.startsWith("./downloads/"));
writeFileSync(
  "dist/sw.js",
  `const name='kapital-${randomUUID()}';self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(${JSON.stringify(files)})).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kapital-')&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin&&!new URL(e.request.url).pathname.startsWith('/downloads/'))e.respondWith(caches.open(name).then(async c=>await c.match(e.request.mode==='navigate'?'./index.html':e.request)||fetch(e.request)))})`,
);
