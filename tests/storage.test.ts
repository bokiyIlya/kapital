import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import Dexie from "dexie";
import { read, change } from "../src/data.ts";
test("Профили изолированы, повторное подключение читает сохранённые данные", async () => {
  const demo = await read("demo");
  assert.ok(demo.ops.length);
  assert.equal((await read("personal")).ops.length, 0);
  await change("personal", (b) => {
    b.accounts.push({ id: "test", name: "Наличные", amount: "500" });
  });
  const reopened = new Dexie("kapital-local");
  await reopened.open();
  assert.equal(
    (await reopened.table("books").get("personal")).book.accounts[0].amount,
    "500",
  );
  reopened.close();
  assert.deepEqual(await read("demo"), demo);
});
test("Импорт через транзакцию восстанавливает копию; некорректный импорт откатывается", async () => {
  const original = await read("demo"),
    copy = JSON.parse(JSON.stringify(original));
  await read("import");
  await change("import", (b) => Object.assign(b, copy));
  assert.deepEqual(await read("import"), original);
  await assert.rejects(
    change("import", (b) => {
      b.ops[0].account = "missing";
    }),
  );
  assert.deepEqual(await read("import"), original);
});

import {
  hasImportBackup,
  importBook,
  restoreBeforeImport,
} from "../src/data.ts";
test("Отмена импорта возвращает прежние записи только в выбранном профиле", async () => {
  const before = await read("rollback"),
    other = await read("unaffected"),
    incoming = await read("demo");
  await importBook("rollback", incoming);
  assert.ok(await hasImportBackup("rollback"));
  assert.equal(await hasImportBackup("unaffected"), false);
  await assert.rejects(
    importBook("rollback", { ...incoming, version: 0 } as never),
  );
  assert.deepEqual(await restoreBeforeImport("rollback"), before);
  assert.equal(await hasImportBackup("rollback"), false);
  assert.deepEqual(await read("unaffected"), other);
  await assert.rejects(restoreBeforeImport("rollback"));
});
