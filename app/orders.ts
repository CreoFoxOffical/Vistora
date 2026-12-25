"use server";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { cookies } from "next/headers";
import { products, type Bag } from "./catalog";

let database: DatabaseSync;
function db() {
  if (!database) {
    mkdirSync(".data", { recursive: true });
    database = new DatabaseSync(
      process.env.VISTORA_TEST === "1" ? ":memory:" : ".data/store.sqlite",
    );
    database.exec(`CREATE TABLE IF NOT EXISTS orders(
 id TEXT PRIMARY KEY, guest TEXT NOT NULL, address TEXT NOT NULL, summary TEXT NOT NULL)`);
  }
  return database;
}
export type Receipt = {
  id: string;
  items: string[];
  total: number;
  date: string;
};

export async function historyForGuest(): Promise<Receipt[]> {
  const guest = (await cookies()).get("vistoraGuest")?.value;
  if (!guest) return [];
  return db()
    .prepare("SELECT summary FROM orders WHERE guest=? ORDER BY rowid DESC")
    .all(guest)
    .map((row) => JSON.parse(String(row.summary)));
}

export async function placeOrder(id: string, bag: Bag, data: FormData) {
  if (!/^[a-f0-9-]{36}$/.test(id) || !bag || typeof bag !== "object")
    return "Invalid order";
  const address = ["Name", "Phone", "Street", "City", "State", "PIN"].map(
    (key) => String(data.get(key) ?? "").trim(),
  );
  if (
    address.some((v) => !v || v.length > 160) ||
    !/^\d{10}$/.test(address[1]) ||
    !/^\d{6}$/.test(address[5])
  )
    return "Check your address, phone and PIN.";
  const receipt: Receipt = {
    id,
    items: [],
    total: 0,
    date: new Date().toISOString(),
  };
  for (const [key, n] of Object.entries(bag)) {
    if (n === 0) continue;
    const p = products[Number(key)];
    if (
      !p ||
      String(Number(key)) !== key ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      n > 99
    )
      return "Select 1 to 99 units per product.";
    receipt.items.push(n + " × " + p.name);
    receipt.total += n * p.price;
  }
  if (!receipt.items.length) return "Your bag is empty.";
  const jar = await cookies();
  let guest = jar.get("vistoraGuest")?.value;
  if (!guest) {
    guest = crypto.randomUUID();
    jar.set("vistoraGuest", guest, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 2592000,
      path: "/",
    });
  }
  const result = db()
    .prepare("INSERT OR IGNORE INTO orders VALUES (?,?,?,?)")
    .run(id, guest, JSON.stringify(address), JSON.stringify(receipt));
  if (
    !result.changes &&
    !db().prepare("SELECT id FROM orders WHERE id=? AND guest=?").get(id, guest)
  )
    return "Refresh and try again.";
  return "";
}
