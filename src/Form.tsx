import { useState } from "react";
import { X } from "lucide-react";
import {
  cents,
  isMandatoryExpense,
  date,
  month,
  uid,
  type Book,
  type Row,
  type Table,
} from "./model";
const fields: Record<Table, string[]> = {
  accounts: ["name", "type", "customType", "amount", "color", "icon"],
  ops: ["kind", "amount", "account", "to", "date", "category", "sub", "note"],
  plans: [
    "name",
    "kind",
    "amount",
    "account",
    "to",
    "date",
    "category",
    "repeat",
  ],
  templates: [
    "name",
    "kind",
    "amount",
    "account",
    "to",
    "category",
    "sub",
    "note",
  ],
  goals: ["name", "amount", "saved", "monthly", "date", "priority", "account"],
  limits: ["month", "category", "amount", "repeat"],
};
const labels: Record<string, string> = {
  name: "Название",
  type: "Тип счёта",
  customType: "Название типа счёта",
  amount: "Сумма, ₽",
  saved: "Уже накоплено, ₽",
  monthly: "Взнос в месяц, ₽",
  color: "Цвет",
  icon: "Значок",
  kind: "Тип операции",
  account: "Счёт",
  to: "Счёт зачисления",
  date: "Дата",
  month: "Месяц",
  category: "Категория",
  sub: "Подкатегория",
  note: "Комментарий",
  repeat: "Повторение",
  priority: "Приоритет",
};
export const titles: Record<Table, string> = {
  ops: "Операция",
  plans: "Плановый платёж",
  templates: "Шаблон",
  accounts: "Счёт",
  limits: "План бюджета",
  goals: "Финансовая цель",
};
export default function Form({
  t,
  row,
  b,
  close,
  save,
}: {
  t: Table;
  row?: Row;
  b: Book;
  close: () => void;
  save: (r: Row) => Promise<void>;
}) {
  const defaults: Row = {
    id: uid(),
    kind: "Расход",
    type: "Банковская карта",
    icon: "Карта",
    color: "#58cf9b",
    date: date(),
    month,
    account: b.accounts.find((a) => a.archived !== "1")?.id || "",
    repeat:
      t === "limits" && b.limits.some((l) => l.id === row?.id)
        ? "Однократно"
        : "Ежемесячно",
    priority: "Средний",
    amount: "",
    saved: "0",
    monthly: "0",
    category: t === "limits" ? "Планируемый доход" : "",
  };
  const [v, set] = useState<Row>(() => {
    const r: Row = {
      ...defaults,
      ...row,
      mandatory: row && isMandatoryExpense(row) ? "1" : "0",
    };
    if (row)
      for (const k of ["amount", "saved", "monthly"])
        if (k in row) r[k] = String(+row[k] / 100);
    return r;
  });
  const [err, E] = useState("");
  const choices: Record<string, string[]> = {
    kind: ["Расход", "Доход", "Перевод"],
    type: [
      "Наличные",
      "Банковская карта",
      "Накопительный счёт",
      "Вклад",
      "Инвестиционный счёт",
      "Другой",
    ],
    icon: ["Карта", "Кошелёк", "Банк"],
    repeat: ["Ежемесячно", "Однократно"],
    priority: ["Средний", "Высокий", "Низкий"],
  };
  const cats = [
    ...new Set(
      [
        "Продукты",
        "Покупки",
        "Жильё",
        "Транспорт",
        "Кафе",
        "Здоровье",
        "Зарплата",
        "Подписки",
        ...b.ops.map((o) => o.category),
      ].filter(Boolean),
    ),
  ];
  return (
    <dialog
      open
      aria-label={titles[t]}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r: Row = { id: v.id };
            for (const k of fields[t])
              if (
                v[k] !== undefined &&
                (k !== "to" || v.kind === "Перевод") &&
                !(
                  k === "repeat" &&
                  t === "limits" &&
                  v.category === "Планируемый доход"
                ) &&
                (k !== "customType" || v.type === "Другой")
              )
                r[k] = v[k];
            if (t === "ops")
              r.mandatory = v.kind === "Расход" ? v.mandatory : "0";
            if (t === "ops" && r.kind === "Перевод" && row) {
              if (!r.account && row.formerSource)
                r.formerSource = row.formerSource;
              if (!r.to && row.formerDestination)
                r.formerDestination = row.formerDestination;
            }
            if (t === "plans" && r.repeat === "Ежемесячно" && row?.paidMonths)
              r.paidMonths = row.paidMonths
                .split(",")
                .filter((m) => m > r.date.slice(0, 7))
                .join(",");
            if (t === "limits" && r.category === "Планируемый доход")
              r.repeat = "Однократно";
            if (t === "accounts" && row?.archived) r.archived = row.archived;
            if (t === "plans" && row?.anchor && row.date === r.date)
              r.anchor = row.anchor;
            for (const k of ["amount", "saved", "monthly"])
              if (fields[t].includes(k)) r[k] = cents(r[k]);
            await save(r);
            close();
          } catch (x) {
            E(String((x as Error).message));
          }
        }}
      >
        <header>
          <h2>{titles[t]}</h2>
          <button type="button" onClick={close} aria-label="Закрыть">
            <X />
          </button>
        </header>
        <div className="fields">
          {fields[t]
            .filter(
              (k) =>
                (k !== "to" || v.kind === "Перевод") &&
                !(
                  k === "repeat" &&
                  t === "limits" &&
                  v.category === "Планируемый доход"
                ) &&
                (k !== "customType" || v.type === "Другой"),
            )
            .map((k) => (
              <label key={k}>
                {k === "amount" && t === "accounts"
                  ? "Начальный баланс, ₽"
                  : k === "amount" && t === "goals"
                    ? "Целевая сумма, ₽"
                    : labels[k]}
                {["account", "to"].includes(k) ? (
                  <select
                    required={
                      !(
                        t === "ops" &&
                        v.kind === "Перевод" &&
                        row?.[
                          k === "account" ? "formerSource" : "formerDestination"
                        ]
                      )
                    }
                    value={v[k] || ""}
                    onChange={(e) => set({ ...v, [k]: e.target.value })}
                  >
                    <option value="">
                      {t === "ops" &&
                      v.kind === "Перевод" &&
                      row?.[
                        k === "account" ? "formerSource" : "formerDestination"
                      ]
                        ? row[
                            k === "account"
                              ? "formerSource"
                              : "formerDestination"
                          ] + " (счёт удалён)"
                        : "Выберите счёт"}
                    </option>
                    {b.accounts
                      .filter((a) => a.archived !== "1" || a.id === row?.[k])
                      .map((a) => (
                        <option value={a.id} key={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                ) : choices[k] ? (
                  <select
                    value={v[k]}
                    onChange={(e) => set({ ...v, [k]: e.target.value })}
                  >
                    {choices[k].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    autoFocus={k === fields[t][0]}
                    required={
                      !["note", "sub"].includes(k) &&
                      !(k === "category" && v.kind === "Перевод")
                    }
                    type={["color", "month", "date"].includes(k) ? k : "text"}
                    list={k === "category" ? "categories" : undefined}
                    value={v[k] || ""}
                    onChange={(e) => set({ ...v, [k]: e.target.value })}
                  />
                )}
              </label>
            ))}
        </div>
        {t === "ops" && v.kind === "Расход" && (
          <label className="mandatory">
            <input
              type="checkbox"
              checked={v.mandatory === "1"}
              onChange={(e) =>
                set({ ...v, mandatory: e.target.checked ? "1" : "0" })
              }
            />
            Обязательный расход
          </label>
        )}
        <datalist id="categories">
          {(t === "limits"
            ? ["Планируемый доход", "Обязательные расходы", ...cats]
            : cats
          ).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </datalist>
        {err && <p role="alert">{err}</p>}
        <button className="primary">Сохранить</button>
      </form>
    </dialog>
  );
}
