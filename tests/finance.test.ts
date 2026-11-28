import test from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  blank,
  cents,
  confirmPlan,
  occurrence,
  pendingExpenseTotal,
  deleteAccount,
  limitsForMonth,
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

test("Месячный план виден заранее. Подтверждение марта сохраняет январь и февраль", () => {
  const b = book(),
    p = { ...op, kind: "Расход", repeat: "Ежемесячно" };
  b.plans = [p];
  assert.equal(occurrence(p, "2023-12"), undefined);
  assert.equal(occurrence(p, "2024-02")?.date, "2024-02-29");
  assert.equal(occurrence(p, "2025-02")?.date, "2025-02-28");
  assert.equal(pendingExpenseTotal(b.plans, "2024-03"), 750);
  assert.equal(balance(b, "a"), 1000);
  confirmPlan(b, p.id, "2024-03-31");
  assert.equal(b.ops[0].date, "2024-03-31");
  assert.equal(occurrence(p, "2024-03"), undefined);
  assert.throws(() => confirmPlan(b, p.id, "2024-03-31"));
  assert.throws(() => confirmPlan(b, p.id, "2024-02-28"));
  assert.equal(pendingExpenseTotal(b.plans, "2024-03"), 500);
  confirmPlan(b, p.id, "2024-01-31");
  confirmPlan(b, p.id, "2024-02-29");
  assert.equal(p.date, "2024-04-30");
  assert.equal(occurrence(p, "2024-05")?.date, "2024-05-31");
  validate(b);
  assert.equal(
    occurrence({ ...p, repeat: "Однократно" }, "2024-05"),
    undefined,
  );
});
test("Расходная статья повторяется с выбранного месяца, отдельный план месяца имеет приоритет", () => {
  const series = {
    id: "x",
    category: "Связь",
    month: "2026-11",
    amount: "500",
    repeat: "Ежемесячно",
  };
  const once = {
    ...series,
    id: "y",
    month: "2027-01",
    amount: "600",
    repeat: "Однократно",
  };
  const old = { id: "z", category: "Такси", amount: "100", month: "2026-12" };
  assert.deepEqual(limitsForMonth([once, series, old], "2026-10"), []);
  assert.deepEqual(limitsForMonth([once, series, old], "2026-12"), [
    series,
    old,
  ]);
  assert.deepEqual(limitsForMonth([once, series, old], "2027-01"), [once]);
  assert.deepEqual(limitsForMonth([once, series, old], "2027-02"), [series]);
});
test("Удаление счёта сохраняет обе стороны переводов в истории оставшихся счетов", () => {
  const b = book();
  b.accounts.push({ id: "c", name: "Третий", amount: "0" });
  b.ops = [
    op,
    { ...op, id: "return", account: "b", to: "a", amount: "50" },
    { ...op, id: "debit", kind: "Расход", amount: "50" },
    { ...op, id: "income", account: "c", kind: "Доход" },
  ].map((r) => ({ ...r }));
  b.plans = [{ ...op, account: "b", to: "a", repeat: "Ежемесячно" }];
  b.templates = [{ ...op }];
  b.goals = [
    {
      id: "g",
      account: "a",
      amount: "20",
      saved: "10",
      monthly: "5",
      date: "2027-01-01",
      name: "Цель",
    },
  ];
  const other = balance(b, "b");
  deleteAccount(b, "a");
  validate(b);
  assert.deepEqual(
    b.accounts.map((a) => a.id),
    ["b", "c"],
  );
  assert.equal(balance(b, "b"), other);
  assert.equal(balance(b, "c"), 250);
  assert.deepEqual(
    b.ops.map((o) => o.id),
    ["t", "return", "income"],
  );
  assert.equal(b.ops[0].formerSource, "a");
  assert.equal(b.ops[1].formerDestination, "a");
  assert.equal(b.templates.length + b.goals.length + b.plans.length, 0);
  const copy = JSON.parse(JSON.stringify(b));
  validate(copy);
  deleteAccount(copy, "b");
  validate(copy);
  assert.deepEqual(
    copy.ops.map((r: { id: string }) => r.id),
    ["income"],
  );
});
