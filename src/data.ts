import Dexie from "dexie";
import { blank, date, month, uid, validate, type Book } from "./model.ts";
export function demo() {
  const b = blank();
  b.accounts = [
    {
      id: "card",
      name: "Основная карта",
      type: "Банковская карта",
      amount: "13640000",
      color: "#95c5fe",
      icon: "Карта",
    },
    {
      id: "save",
      name: "Накопительный счёт",
      type: "Накопительный счёт",
      amount: "24500000",
      color: "#78deb8",
      icon: "Кошелёк",
    },
  ];
  const now = new Date();
  for (let m = 5; m >= 0; m--)
    for (const [day, kind, category, amount] of [
      [1, "Доход", "Зарплата", 92000],
      [2, "Расход", "Жильё", 26500],
      [4, "Расход", "Продукты", 12480],
      [8, "Расход", "Транспорт", 3650],
      [11, "Расход", "Кафе", 4280],
      [16, "Расход", "Покупки", 6960],
      [19, "Расход", "Здоровье", 2850],
    ] as const) {
      const d = date(new Date(now.getFullYear(), now.getMonth() - m, day));
      if (d <= date())
        b.ops.push({
          id: uid(),
          date: d,
          kind,
          category,
          amount: String((amount + m * 170) * 100),
          account: "card",
        });
    }
  b.goals = [
    {
      id: uid(),
      name: "Финансовая подушка",
      amount: "40000000",
      saved: "18000000",
      monthly: "1500000",
      priority: "Высокий",
      account: "save",
      date: date(new Date(now.getFullYear() + 1, now.getMonth(), 1)),
    },
    {
      id: uid(),
      name: "Путешествие",
      amount: "15000000",
      saved: "6500000",
      monthly: "900000",
      priority: "Средний",
      account: "save",
      date: date(new Date(now.getFullYear() + 1, 5, 1)),
    },
  ];
  b.plans = [
    {
      id: uid(),
      kind: "Расход",
      account: "card",
      amount: "129900",
      category: "Подписки",
      name: "Онлайн-сервисы",
      date: date(
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3),
      ),
      repeat: "Ежемесячно",
    },
  ];
  b.limits = [{ id: uid(), month, category: "Продукты", amount: "1600000" }];
  return b;
}
const db = new Dexie("kapital-local");
db.version(1).stores({ books: "id" });
db.version(2)
  .stores({ books: "id" })
  .upgrade(async (tx) => {
    await tx
      .table("books")
      .toCollection()
      .modify((r) => {
        r.book = { ...blank(), ...r.book, version: 2 };
      });
  });
export async function read(id: string) {
  return db.transaction("rw", db.table("books"), async () => {
    const t = db.table("books"),
      r = await t.get(id);
    if (r) return r.book as Book;
    const book = id === "demo" ? demo() : blank();
    await t.put({ id, book });
    return book;
  });
}
export async function change(id: string, fn: (b: Book) => void) {
  return db.transaction("rw", db.table("books"), async () => {
    const t = db.table("books"),
      { book } = await t.get(id);
    fn(book);
    validate(book);
    await t.put({ id, book });
    return book as Book;
  });
}

export async function hasImportBackup(id: string) {
  return Boolean(await db.table("books").where("id").equals("before-import:" + id).count());
}
export async function importBook(id: string, book: Book) {
  validate(book);
  const books = db.table("books");
  return db.transaction("rw", books, async () => {
    const current = await books.get(id);
    if (!current) throw new Error("Профиль ещё не открыт");
    await books.put({ id: "before-import:" + id, book: current.book });
    await books.put({ id, book });
    return book;
  });
}
export async function restoreBeforeImport(id: string) {
  const books = db.table("books");
  return db.transaction("rw", books, async () => {
    const key = "before-import:" + id,
      saved = await books.get(key);
    if (!saved) throw new Error("Сохранённая копия отсутствует");
    validate(saved.book);
    await books.put({ id, book: saved.book });
    await books.delete(key);
    return saved.book as Book;
  });
}
