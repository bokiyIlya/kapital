import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { createHash, sign, verify } from "node:crypto";
const file = (path) => new URL(path, import.meta.url);
const key = process.env.KAPITAL_RELEASE_KEY;
if (!key) throw Error("Укажите путь к закрытому ключу в KAPITAL_RELEASE_KEY");
const bytes = readFileSync(file("../public/downloads/Kapital.exe"));
const { version } = JSON.parse(readFileSync(file("version.json")));
const payload = Buffer.from(
  JSON.stringify({
    product: "kapital-windows-x64",
    version,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  }),
);
const signature = sign(null, payload, readFileSync(key));
if (!verify(null, payload, readFileSync(file("release-public.pem")), signature))
  throw Error("Ключ не соответствует приложению");
const target = file("../public/downloads/windows-release.json");
writeFileSync(
  new URL("windows-release.tmp", target),
  JSON.stringify({
    payload: payload.toString("base64"),
    signature: signature.toString("base64"),
  }) + "\n",
);
renameSync(new URL("windows-release.tmp", target), target);
