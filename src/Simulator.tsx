import { useState } from "react";
import Chart from "./Chart";
import { forecast, money } from "./model";
const modes = [
  "Купить сейчас",
  "Увеличить зарплату",
  "Сократить расходы",
  "Накопить на автомобиль",
  "Накопить на квартиру",
  "Купить сейчас или накопить",
  "Непредвиденный расход",
  "Финансовая подушка",
];
export default function Simulator({
  start,
  income,
  expense,
}: {
  start: number;
  income: number;
  expense: number;
}) {
  const [mode, M] = useState(0),
    [v, V] = useState([
      start / 100,
      income / 100,
      expense / 100,
      100000,
      50000,
      0,
      0,
      0,
      24,
      10000,
    ]),
    [pins, P] = useState<{ name: string; data: number[] }[]>([]),
    [real, R] = useState(false);
  const [s, i, e, c, r, x, y, f, n, delta] = v;
  const valid =
    v.every(Number.isFinite) &&
    v.slice(1).every((z) => z >= 0) &&
    Number.isInteger(n) &&
    n >= 1 &&
    n <= 600 &&
    y <= 100 &&
    f <= 100;
  const line = (m: number) =>
    forecast(
      Math.round(s * 100),
      Math.round(
        (i -
          e +
          (m === 1 || m === 2 ? (m === 2 ? Math.min(delta, e) : delta) : 0)) *
          100,
      ),
      [0, 5, 6].includes(m) ? Math.round(c * 100) : 0,
      Math.round(x * 100),
      y,
      f,
      n,
      Math.round(r * 100),
      Math.round(c * 100),
      false,
    );
  const data = valid ? line(mode) : [],
    key = real ? "real" : "nominal";
  const later =
    mode === 5 && valid
      ? forecast(
          Math.round(s * 100),
          Math.round((i - e) * 100),
          0,
          Math.round(x * 100),
          y,
          f,
          n,
          Math.round(r * 100),
          Math.round(c * 100),
          true,
        )
      : [];
  const points = data.map((a, j) =>
    Object.fromEntries([
      ["label", String(j)],
      ["Расчёт", a[key]],
      ...(later.length ? [["После накопления", later[j][key]]] : []),
      ...pins.map((p) => [p.name, p.data[j] ?? null]),
    ]),
  );
  return (
    <section className="panel">
      <h2>Параметры прогноза</h2>
      <label>
        Сценарий
        <select value={mode} onChange={(e) => M(+e.target.value)}>
          {modes.map((m, j) => (
            <option value={j} key={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <div className="fields">
        {[
          "Накопления, ₽",
          "Доход в месяц, ₽",
          "Расход в месяц, ₽",
          "Стоимость покупки, ₽",
          "Неприкосновенный резерв, ₽",
          "Разовое поступление, ₽",
          "Доходность за год, %",
          "Инфляция за год, %",
          "Горизонт, мес.",
          "Изменение в месяц, ₽",
        ].map((k, j) => (
          <label key={k}>
            {k}
            <input
              type="number"
              step="any"
              value={Number.isNaN(v[j]) ? "" : v[j]}
              onChange={(ev) =>
                V(v.map((z, l) => (l === j ? ev.target.valueAsNumber : z)))
              }
            />
          </label>
        ))}
      </div>
      <label>
        <select
          value={key}
          onChange={(ev) => {
            R(ev.target.value === "real");
            P([]);
          }}
        >
          <option value="nominal">Номинальные суммы</option>
          <option value="real">В сегодняшних ценах</option>
        </select>
      </label>
      {valid ? (
        <>
          <h2>
            {money(data.at(-1)![key])} через {n} мес.
          </h2>
          {mode === 7 ? (
            <p>
              Подушка покрывает {e ? Math.max(0, s / e).toFixed(1) : "∞"} мес.
              расходов.
            </p>
          ) : [3, 4, 5].includes(mode) ? (
            <p>
              Покупка с сохранением резерва доступна{" "}
              {(later.at(-1) || data.at(-1))!.hit < 0
                ? "за пределами горизонта"
                : "через " + (later.at(-1) || data.at(-1))!.hit + " мес."}
            </p>
          ) : null}
          {data.some((a) => a.nominal < r * 100) && (
            <p>Остаток опускается ниже заданного резерва.</p>
          )}
          <Chart
            points={points}
            keys={[
              "Расчёт",
              ...(later.length ? ["После накопления"] : []),
              ...pins.map((p) => p.name),
            ]}
          />
          <button
            disabled={pins.length >= 2}
            onClick={() =>
              P([
                ...pins,
                {
                  name: modes[mode] + " " + (pins.length + 1),
                  data: data.map((a) => a[key]),
                },
              ])
            }
          >
            Закрепить для сравнения
          </button>{" "}
          {pins.length > 0 && (
            <button onClick={() => P([])}>Очистить сравнение</button>
          )}
          <p>{pins.map((p) => p.name).join(" · ")}</p>
        </>
      ) : (
        <p>
          Проверьте параметры. Горизонт — от 1 до 600 месяцев, ставки — от 0 до
          100%.
        </p>
      )}
      <small>
        Модель предполагает постоянный месячный денежный поток, начисление
        доходности на положительный остаток и рост цены покупки с инфляцией.
        Налоги и комиссии не учтены. Результат является оценкой.
      </small>
    </section>
  );
}
