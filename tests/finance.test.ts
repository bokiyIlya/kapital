import test from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  blank,
  cents,
  confirmPlan,
  forecast,
  goalStats,
  nextDate,
  validate,
} from "../src/model.ts";
const book = () => {
  const b = blank();
  b.accounts = ["a", "b"].map((id) => ({ id, name: id, amount: "1000" }));
  return b;
};
const op = {
  id: "t",
  account: "a",
  to: "b",
  date: "2024-01-31",
  kind: "Перевод",
  amount: "250",
};
test("Точное преобразование рублей в копейки", () => {
  assert.equal(cents("0,01"), "1");
  assert.equal(cents("-0.10"), "-10");
  for (const s of ["1.001", "Infinity", "1e8", "999999999999999999"])
    assert.throws(() => cents(s));
});
test("Перевод, редактирование и удаление пересчитывают остатки", () => {
  const b = book();
  b.ops.push({ ...op });
  assert.equal(balance(b, "a"), 750);
  assert.equal(balance(b, "b"), 1250);
  b.ops[0].amount = "400";
  assert.equal(balance(b, "a") + balance(b, "b"), 2000);
  b.ops = [];
  assert.equal(balance(b, "b"), 1000);
});
test("Отсутствующий счёт и перевод самому себе отклоняются", () => {
  const b = book();
  b.ops.push({ ...op, to: "a" });
  assert.throws(() => validate(b));
  b.ops[0].to = "c";
  assert.throws(() => validate(b));
});
test("Планы проводятся по подтверждению с сохранением дня месяца", () => {
  const b = book();
  b.plans.push({ ...op, repeat: "Ежемесячно" });
  assert.equal(balance(b, "a"), 1000);
  confirmPlan(b, "t");
  assert.equal(b.plans[0].date, "2024-02-29");
  confirmPlan(b, "t");
  assert.equal(b.plans[0].date, "2024-03-31");
  assert.equal(balance(b, "a"), 500);
  assert.equal(nextDate("2025-01-31", 31), "2025-02-28");
});
test("Однократное событие нельзя провести дважды", () => {
  const b = book();
  b.plans.push({ ...op });
  confirmPlan(b, "t");
  assert.throws(() => confirmPlan(b, "t"));
});
test("Цели совместно ограничены остатком", () => {
  const b = book();
  const g = {
    id: "1",
    account: "a",
    name: "Цель",
    amount: "2000",
    monthly: "100",
    saved: "600",
    date: "2027-01-01",
  };
  b.goals.push(g);
  validate(b);
  assert.equal(goalStats(g, "2026-11-01").need, 700);
  assert.equal(goalStats(g).eta, 14);
  b.goals.push({ ...g, id: "2" });
  assert.throws(() => validate(b));
});
test("Отдельные результаты в номинальных и реальных ценах", () => {
  const end = forecast(10000, 0, 0, 0, 0, 10, 12).at(-1)!;
  assert.equal(end.real, 9091);
  assert.equal(end.nominal, 10000);
});
test("Покупка после достижения резерва проводится один раз", () => {
  const f = forecast(0, 1000, 0, 0, 0, 0, 5, 1000, 2000, true);
  assert.equal(f[2].hit, -1);
  assert.equal(f[3].hit, 3);
  assert.equal(f[5].nominal, 3000);
});
test("Резервная копия сохраняет данные, повреждённая дата отклоняется", () => {
  const b = book();
  b.ops.push({ ...op });
  const copy = JSON.parse(JSON.stringify(b));
  validate(copy);
  assert.deepEqual(copy, b);
  copy.ops[0].date = "2025-02-31";
  assert.throws(() => validate(copy));
});

import { isMandatoryExpense } from "../src/model.ts";
test("Обычный расход, обязательный расход и подтверждение из календаря", () => {
  const b = book(),
    r = { ...op, kind: "Расход", repeat: "Ежемесячно" };
  assert.equal(isMandatoryExpense(r), false);
  assert.equal(isMandatoryExpense({ ...r, name: "Аренда" }), true);
  assert.equal(
    isMandatoryExpense({ ...r, name: "Шаблон", mandatory: "0" }),
    false,
  );
  assert.equal(isMandatoryExpense({ ...r, mandatory: "1" }), true);
  b.plans.push({ ...r });
  confirmPlan(b, r.id);
  assert.equal(isMandatoryExpense(b.ops[0]), true);
  assert.equal(isMandatoryExpense({ ...b.ops[0], kind: "Перевод" }), false);
});
