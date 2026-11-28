import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  CreditCard,
  House,
  Landmark,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Settings2,
  ShieldCheck,
  ShoppingBasket,
  SlidersHorizontal,
  Sun,
  Target,
  Wallet,
  X,
  Receipt,
  Download,
  Database,
  Compass,
  TrendingUp,
} from "lucide-react";
import UpdateSettings from "./UpdateSettings";
import { isDesktop } from "./desktop";
import Form, { titles } from "./Form";
import Chart from "./Chart";
import {
  read,
  change,
  importBook,
  restoreBeforeImport,
  hasImportBackup,
} from "./data";
import {
  balance,
  blank,
  confirmPlan,
  occurrence,
  pendingExpenseTotal,
  deleteAccount,
  limitsForMonth,
  isMandatoryExpense,
  date,
  goalStats,
  month,
  money,
  sum,
  uid,
  validate,
  type Book,
  type Row,
  type Table,
} from "./model";
const nav = [
  ["Обзор", LayoutDashboard],
  ["Операции", ArrowLeftRight],
  ["Счета", Wallet],
  ["Бюджет", SlidersHorizontal],
  ["Календарь", CalendarDays],
  ["Цели", Target],
  ["Аналитика", ChartNoAxesCombined],
  ["Настройки", Settings2],
] as const;
const widgets = [
  "Динамика капитала",
  "Структура расходов",
  "Финансовые цели",
  "Последние операции",
  "Ближайшие платежи",
  "Помощник",
];
const colors = [
  "#61dba0",
  "#a8cea0",
  "#7c9ebc",
  "#e9bd85",
  "#ad98cd",
  "#859389",
];
const ruMonth = (s: string) =>
  new Date(s + "-15T12:00")
    .toLocaleDateString("ru", { month: "long", year: "numeric" })
    .replace(" г.", "");
function downloadInBrowser(name: string, body: string, type: string) {
  const u = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 500);
}
export default function App() {
  const [calendarDay, Day] = useState("");
  const [mode, Mode] = useState(localStorage.getItem("profile") || "demo"),
    [b, B] = useState<Book>(blank),
    [ready, Ready] = useState(false),
    [page, Page] = useState("Обзор"),
    [period, Period] = useState(month),
    [span, Span] = useState(6),
    [menu, MenuOpen] = useState(false),
    [theme, Theme] = useState(localStorage.getItem("theme") || "dark"),
    [hidden, Hidden] = useState<string[]>(
      JSON.parse(localStorage.getItem("hidden") || "[]"),
    ),
    [custom, Custom] = useState(false),
    [modal, Modal] = useState<{ t: Table; r?: Row } | null>(null),
    [error, ErrorMsg] = useState(""),
    [query, Q] = useState(""),
    [filter, F] = useState("Все"),
    [account, A] = useState(""),
    [tab, Tab] = useState<Table>("ops");
  async function download(name: string, contents: string, type: string) {
    try {
      if (isDesktop) {
        const native = window.go?.main?.Desktop;
        if (!native) throw new Error("Служба экспорта ещё не запущена");
        await native.SaveExport(name, contents);
      } else {
        downloadInBrowser(name, contents, type);
      }
    } catch (error) {
      ErrorMsg("Ошибка экспорта: " + String(error));
    }
  }
  const [canUndo, setCanUndo] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let live = true;
    Ready(false);
    const refresh = () =>
      Promise.all([read(mode), hasImportBackup(mode)])
        .then(([x, hasBackup]) => {
          if (live) {
            B(x);
            setCanUndo(hasBackup);
            Ready(true);
          }
        })
        .catch((e) => ErrorMsg(e.message));
    refresh();
    window.addEventListener("focus", refresh);
    localStorage.setItem("profile", mode);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
    };
  }, [mode]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);
  const go = (p: string) => {
    Page(p);
    MenuOpen(false);
    Custom(false);
    A("");
    Q("");
    F("Все");
    Tab("ops");
    window.scrollTo(0, 0);
  };
  async function edit(fn: (s: Book) => void) {
    B(await change(mode, fn));
  }
  const action = (fn: (s: Book) => void) =>
    edit(fn).catch((e) => ErrorMsg(e.message));
  const add = (t: Table, r?: Row) => {
    if (t !== "accounts" && t !== "limits" && !b.accounts.length) {
      ErrorMsg("Сначала создайте счёт для финансовых записей.");
      Modal({ t: "accounts" });
      return;
    }
    Modal({ t, r });
  };
  const ops = b.ops.filter((o) => o.date.startsWith(period)),
    inc = sum(ops.filter((o) => o.kind === "Доход")),
    out = sum(ops.filter((o) => o.kind === "Расход")),
    total = b.accounts.reduce((s, a) => s + balance(b, a.id), 0),
    liquid = b.accounts
      .filter((a) =>
        ["Накопительный счёт", "Наличные", "Банковская карта"].includes(a.type),
      )
      .reduce((s, a) => s + balance(b, a.id), 0),
    cats = Object.entries(
      ops
        .filter((o) => o.kind === "Расход")
        .reduce<Record<string, number>>(
          (s, o) => ({ ...s, [o.category]: (s[o.category] || 0) + +o.amount }),
          {},
        ),
    ).sort((a, b) => b[1] - a[1]);
  const limits = limitsForMonth(b.limits, period),
    planned = (cat: string) => sum(limits.filter((l) => l.category === cat)),
    upcoming = [...b.plans].sort((a, b) => a.date.localeCompare(b.date)),
    monthPlans = b.plans
      .flatMap((p) => occurrence(p, period) ?? [])
      .sort((a, b) => a.date.localeCompare(b.date)),
    free =
      liquid - sum(b.goals, "saved") - pendingExpenseTotal(b.plans, period);
  const prev = new Date(period + "-15T12:00");
  prev.setMonth(prev.getMonth() - 1);
  const prevOps = b.ops.filter((o) =>
    o.date.startsWith(date(prev).slice(0, 7)),
  );
  const warnings = [
    ...limits
      .filter(
        (l) =>
          !["Обязательные расходы", "Планируемый доход"].includes(l.category) &&
          (cats.find((c) => c[0] === l.category)?.[1] || 0) >= +l.amount * 0.85,
      )
      .map(
        (l) =>
          "Расходы по категории «" +
          l.category +
          "» достигли 85% лимита или выше.",
      ),
    ...b.goals
      .filter((g) => goalStats(g).delta < 0)
      .map(
        (g) =>
          "Для цели «" +
          g.name +
          "» увеличьте ежемесячный взнос на " +
          money(-goalStats(g).delta) +
          ", чтобы уложиться в срок.",
      ),
    ...cats
      .filter(([c, v]) => {
        const p = sum(
          prevOps.filter((o) => o.category === c && o.kind === "Расход"),
        );
        return p > 0 && v > p;
      })
      .map(
        ([c]) => "Расходы на «" + c + "» выросли относительно прошлого месяца.",
      ),
  ];
  const end =
    period === month
      ? new Date()
      : new Date(+period.slice(0, 4), +period.slice(5), 0);
  const points = Array.from({ length: span * 4 + 1 }, (_, i) => {
    const d = new Date(end);
    d.setDate(d.getDate() - Math.round((span * 4 - i) * 7.6));
    return {
      label: d.toLocaleDateString("ru", { day: "numeric", month: "short" }),
      Капитал: b.accounts.reduce((s, a) => s + balance(b, a.id, date(d)), 0),
    };
  });
  const heading = (s: string, p?: string) => (
    <header>
      <h2>{s}</h2>
      {p && (
        <button
          className="link"
          onClick={() => go(p)}
          aria-label={"Открыть " + p}
        >
          <ArrowUpRight size={18} />
        </button>
      )}
    </header>
  );
  const empty = <p className="muted">Пока нет записей.</p>;
  const ring = (
    <div className="donutWrap">
      <div
        className="donut"
        style={{
          background: cats.length
            ? "conic-gradient(" +
              cats
                .map(
                  (c, i) =>
                    colors[i % 6] +
                    " " +
                    (sumCat(i) / out) * 100 +
                    "% " +
                    (sumCat(i + 1) / out) * 100 +
                    "%",
                )
                .join(",") +
              ")"
            : "var(--line)",
        }}
      >
        <div>
          <small>Всего расходов</small>
          <strong>{money(out)}</strong>
        </div>
      </div>
    </div>
  );
  function sumCat(n: number) {
    return cats.slice(0, n).reduce((s, c) => s + c[1], 0);
  }
  function opList(rows: Row[], full = false) {
    return rows.length
      ? rows.map((r) => (
          <div className="row" key={r.id}>
            <span className={"symbol " + (r.kind === "Доход" ? "green" : "")}>
              {r.kind === "Доход" ? (
                <ArrowDownLeft />
              ) : r.kind === "Перевод" ? (
                <ArrowLeftRight />
              ) : r.category === "Жильё" ? (
                <House />
              ) : (
                <ShoppingBasket />
              )}
            </span>
            <div className="grow">
              <b>
                {r.category || r.kind}
                {r.sub ? " · " + r.sub : ""}
              </b>
              <small>
                {r.date} ·{" "}
                {b.accounts.find((a) => a.id === r.account)?.name ||
                  r.formerSource}
                {r.kind === "Перевод" &&
                  " → " +
                    (b.accounts.find((a) => a.id === r.to)?.name ||
                      r.formerDestination ||
                      "")}
                {r.note ? " · " + r.note : ""}
              </small>
            </div>
            <strong className={r.kind === "Доход" ? "positive" : ""}>
              {r.kind === "Доход" ? "+" : r.kind === "Расход" ? "−" : ""}
              {money(+r.amount)}
            </strong>
            {full && buttons("ops", r)}
          </div>
        ))
      : empty;
  }
  function buttons(t: Table, r: Row) {
    const series =
      (t === "plans" || t === "limits") && r.repeat === "Ежемесячно";
    return (
      <span className="buttons">
        <button onClick={() => add(t, r)}>
          {series ? "Изменить серию" : "Изменить"}
        </button>
        <button
          onClick={() => {
            if (
              confirm(
                series
                  ? "Удалить всю серию? Уже проведённые операции останутся в истории."
                  : "Удалить запись?",
              )
            )
              action((s) => {
                s[t] = s[t].filter((v) => v.id !== r.id);
              });
          }}
        >
          {series ? "Удалить серию" : "Удалить"}
        </button>
      </span>
    );
  }
  const goal = (g: Row, full = false) => {
    const z = goalStats(g);
    return (
      <div className="goal" key={g.id}>
        <header>
          <b>{g.name}</b>
          <strong className="positive">{z.pct}%</strong>
        </header>
        <div className="bar">
          <i style={{ width: z.pct + "%" }} />
        </div>
        <small>
          {money(+g.saved)} из {money(+g.amount)}
        </small>
        {full && (
          <>
            <p>
              {g.priority} приоритет · срок {g.date} · остаток {money(z.left)}
            </p>
            <p>
              Взнос {money(+g.monthly)} / мес. · требуется {money(z.need)} /
              мес. · отклонение {money(z.delta)} / мес.
            </p>
            <p>
              Расчётная дата:{" "}
              {Number.isFinite(z.eta)
                ? date(
                    new Date(
                      new Date().getFullYear(),
                      new Date().getMonth() + z.eta,
                      1,
                    ),
                  )
                : "нет регулярного взноса"}
            </p>
            {buttons("goals", g)}
          </>
        )}
      </div>
    );
  };
  const payment = (p: Row, full = false) => (
    <div className="row" key={p.id}>
      <span className="symbol">
        <CalendarDays />
      </span>
      <div className="grow">
        <b>{p.name || p.category}</b>
        <small>
          {p.date} · {p.repeat}
        </small>
      </div>
      <strong>{money(+p.amount)}</strong>
      {full && (
        <>
          <button onClick={() => action((s) => confirmPlan(s, p.id, p.date))}>
            Подтвердить
          </button>
          {buttons(
            "plans",
            b.plans.find((plan) => plan.id === p.id)!,
          )}
        </>
      )}
    </div>
  );
  const chart = (
    <>
      <header>
        <div>
          <h2>Динамика капитала</h2>
          <small>Остаток на всех счетах</small>
        </div>
        <div className="seg">
          {[1, 3, 6, 12].map((n) => (
            <button
              className={span === n ? "active" : ""}
              key={n}
              onClick={() => Span(n)}
            >
              {n}М
            </button>
          ))}
        </div>
      </header>
      <Chart points={points} />
    </>
  );
  const structure = (
    <>
      {heading(
        "Структура расходов",
        page === "Обзор" ? "Аналитика" : undefined,
      )}
      {ring}
      {cats.map(([c, v], i) => (
        <div className="legend" key={c}>
          <i style={{ background: colors[i % 6] }} />
          {c}
          <b>{Math.round((v / out) * 100)}%</b>
        </div>
      ))}
    </>
  );
  const dashboard = [
    chart,
    structure,
    <>
      {heading("Финансовые цели", "Цели")}
      {b.goals.slice(0, 3).map((g) => goal(g))}
      {!b.goals.length && empty}
    </>,
    <>
      {heading("Последние операции", "Операции")}
      {opList(
        [...ops].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
      )}
    </>,
    <>
      {heading("Ближайшие платежи", "Календарь")}
      {upcoming.slice(0, 3).map((p) => payment(p))}
      {!upcoming.length && empty}
    </>,
    <>
      {heading("Помощник")}
      {warnings.length ? (
        warnings.map((w) => <p key={w}>{w}</p>)
      ) : (
        <p>По текущим данным предупреждений нет.</p>
      )}
    </>,
  ];
  return (
    <div className="shell">
      {menu && (
        <button
          className="scrim"
          aria-label="Закрыть меню"
          onClick={() => MenuOpen(false)}
        />
      )}
      <aside className={menu ? "shown" : ""}>
        <div className="brand">
          <span className="logo">К</span>Капитал
          <span className="brandDot">.</span>
        </div>
        <small className="navlabel">РАБОЧЕЕ ПРОСТРАНСТВО</small>
        <nav>
          {nav.map(([p, I]) => (
            <button
              key={p}
              className={
                (p === page ? "selected " : "") +
                (p === "Настройки" ? "settings" : "")
              }
              onClick={() => go(p)}
            >
              <I size={18} />
              {p}
            </button>
          ))}
        </nav>
        <div className="profile">
          <span className="symbol">
            <ShieldCheck />
          </span>
          <div>
            <b>Личное пространство</b>
            <small>
              {mode === "demo" ? "Демо-режим" : "Локальный профиль"}
            </small>
          </div>
        </div>
      </aside>
      <main>
        <div className="top">
          <button
            className="mobile"
            onClick={() => MenuOpen(true)}
            aria-label="Меню"
          >
            <Menu />
          </button>
          <span>
            Рабочее пространство <em>/</em> <b>{page}</b>
          </span>
          {!isDesktop && (
            <a
              className="windows-download"
              href="https://github.com/bokiyIlya/kapital/releases/latest/download/Kapital.exe"
              download="Kapital.exe"
              title="Скачать Капитал для Windows 11 (x64)"
            >
              <Download size={16} />
              <span>Скачать для Windows</span>
            </a>
          )}
          <div className="status">
            <i />
            {mode === "demo" ? "Демо-режим" : "Личный режим"}
          </div>
          <button
            aria-label="Сменить тему"
            onClick={() => Theme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
        <div className="content">
          <div className="title">
            <div>
              <small className="eyebrow">
                <Activity size={15} /> ЛИЧНЫЕ ФИНАНСЫ
              </small>
              <h1>{page === "Обзор" ? "Финансовый обзор" : page}</h1>
            </div>
            <div className="actions">
              <label className="period">
                <CalendarDays size={15} />
                {ruMonth(period)}
                <ChevronDown size={14} />
                <input
                  aria-label="Отчётный месяц"
                  type="month"
                  value={period}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  onChange={(e) =>
                    e.target.value && (Period(e.target.value), Day(""))
                  }
                />
              </label>
              <button
                className="primary"
                disabled={!ready}
                onClick={() => add("ops")}
              >
                <Plus size={17} /> Операция
              </button>
            </div>
          </div>
          {error && (
            <div role="alert">
              {error}
              <button onClick={() => ErrorMsg("")} aria-label="Скрыть">
                <X size={14} />
              </button>
            </div>
          )}
          {page === "Обзор" && (
            <>
              <div className="metrics">
                {[
                  ["Общий баланс", total, Wallet],
                  ["Доходы", inc, ArrowDownLeft],
                  ["Расходы", out, ArrowUpRight],
                  ["Свободные средства", free, Compass],
                ].map(([title, v, I], idx) => {
                  const Icon = I as typeof Wallet;
                  return (
                    <section className={"metric m" + idx} key={String(title)}>
                      <header>
                        <span className="metricIcon">
                          <Icon size={19} />
                        </span>
                      </header>
                      <p>{String(title)}</p>
                      <strong>{money(Number(v))}</strong>
                      <small>
                        {
                          [
                            "На всех счетах",
                            "За выбранный месяц",
                            "За выбранный месяц",
                            "За вычетом резервов",
                          ][idx]
                        }
                      </small>
                    </section>
                  );
                })}
              </div>
              <div className="sectiontitle">
                <h3>Обзор показателей</h3>
                <button onClick={() => Custom(!custom)}>
                  <SlidersHorizontal size={14} /> Настроить
                </button>
              </div>
              {custom && (
                <div className="panel checks">
                  {widgets.map((w) => (
                    <label key={w}>
                      <input
                        type="checkbox"
                        checked={!hidden.includes(w)}
                        onChange={() => {
                          const h = hidden.includes(w)
                            ? hidden.filter((i) => i !== w)
                            : [...hidden, w];
                          Hidden(h);
                          localStorage.setItem("hidden", JSON.stringify(h));
                        }}
                      />
                      {w}
                    </label>
                  ))}
                </div>
              )}
              <div className="dashboard">
                {dashboard.map(
                  (node, i) =>
                    !hidden.includes(widgets[i]) && (
                      <section className="panel" key={i}>
                        {node}
                      </section>
                    ),
                )}
              </div>
              <p className="muted">
                Ликвидные средства {money(liquid)} · Чистый капитал{" "}
                {money(total)}
              </p>
            </>
          )}
          {page === "Операции" && (
            <section className="panel">
              <header>
                <div className="seg">
                  {(["ops", "templates"] as Table[]).map((t) => (
                    <button
                      key={t}
                      className={tab === t ? "active" : ""}
                      onClick={() => Tab(t)}
                    >
                      {t === "ops" ? "История" : "Шаблоны"}
                    </button>
                  ))}
                </div>
                <button onClick={() => add(tab)}>
                  <Plus size={16} />
                  Добавить
                </button>
              </header>
              {tab === "ops" ? (
                <>
                  <div className="filters">
                    <input
                      placeholder="Поиск операций"
                      value={query}
                      onChange={(e) => Q(e.target.value)}
                    />
                    <select
                      aria-label="Тип"
                      value={filter}
                      onChange={(e) => F(e.target.value)}
                    >
                      {["Все", "Доход", "Расход", "Перевод"].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Счёт"
                      value={account}
                      onChange={(e) => A(e.target.value)}
                    >
                      <option value="">Все счета</option>
                      {b.accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {opList(
                    [...ops]
                      .reverse()
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .filter(
                        (r) =>
                          (!account || [r.account, r.to].includes(account)) &&
                          (filter === "Все" || r.kind === filter) &&
                          [r.category, r.sub, r.note, r.date]
                            .join(" ")
                            .toLowerCase()
                            .includes(query.toLowerCase()),
                      ),
                    true,
                  )}
                </>
              ) : b.templates.length ? (
                b.templates.map((r) => (
                  <div className="row" key={r.id}>
                    <b className="grow">{r.name}</b>
                    <button
                      onClick={() =>
                        add("ops", { ...r, id: uid(), date: date() })
                      }
                    >
                      Применить
                    </button>
                    {buttons("templates", r)}
                  </div>
                ))
              ) : (
                empty
              )}
            </section>
          )}
          {page === "Счета" && (
            <section className="panel">
              {heading("Мои счета")}
              <button onClick={() => add("accounts")}>
                <Plus size={16} />
                Создать счёт
              </button>
              {b.accounts.map((a) => {
                const Icon =
                  a.icon === "Банк"
                    ? Landmark
                    : a.icon === "Кошелёк"
                      ? Wallet
                      : CreditCard;
                return (
                  <div className="row" key={a.id}>
                    <span className="symbol" style={{ color: a.color }}>
                      <Icon />
                    </span>
                    <div className="grow">
                      <b>{a.name}</b>
                      <small>
                        {a.customType || a.type}{" "}
                        {a.archived === "1" ? " · Архив" : ""}
                      </small>
                    </div>
                    <strong>{money(balance(b, a.id))}</strong>
                    <button
                      onClick={() => {
                        go("Операции");
                        A(a.id);
                      }}
                    >
                      История
                    </button>
                    <button onClick={() => add("accounts", a)}>Изменить</button>
                    <button
                      onClick={() =>
                        action((s) => {
                          s.accounts.find((x) => x.id === a.id)!.archived =
                            a.archived === "1" ? "0" : "1";
                        })
                      }
                    >
                      {a.archived === "1" ? "Восстановить" : "В архив"}
                    </button>
                    <button
                      className="danger"
                      onClick={() => {
                        if (
                          confirm(
                            "Удалить счёт «" +
                              a.name +
                              "»? Его доходы, расходы, цели, планы и шаблоны будут удалены. Переводы по другим счетам сохранятся.",
                          )
                        )
                          action((s) => deleteAccount(s, a.id));
                      }}
                    >
                      Удалить счёт
                    </button>
                  </div>
                );
              })}
            </section>
          )}
          {page === "Цели" && (
            <section className="panel">
              {heading("Мои цели")}
              <button onClick={() => add("goals")}>
                <Plus size={16} />
                Создать цель
              </button>
              {b.goals.map((g) => goal(g, true))}
            </section>
          )}
          {page === "Календарь" && (
            <section className="panel">
              {heading("Платежи и поступления")}
              <button
                onClick={() =>
                  add("plans", {
                    id: uid(),
                    date:
                      calendarDay ||
                      (period === month ? date() : period + "-01"),
                  })
                }
              >
                <Plus size={16} />
                Запланировать
              </button>
              <div className="calendar">
                {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((w) => (
                  <small key={w}>{w}</small>
                ))}
                {Array.from(
                  { length: (new Date(period + "-01T12:00").getDay() + 6) % 7 },
                  (_, i) => (
                    <span key={"pad" + i} />
                  ),
                )}
                {Array.from(
                  {
                    length: new Date(
                      +period.slice(0, 4),
                      +period.slice(5),
                      0,
                    ).getDate(),
                  },
                  (_, i) => {
                    const d = period + "-" + String(i + 1).padStart(2, "0");
                    return (
                      <button
                        key={d}
                        className={calendarDay === d ? "chosen" : ""}
                        onClick={() => Day(calendarDay === d ? "" : d)}
                      >
                        {i + 1}
                        {monthPlans.some((p) => p.date === d) && <i />}
                      </button>
                    );
                  },
                )}
              </div>
              {calendarDay && (
                <button onClick={() => Day("")}>Все дни месяца</button>
              )}
              {monthPlans
                .filter((p) =>
                  calendarDay
                    ? p.date === calendarDay
                    : p.date.startsWith(period),
                )
                .map((p) => payment(p, true))}
              {!monthPlans.some(
                (p) => !calendarDay || p.date === calendarDay,
              ) && empty}
              <small>
                При подтверждении операция попадёт в историю с датой платежа.
              </small>
            </section>
          )}
          {page === "Бюджет" && (
            <section className="panel">
              {heading("Месячный план")}
              <button
                onClick={() =>
                  add("limits", {
                    id: uid(),
                    amount: "0",
                    category: "Планируемый доход",
                    month: period,
                  })
                }
              >
                <Plus size={16} />
                Добавить статью
              </button>
              <p>
                Свободно по плану:{" "}
                {money(
                  planned("Планируемый доход") -
                    sum(
                      limits.filter((l) => l.category !== "Планируемый доход"),
                    ),
                )}
              </p>
              {limits.map((l) => {
                const actual =
                  l.category === "Планируемый доход"
                    ? inc
                    : l.category === "Обязательные расходы"
                      ? sum(ops.filter((o) => isMandatoryExpense(o)))
                      : cats.find((c) => c[0] === l.category)?.[1] || 0;
                return (
                  <div className="goal" key={l.id}>
                    <header>
                      <div>
                        <b>{l.category}</b>
                        {l.repeat === "Ежемесячно" && (
                          <small>Ежемесячно с {ruMonth(l.month)}</small>
                        )}
                      </div>
                      {buttons("limits", l)}
                    </header>
                    <p>
                      Факт {money(actual)} / план {money(+l.amount)} ·{" "}
                      {+l.amount
                        ? Math.round((actual / +l.amount) * 100) + "%"
                        : "без лимита"}{" "}
                      {actual > +l.amount && l.category !== "Планируемый доход"
                        ? " · Лимит превышен"
                        : ""}
                    </p>
                  </div>
                );
              })}
            </section>
          )}
          {page === "Аналитика" && (
            <div className="dashboard">
              <section className="panel">
                {heading("Доходы и расходы")}
                <Chart
                  keys={["Доходы", "Расходы"]}
                  points={Array.from({ length: 6 }, (_, i) => {
                    const d = new Date(period + "-15T12:00");
                    d.setMonth(d.getMonth() - 5 + i);
                    const o = b.ops.filter((r) =>
                      r.date.startsWith(date(d).slice(0, 7)),
                    );
                    return {
                      label: d.toLocaleDateString("ru", { month: "short" }),
                      Доходы: sum(o.filter((r) => r.kind === "Доход")),
                      Расходы: sum(o.filter((r) => r.kind === "Расход")),
                    };
                  })}
                />
                <p>
                  Средние расходы в день{" "}
                  {money(Math.round(out / end.getDate()))} · Норма сбережений{" "}
                  {inc ? Math.round(((inc - out) / inc) * 100) + "%" : "—"}
                </p>
                <p>
                  Подушка {out ? (liquid / out).toFixed(1) : "∞"} мес. · Расходы
                  прошлого месяца{" "}
                  {money(sum(prevOps.filter((r) => r.kind === "Расход")))}
                </p>
              </section>
              <section className="panel">{structure}</section>
              <section className="panel">
                {heading("Крупнейшие расходы")}
                {opList(
                  ops
                    .filter((r) => r.kind === "Расход")
                    .sort((a, b) => +b.amount - +a.amount)
                    .slice(0, 5),
                )}
              </section>
              <section className="panel">
                {heading("Регулярные платежи")}
                <p>
                  {money(
                    sum(
                      b.plans.filter(
                        (p) => p.repeat === "Ежемесячно" && p.kind === "Расход",
                      ),
                    ),
                  )}{" "}
                  в месяц
                </p>
                <button onClick={() => go("Бюджет")}>План и факт</button>{" "}
              </section>
            </div>
          )}
          {page === "Настройки" && (
            <section className="panel prefs">
              {isDesktop && <UpdateSettings />}
              {heading("Данные и оформление")}
              <p>
                {isDesktop
                  ? "Записи хранятся в вашем профиле Windows."
                  : "Записи хранятся в этом браузере."}{" "}
                Демо-профиль и личные данные разделены.
              </p>
              <button
                onClick={() => {
                  Mode(mode === "demo" ? "personal" : "demo");
                  Modal(null);
                }}
              >
                {mode === "demo"
                  ? "Перейти к личным данным"
                  : "Открыть демо-профиль"}
              </button>
              <button
                onClick={() => Theme(theme === "dark" ? "light" : "dark")}
              >
                Сменить тему оформления
              </button>
              <hr />
              <button
                onClick={() =>
                  download(
                    "kapital.json",
                    JSON.stringify(b, null, 2),
                    "application/json",
                  )
                }
              >
                <Download size={17} />
                Скачать копию JSON
              </button>
              <button onClick={() => upload.current?.click()}>
                <Database size={17} />
                Восстановить из JSON
              </button>
              {canUndo && ready && (
                <button
                  onClick={async () => {
                    if (
                      !confirm(
                        "Восстановить профиль на момент перед последним импортом? Изменения после импорта будут заменены.",
                      )
                    )
                      return;
                    try {
                      B(await restoreBeforeImport(mode));
                      setCanUndo(false);
                    } catch (e) {
                      ErrorMsg(String(e));
                    }
                  }}
                >
                  Отменить последний импорт
                </button>
              )}
              <input
                hidden
                type="file"
                accept=".json"
                ref={upload}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    const v = JSON.parse(await f.text());
                    validate(v);
                    if (
                      confirm(
                        "Заменить данные текущего профиля из резервной копии?",
                      )
                    ) {
                      B(await importBook(mode, v));
                      setCanUndo(true);
                    }
                  } catch (x) {
                    ErrorMsg("Ошибка импорта: " + (x as Error).message);
                  }
                }}
              />
              <button
                onClick={() => {
                  const esc = (s: string) =>
                    '"' +
                    (/^[=+@-]/.test(s) ? "'" : "") +
                    s.replaceAll('"', '""') +
                    '"';
                  download(
                    "operations.csv",
                    "\uFEFF" +
                      [
                        [
                          "Дата",
                          "Тип",
                          "Категория",
                          "Подкатегория",
                          "Сумма (₽)",
                          "Счёт",
                          "Получатель",
                          "Комментарий",
                        ],
                        ...b.ops.map((r) => [
                          r.date,
                          r.kind,
                          r.category,
                          r.sub,
                          String(+r.amount / 100).replace(".", ","),
                          b.accounts.find((a) => a.id === r.account)?.name ||
                            r.formerSource,
                          b.accounts.find((a) => a.id === r.to)?.name ||
                            r.formerDestination,
                          r.note,
                        ]),
                      ]
                        .map((row) => row.map((s) => esc(s || "")).join(";"))
                        .join("\r\n"),
                    "text/csv;charset=utf-8",
                  );
                }}
              >
                Экспорт операций в CSV
              </button>
            </section>
          )}
        </div>
      </main>
      {modal && (
        <div className="overlay">
          <Form
            key={modal.r?.id || modal.t}
            t={modal.t}
            row={modal.r}
            b={b}
            close={() => Modal(null)}
            save={(r) =>
              edit((s) => {
                const a = s[modal.t];
                const idx = a.findIndex((x) => x.id === r.id);
                if (
                  modal.t === "limits" &&
                  a.some(
                    (x) =>
                      x.id !== r.id &&
                      x.month === r.month &&
                      x.category === r.category,
                  )
                )
                  throw new Error("План по этой категории уже существует");
                if (idx < 0) a.push(r);
                else a[idx] = r;
              })
            }
          />
        </div>
      )}
    </div>
  );
}
