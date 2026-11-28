export type Row = { id: string; [key: string]: string };
export type Book = {
  version: 2;
  accounts: Row[];
  ops: Row[];
  goals: Row[];
  limits: Row[];
  plans: Row[];
  templates: Row[];
};
export type Table = Exclude<keyof Book, "version">;
export const blank = (): Book => ({
  version: 2,
  accounts: [],
  ops: [],
  goals: [],
  limits: [],
  plans: [],
  templates: [],
});
export const uid = () => crypto.randomUUID();
export const date = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const month = date().slice(0, 7);
export const money = (x: number) =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(x / 100) +
  " ₽";
export function cents(s: string) {
  if (!/^-?\d+(?:[.,]\d{1,2})?$/.test(s))
    throw Error("Введите сумму с точностью до копейки");
  const [a, b = ""] = s.replace(",", ".").replace("-", "").split(".");
  const n =
    (Number(a) * 100 + Number(b.padEnd(2, "0"))) * (s.startsWith("-") ? -1 : 1);
  if (!Number.isSafeInteger(n)) throw Error("Слишком большая сумма");
  return String(n);
}
export const effect = (r: Row, id: string) =>
  (r.account === id ? (r.kind === "Доход" ? 1 : -1) * +r.amount : 0) +
  (r.kind === "Перевод" && r.to === id ? +r.amount : 0);
export const balance = (b: Book, id: string, until = "9999") =>
  +(b.accounts.find((a) => a.id === id)?.amount || 0) +
  b.ops.filter((o) => o.date <= until).reduce((s, o) => s + effect(o, id), 0);
export const sum = (rows: Row[], key = "amount") =>
  rows.reduce((s, r) => s + Number(r[key] || 0), 0);
export function nextDate(d: string, anchor: number) {
  const [y, m] = d.split("-").map(Number);
  return date(
    new Date(y, m, Math.min(anchor, new Date(y, m + 1, 0).getDate())),
  );
}
export function isMandatoryExpense(row: Row) {
  if (row.kind !== "Расход") return false;
  if (row.mandatory !== undefined) return row.mandatory === "1";
  // Старые подтверждения сохраняли название и периодичность платежа.
  return Boolean(row.name?.trim() && row.repeat);
}

// Each series stores the first unpaid date and any later months paid ahead.
function paidMonths(p: Row) {
  return (p.paidMonths || "").split(",").filter(Boolean);
}
export function occurrence(p: Row, period: string): Row | undefined {
  const first = p.date.slice(0, 7);
  if (period < first || paidMonths(p).includes(period)) return;
  if (period === first) return p;
  if (p.repeat !== "Ежемесячно") return;
  const [year, m] = period.split("-").map(Number);
  const day = Math.min(
    Number(p.anchor || p.date.slice(-2)),
    new Date(year, m, 0).getDate(),
  );
  return { ...p, date: period + "-" + String(day).padStart(2, "0") };
}
function monthNumber(s: string) {
  return +s.slice(0, 4) * 12 + +s.slice(5, 7);
}
export function pendingExpenseTotal(plans: Row[], period: string) {
  return plans.reduce((total, p) => {
    const months = monthNumber(period) - monthNumber(p.date);
    if (p.kind !== "Расход" || months < 0) return total;
    const count =
      p.repeat === "Ежемесячно"
        ? months +
          1 -
          paidMonths(p).filter((m) => m >= p.date.slice(0, 7) && m <= period)
            .length
        : 1;
    return total + count * Number(p.amount);
  }, 0);
}
export function confirmPlan(b: Book, id: string, expectedDate?: string) {
  const p = b.plans.find((x) => x.id === id);
  const due = expectedDate || p?.date;
  if (!p || !due || occurrence(p, due.slice(0, 7))?.date !== due)
    throw Error("Платёж уже обработан или перенесён");
  const op = {
    ...p,
    id: uid(),
    date: due,
    mandatory: p.kind === "Расход" ? "1" : "0",
  } as Row;
  delete op.paidMonths;
  b.ops.push(op);
  if (p.repeat !== "Ежемесячно") {
    b.plans = b.plans.filter((x) => x.id !== id);
    return;
  }
  p.anchor ||= p.date.slice(-2);
  const paid = new Set(paidMonths(p));
  paid.add(due.slice(0, 7));
  while (paid.delete(p.date.slice(0, 7))) p.date = nextDate(p.date, +p.anchor);
  p.paidMonths = [...paid].sort().join(",");
}

export function limitsForMonth(limits: Row[], period: string) {
  const byCategory = new Map<string, Row>();
  for (const l of limits) {
    if (l.month !== period && !(l.repeat === "Ежемесячно" && l.month < period))
      continue;
    const prev = byCategory.get(l.category);
    if (!prev || prev.month < l.month) byCategory.set(l.category, l);
  }
  return [...byCategory.values()];
}

export function deleteAccount(b: Book, id: string) {
  const a = b.accounts.find((x) => x.id === id);
  if (!a) throw Error("Счёт уже удалён");
  const touches = (r: Row) =>
    r.account === id || (r.kind === "Перевод" && r.to === id);
  b.accounts = b.accounts.filter((x) => x.id !== id);
  b.ops = b.ops.filter((r) => {
    if (!touches(r)) return true;
    if (r.kind !== "Перевод") return false;
    const outgoing = r.account === id;
    if (!b.accounts.some((x) => x.id === (outgoing ? r.to : r.account)))
      return false;
    r[outgoing ? "formerSource" : "formerDestination"] = a.name;
    r[outgoing ? "account" : "to"] = "";
    return true;
  });
  b.goals = b.goals.filter((r) => r.account !== id);
  b.plans = b.plans.filter((r) => !touches(r));
  b.templates = b.templates.filter((r) => !touches(r));
}
export function goalStats(g: Row, now = date()) {
  const left = Math.max(0, +g.amount - +g.saved);
  const months = Math.max(
    0,
    (+g.date.slice(0, 4) - +now.slice(0, 4)) * 12 +
      +g.date.slice(5, 7) -
      +now.slice(5, 7),
  );
  const need = Math.ceil(left / Math.max(1, months));
  return {
    left,
    need,
    delta: +g.monthly - need,
    pct: Math.min(100, Math.floor((+g.saved / +g.amount) * 100)),
    eta: left === 0 ? 0 : +g.monthly ? Math.ceil(left / +g.monthly) : Infinity,
  };
}
export function validate(b: Book) {
  if (b.version !== 2) throw Error("Неизвестная версия данных");
  const has = (id: string) => b.accounts.some((a) => a.id === id);
  for (const t of Object.keys(blank()).filter(
    (k) => k !== "version",
  ) as Table[]) {
    const rows = b[t];
    if (
      !Array.isArray(rows) ||
      new Set(rows.map((r) => r.id)).size !== rows.length
    )
      throw Error("Ошибка структуры данных");
    for (const r of rows) {
      if (!r.id || Object.values(r).some((v) => typeof v !== "string"))
        throw Error("Некорректная запись");
      for (const k of [
        "amount",
        ...(t === "goals" ? ["saved", "monthly"] : []),
      ])
        if (
          !/^-?\d+$/.test(r[k]) ||
          !Number.isSafeInteger(+r[k]) ||
          (t !== "accounts" && +r[k] < 0)
        )
          throw Error("Некорректная сумма");
      const formerSource =
        t === "ops" &&
        r.kind === "Перевод" &&
        r.account === "" &&
        !!r.formerSource &&
        has(r.to);
      const formerDestination =
        t === "ops" &&
        r.kind === "Перевод" &&
        r.to === "" &&
        !!r.formerDestination &&
        has(r.account);
      if (
        ["ops", "plans", "templates", "goals"].includes(t) &&
        !has(r.account) &&
        !formerSource
      )
        throw Error("Выберите счёт");
      if (["ops", "plans", "templates"].includes(t)) {
        if (!["Доход", "Расход", "Перевод"].includes(r.kind) || +r.amount <= 0)
          throw Error("Проверьте тип и сумму операции");
        if (
          r.kind === "Перевод" &&
          ((!has(r.to) && !formerDestination) || r.to === r.account)
        )
          throw Error("Выберите два разных счёта");
      }
      if (
        ["ops", "plans", "goals"].includes(t) &&
        (!/^\d{4}-\d\d-\d\d$/.test(r.date) ||
          date(new Date(r.date + "T12:00:00")) !== r.date)
      )
        throw Error("Проверьте дату");
      if (t === "plans" && r.repeat === "Ежемесячно") {
        if (
          r.anchor &&
          (!/^\d{1,2}$/.test(r.anchor) || +r.anchor < 1 || +r.anchor > 31)
        )
          throw Error("Проверьте день повторения");
        const paid = paidMonths(r);
        if (
          new Set(paid).size !== paid.length ||
          paid.some(
            (m) =>
              !/^\d{4}-(0[1-9]|1[0-2])$/.test(m) || m <= r.date.slice(0, 7),
          )
        )
          throw Error("Проверьте подтверждённые месяцы");
      }
      if (t === "goals" && (+r.amount <= 0 || +r.saved > +r.amount))
        throw Error("Проверьте накопления цели");
      if (["accounts", "goals"].includes(t) && !r.name?.trim())
        throw Error("Введите название");
      if (
        t === "limits" &&
        (!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month) || !r.category?.trim())
      )
        throw Error("Проверьте месяц и категорию");
    }
  }
  for (const a of b.accounts) {
    if (
      sum(
        b.goals.filter((g) => g.account === a.id),
        "saved",
      ) > Math.max(0, balance(b, a.id))
    )
      throw Error("Распределённые по целям средства превышают остаток счёта");
  }
}
