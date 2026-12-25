"use server";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { cookies } from "next/headers";
import { products, type Bag } from "./catalog";

import { hash, compare } from "bcryptjs";
let database: DatabaseSync;
function db() {
  if (!database) {
    mkdirSync(".data", { recursive: true });
    database = new DatabaseSync(
      process.env.VISTORA_TEST === "1" ? ":memory:" : ".data/store.sqlite",
    );
    database.exec(`CREATE TABLE IF NOT EXISTS orders(
 id TEXT PRIMARY KEY, guest TEXT NOT NULL, address TEXT NOT NULL, summary TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS customers(email TEXT PRIMARY KEY,password TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,email TEXT NOT NULL, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS attempts(email TEXT PRIMARY KEY,tries INTEGER,untilTime INTEGER)`);
  }
  return database;
}
export async function currentCustomer() {
  const token = (await cookies()).get("vistoraSession")?.value;
  if (!token) return "";
  return String(
    db()
      .prepare("SELECT email FROM sessions WHERE token=? AND expires>?")
      .get(token, Date.now())?.email ?? "",
  );
}

export async function authenticate(data: FormData) {
  const email = String(data.get("email")).trim().toLowerCase();
  const password = String(data.get("password"));
  if (
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    email.length > 254 ||
    password.length < 10 ||
    Buffer.byteLength(password) > 72
  )
    return "Enter a valid email and a password of 10�72 bytes.";
  const store = db();
  const now = Date.now();
  store.prepare("DELETE FROM attempts WHERE untilTime<=?").run(now);
  const attempt = store
    .prepare(
      "INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(email) DO UPDATE SET tries=tries+1 RETURNING tries",
    )
    .get(email, now + 600000);
  if (Number(attempt?.tries) > 10)
    return "Too many attempts. Try again in ten minutes.";
  if (data.get("mode") === "register") {
    const digest = await hash(password, 12);
    if (
      !store
        .prepare("INSERT OR IGNORE INTO customers VALUES (?,?)")
        .run(email, digest).changes
    )
      return "Email already registered. Sign in instead.";
  } else {
    const row = store
      .prepare("SELECT password FROM customers WHERE email=?")
      .get(email);
    if (!row || !(await compare(password, String(row.password))))
      return "Incorrect email or password.";
  }
  const jar = await cookies();
  const token = crypto.randomUUID();
  const guest = jar.get("vistoraGuest")?.value;
  store.exec("BEGIN IMMEDIATE");
  try {
    store
      .prepare("DELETE FROM sessions WHERE expires<=? OR token=?")
      .run(now, jar.get("vistoraSession")?.value ?? "");
    store
      .prepare("INSERT INTO sessions VALUES (?,?,?)")
      .run(token, email, now + 2592000000);
    if (guest && /^[a-f0-9-]{36}$/.test(guest))
      store
        .prepare("UPDATE orders SET guest=? WHERE guest=?")
        .run("customer:" + email, guest);
    store.prepare("DELETE FROM attempts WHERE email=?").run(email);
    store.exec("COMMIT");
  } catch (error) {
    store.exec("ROLLBACK");
    throw error;
  }
  jar.delete("vistoraGuest");
  jar.set("vistoraSession", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 2592000,
    secure:
      process.env.NODE_ENV === "production" && process.env.VISTORA_TEST !== "1",
  });
  return "";
}

export async function signOut() {
  const jar = await cookies();
  db()
    .prepare("DELETE FROM sessions WHERE token=?")
    .run(jar.get("vistoraSession")?.value ?? "");
  jar.delete("vistoraSession");
}

async function owner() {
  const email = await currentCustomer();
  if (email) return "customer:" + email;
  const guest = (await cookies()).get("vistoraGuest")?.value;
  return guest && /^[a-f0-9-]{36}$/.test(guest) ? guest : undefined;
}
export type Receipt = {
  id: string;
  items: string[];
  total: number;
  date: string;
};

export async function historyForGuest(): Promise<Receipt[]> {
  const guest = await owner();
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
  let guest = await owner();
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
