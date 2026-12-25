"use server";
import { deliveryOptions } from "./delivery";
import { after } from "next/server";
import { randomInt, randomBytes, createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createTransport } from "nodemailer";
import sharp from "sharp";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { cookies } from "next/headers";
import {
  products,
  type Bag,
  type Shopping,
  type Edit,
  editShopping,
} from "./catalog";

import { hash, compare } from "bcryptjs";
let database: DatabaseSync;
function db() {
  if (!database) {
    mkdirSync(".data", { recursive: true });
    database = new DatabaseSync(
      process.env.VISTORA_TEST === "1"
        ? ".data/test-" + (process.env.VISTORA_RUN ?? process.pid) + ".sqlite"
        : ".data/store.sqlite",
    );
    database.exec(`CREATE TABLE IF NOT EXISTS orders(
 id TEXT PRIMARY KEY, guest TEXT NOT NULL, address TEXT NOT NULL, summary TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS supportMessages(id INTEGER PRIMARY KEY,orderId TEXT NOT NULL,author TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,closed INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS supportByOrder ON supportMessages(orderId,id);
 CREATE TABLE IF NOT EXISTS submissions(id INTEGER PRIMARY KEY,seller TEXT,name TEXT,category TEXT,description TEXT,image BLOB,price INTEGER,stock INTEGER,status TEXT DEFAULT 'Pending',note TEXT DEFAULT '');
 CREATE TABLE IF NOT EXISTS listings(sku INTEGER PRIMARY KEY,seller TEXT NOT NULL,name TEXT NOT NULL,category TEXT NOT NULL,description TEXT NOT NULL,image BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS thresholds(seller TEXT,sku INTEGER,level INTEGER NOT NULL,PRIMARY KEY(seller,sku));
 CREATE TABLE IF NOT EXISTS offers(seller TEXT,sku INTEGER,price INTEGER,stock INTEGER,PRIMARY KEY(seller,sku));
 CREATE TABLE IF NOT EXISTS questions(id INTEGER PRIMARY KEY,sku INTEGER,buyer TEXT,body TEXT,answer TEXT,responder TEXT,UNIQUE(sku,buyer,body));
 CREATE INDEX IF NOT EXISTS questionsByProduct ON questions(sku,id);
 CREATE TABLE IF NOT EXISTS reviewReplies(orderId TEXT,sku INTEGER,seller TEXT,reply TEXT NOT NULL,PRIMARY KEY(orderId,sku));
 CREATE TABLE IF NOT EXISTS reviews(orderId TEXT,sku INTEGER,rating INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(orderId,sku));
 CREATE TABLE IF NOT EXISTS returns(orderId TEXT,sku INTEGER,reason TEXT NOT NULL,status TEXT NOT NULL,PRIMARY KEY(orderId,sku));
 CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY,orderId TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,seen INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS alertsByOrder ON notifications(orderId);
 CREATE TABLE IF NOT EXISTS shipmentEvents(orderId TEXT,seller TEXT,stage INTEGER,recorded TEXT NOT NULL,PRIMARY KEY(orderId,seller,stage));
 CREATE TABLE IF NOT EXISTS fulfillment(orderId TEXT,seller TEXT,stage INTEGER NOT NULL,tracking TEXT NOT NULL,PRIMARY KEY(orderId,seller));
 CREATE TABLE IF NOT EXISTS coupons(code TEXT PRIMARY KEY,seller TEXT,sku INTEGER,percent INTEGER,expires TEXT,enabled INTEGER DEFAULT 1);
 CREATE TABLE IF NOT EXISTS salePrices(orderId TEXT,sku INTEGER,price INTEGER NOT NULL,PRIMARY KEY(orderId,sku));
 CREATE TABLE IF NOT EXISTS sellerAlerts(id INTEGER PRIMARY KEY,seller TEXT NOT NULL,orderId TEXT NOT NULL,event TEXT NOT NULL,created TEXT NOT NULL,seen INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS sellerAlertQueue ON sellerAlerts(seller,id);
 CREATE TRIGGER IF NOT EXISTS saleAlert AFTER INSERT ON orders BEGIN
 INSERT INTO sellerAlerts(seller,orderId,event,created) SELECT DISTINCT seller,new.id,'New order',datetime('now') FROM allocations WHERE orderId=new.id;
 END;
 CREATE TRIGGER IF NOT EXISTS cancellationAlert AFTER UPDATE OF summary ON orders WHEN json_extract(new.summary,'$.cancelledAt') IS NOT NULL AND json_extract(old.summary,'$.cancelledAt') IS NULL BEGIN
 INSERT INTO sellerAlerts(seller,orderId,event,created) SELECT DISTINCT seller,new.id,'Order cancelled',datetime('now') FROM allocations WHERE orderId=new.id;
 END;
 CREATE TRIGGER IF NOT EXISTS returnAlert AFTER INSERT ON returns BEGIN
 INSERT INTO sellerAlerts(seller,orderId,event,created) SELECT seller,new.orderId,'Return requested',datetime('now') FROM allocations WHERE orderId=new.orderId AND sku=new.sku;
 END;
 CREATE TABLE IF NOT EXISTS allocations(orderId TEXT,seller TEXT,sku INTEGER,units INTEGER,PRIMARY KEY(orderId,sku));
 CREATE TABLE IF NOT EXISTS defaultAddress(email TEXT PRIMARY KEY,addressId TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS addresses(id TEXT PRIMARY KEY,email TEXT NOT NULL,details TEXT NOT NULL,UNIQUE(email,details));
 CREATE TABLE IF NOT EXISTS shopping(email TEXT PRIMARY KEY, contents TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS verified(email TEXT PRIMARY KEY,verifiedAt INTEGER);
 CREATE TABLE IF NOT EXISTS codes(email TEXT PRIMARY KEY,token TEXT,digest TEXT,expires INTEGER,tries INTEGER);
 CREATE TABLE IF NOT EXISTS reviewers(email TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS decisions(id INTEGER PRIMARY KEY,listing INTEGER,reviewer TEXT,product TEXT,status TEXT,note TEXT,created TEXT);
 CREATE TABLE IF NOT EXISTS savedSearches(id INTEGER PRIMARY KEY,email TEXT NOT NULL,criteria TEXT NOT NULL,UNIQUE(email,criteria));
 CREATE TABLE IF NOT EXISTS recentViews(email TEXT,sku INTEGER,PRIMARY KEY(email,sku));
 CREATE TABLE IF NOT EXISTS profiles(email TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS customers(email TEXT PRIMARY KEY,password TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,email TEXT NOT NULL, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS resets(email TEXT PRIMARY KEY,digest TEXT,expires INTEGER);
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
  let checkedPassword = "";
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
    checkedPassword = String(row.password);
  }
  const jar = await cookies();
  const token = crypto.randomUUID();
  const guest = jar.get("vistoraGuest")?.value;
  store.exec("BEGIN IMMEDIATE");
  try {
    if (
      checkedPassword &&
      !store
        .prepare("SELECT 1 FROM customers WHERE email=? AND password=?")
        .get(email, checkedPassword)
    )
      throw Error("Password changed");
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
  lines?: { sku: number; quantity: number; price: number }[];
  delivery?: ReturnType<typeof deliveryOptions>[number];
  coupon?: string;
  discount?: number;
  cancelledAt?: string;
  shipments?: {
    timestamps: Record<number, string>;
    name: string;
    reviewed?: boolean;
    request: ReturnInfo | null;
    sku: number;
    stage: number;
    tracking: string;
  }[];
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
    .map((row) => {
      const receipt: Receipt = JSON.parse(String(row.summary));
      receipt.shipments = db()
        .prepare(
          `SELECT sku,seller,rating,coalesce(stage,0) AS stage,coalesce(tracking,'') AS tracking FROM allocations LEFT JOIN fulfillment USING(orderId,seller) LEFT JOIN reviews USING(orderId,sku) WHERE orderId=?`,
        )
        .all(receipt.id)
        .map((r) => ({
          name: catalogItems()[Number(r.sku)].name,
          sku: Number(r.sku),
          stage: Number(r.stage),
          timestamps: Object.fromEntries(
            db()
              .prepare(
                "SELECT stage,recorded FROM shipmentEvents WHERE orderId=? AND seller=?",
              )
              .all(receipt.id, r.seller)
              .map((event) => [Number(event.stage), String(event.recorded)]),
          ),
          tracking: String(r.tracking),
          reviewed: !!r.rating,
          request: returnInfo(receipt.id, Number(r.sku)),
        }));
      return receipt;
    });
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
  const selected = new Map<number, Offer>();
  for (const [key, n] of Object.entries(bag)) {
    if (n === 0) continue;
    const p = catalogItems()[Number(key)];
    if (
      !p ||
      String(Number(key)) !== key ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      n > 99
    )
      return "Select 1 to 99 units per product.";
    receipt.items.push(n + " × " + p.name);
    const offer = bestOffer(Number(key));
    if (offer) selected.set(Number(key), offer);
    const price = offer?.price ?? p.price;
    if (data.get("price" + key) !== String(price))
      return "Price changed. Reload and review your bag.";
    if (offer && offer.stock < n) return "Insufficient stock for " + p.name;
    (receipt.lines ??= []).push({ sku: Number(key), quantity: n, price });
    receipt.total += n * price;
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
  return transaction(() => {
    if (db().prepare("SELECT id FROM orders WHERE id=?").get(id))
      return db()
        .prepare("SELECT id FROM orders WHERE id=? AND guest=?")
        .get(id, guest!)
        ? ""
        : "Refresh and try again.";
    const code = String(data.get("coupon") ?? "")
      .trim()
      .toUpperCase();
    const deal = code ? quoteCoupon(code, bag) : null;
    if (
      code &&
      (!deal ||
        String(deal.discount) !== data.get("discount") ||
        String(deal.sku) !== data.get("discountSku"))
    )
      return "Coupon unavailable or changed. Remove it or apply it again.";
    if (deal) {
      receipt.coupon = code;
      receipt.discount = deal.discount;
      receipt.total -= deal.discount;
      const discounted = receipt.lines?.find((line) => line.sku === deal.sku);
      if (discounted) discounted.price -= deal.perUnit;
    }
    const delivery = deliveryOptions(address[5], receipt.total).find(
      (option) => option.method === data.get("delivery"),
    );
    if (!delivery || String(delivery.fee) !== data.get("deliveryFee"))
      return "Review the delivery method and fee before placing this order.";
    receipt.delivery = delivery;
    receipt.total += delivery.fee;
    for (const [sku, offer] of selected) {
      const updated = db()
        .prepare(
          "UPDATE offers SET stock=stock-? WHERE seller=? AND sku=? AND price=? AND stock>=?",
        )
        .run(bag[sku], offer.seller, sku, offer.price, bag[sku]);
      if (!updated.changes) throw Error("Stock changed");
      db()
        .prepare("INSERT INTO allocations VALUES (?,?,?,?)")
        .run(id, offer.seller, sku, bag[sku]);
      db()
        .prepare("INSERT INTO salePrices VALUES (?,?,?)")
        .run(id, sku, offer.price - (deal?.sku === sku ? deal.perUnit : 0));
    }
    const result = db()
      .prepare("INSERT OR IGNORE INTO orders VALUES (?,?,?,?)")
      .run(id, guest!, JSON.stringify(address), JSON.stringify(receipt));
    if (
      !result.changes &&
      !db()
        .prepare("SELECT id FROM orders WHERE id=? AND guest=?")
        .get(id, guest!)
    )
      return "Refresh and try again.";
    if (result.changes && guest!.startsWith("customer:")) {
      const email = guest!.slice(9);
      if (data.get("remember") === "yes")
        db()
          .prepare("INSERT OR IGNORE INTO addresses VALUES (?,?,?)")
          .run(id, email, JSON.stringify(address));

      const state = readShopping(email);
      for (const [key, n] of Object.entries(bag)) {
        const id = Number(key);
        if (n) state.bag[id] = Math.max(0, (state.bag[id] || 0) - n);
      }
      writeShopping(email, state);
    }
    return "";
  });
}

function readShopping(email: string): Shopping {
  const row = db()
    .prepare("SELECT contents FROM shopping WHERE email=?")
    .get(email);
  return row ? JSON.parse(String(row.contents)) : { bag: {}, saved: [] };
}
function writeShopping(email: string, state: Shopping) {
  db()
    .prepare("INSERT OR REPLACE INTO shopping VALUES (?,?)")
    .run(email, JSON.stringify(state));
}
export async function shoppingSession() {
  const email = await currentCustomer();
  const state = email ? readShopping(email) : null;
  if (state) {
    const waiting = new Set(state.waiting);
    for (const sku of state.saved)
      if (bestOffer(sku)?.stock === 0) waiting.add(sku);
    if (waiting.size !== (state.waiting?.length ?? 0)) {
      state.waiting = [...waiting];
      writeShopping(email, state);
    }
  }
  return { email, state };
}
export async function updateShopping(
  email: string,
  operation: Edit | { merge: Shopping },
) {
  if (!email || (await currentCustomer()) !== email)
    throw Error("Session changed");
  let state = readShopping(email);
  if ("merge" in operation) {
    const incoming = operation.merge;
    catalogItems().forEach((_, id) => {
      if (incoming.saved.includes(id) && !state.saved.includes(id))
        state.saved.push(id);
      if (state.saved.includes(id)) {
        if (
          (bestOffer(id)?.stock === 0 || incoming.waiting?.includes(id)) &&
          !state.waiting?.includes(id)
        )
          (state.waiting ??= []).push(id);
        state.prices ??= {};
        state.prices[id] ??= bestOffer(id)?.price ?? catalogItems()[id].price;
      }
      const n = incoming.bag[id];
      if (Number.isSafeInteger(n) && n > 0)
        state.bag[id] = Math.min(99, (state.bag[id] || 0) + n);
    });
  } else {
    const catalog = catalogItems();
    state = editShopping(
      state,
      operation,
      catalog.length,
      bestOffer(operation.id)?.price ?? catalog[operation.id]?.price,
      bestOffer(operation.id)?.stock ?? 99,
    );
  }
  writeShopping(email, state);
  return state;
}
export type Address = { id: string; fields: string[]; preferred: boolean };
export async function addressBook(): Promise<Address[]> {
  const email = await currentCustomer();
  if (!email) return [];
  return db()
    .prepare(
      "SELECT id,details,coalesce(addressId=id,0) AS preferred FROM addresses a LEFT JOIN defaultAddress USING(email) WHERE email=? ORDER BY preferred DESC,a.rowid DESC",
    )
    .all(email)
    .map((row) => ({
      id: String(row.id),
      fields: JSON.parse(String(row.details)),
      preferred: Boolean(row.preferred),
    }));
}
export async function selectDefaultAddress(id: string) {
  const email = await currentCustomer();
  if (
    !email ||
    !db()
      .prepare(
        "INSERT OR REPLACE INTO defaultAddress SELECT email,id FROM addresses WHERE email=? AND id=?",
      )
      .run(email, id).changes
  )
    throw Error("Address unavailable");
}
export async function removeAddress(id: string) {
  const email = await currentCustomer();
  if (!email) throw Error("Session expired");
  transaction(() => {
    db()
      .prepare("DELETE FROM defaultAddress WHERE email=? AND addressId=?")
      .run(email, id);
    db().prepare("DELETE FROM addresses WHERE email=? AND id=?").run(email, id);
  });
}

export async function cancelOrder(id: string) {
  const guest = await owner();
  if (!guest) return false;
  return transaction(() => {
    const result = db()
      .prepare(
        `UPDATE orders SET summary=json_set(summary,'$.cancelledAt',?)
 WHERE id=? AND guest=? AND json_extract(summary,'$.cancelledAt') IS NULL AND NOT EXISTS (SELECT 1 FROM fulfillment WHERE orderId=orders.id AND stage>=2)`,
      )
      .run(new Date().toISOString(), id, guest);
    if (result.changes)
      db()
        .prepare(
          "UPDATE offers SET stock=stock+(SELECT units FROM allocations WHERE orderId=? AND allocations.seller=offers.seller AND allocations.sku=offers.sku) WHERE (seller,sku) IN (SELECT seller,sku FROM allocations WHERE orderId=?)",
        )
        .run(id, id);
    return result.changes === 1;
  });
}

function transaction<T>(work: () => T): T {
  const store = db();
  store.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    store.exec("COMMIT");
    return result;
  } catch (error) {
    store.exec("ROLLBACK");
    throw error;
  }
}
type Offer = { seller: string; price: number; stock: number };
function bestOffer(sku: number) {
  return db()
    .prepare(
      "SELECT * FROM offers WHERE sku=? ORDER BY stock>0 DESC,price,seller LIMIT 1",
    )
    .get(sku) as Offer | undefined;
}
async function sellerEmail() {
  const email = await verifiedCustomer();
  return email &&
    process.env.VISTORA_SELLERS?.split(",")
      .map((s) => s.trim().toLowerCase())
      .includes(email)
    ? email
    : "";
}
export async function storefront() {
  const seller = await sellerEmail();
  return {
    seller,
    items: catalogItems().map((p, sku) => {
      const offer = bestOffer(sku);
      const stats = db()
        .prepare(
          "SELECT count(*) AS count,avg(rating) AS average FROM reviews WHERE sku=?",
        )
        .get(sku)!;

      return {
        ...p,
        rating: Number(Number(stats.average).toFixed(1)),
        reviews: Number(stats.count),
        price: offer?.price ?? p.price,
        stock: offer?.stock ?? 99,
      };
    }),
  };
}
export async function inventory() {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  return db()
    .prepare(
      "SELECT sku,price,stock,coalesce(level,5) AS threshold FROM offers LEFT JOIN thresholds USING(seller,sku) WHERE seller=?",
    )
    .all(seller)
    .map((r) => ({
      sku: Number(r.sku),
      price: Number(r.price),
      stock: Number(r.stock),
      threshold: Number(r.threshold),
    }));
}
export async function publishOffer(form: FormData) {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  const [sku, price, stock] = ["sku", "price", "stock"].map((k) =>
    Number(form.get(k) ?? NaN),
  );
  if (
    ![sku, price, stock].every(Number.isSafeInteger) ||
    !catalogItems()[sku] ||
    price < 1 ||
    price > 10000000 ||
    stock < 0 ||
    stock > 100000
  )
    return "Check price and stock.";
  const previous = String(form.get("previous"));
  const saved =
    previous === "new"
      ? db()
          .prepare("INSERT OR IGNORE INTO offers VALUES (?,?,?,?)")
          .run(seller, sku, price, stock)
      : db()
          .prepare(
            "UPDATE offers SET price=?,stock=? WHERE seller=? AND sku=? AND stock=? AND price=?",
          )
          .run(
            price,
            stock,
            seller,
            sku,
            Number(previous),
            Number(form.get("previousPrice")),
          );
  if (!saved.changes)
    return "Inventory changed. Recheck stock and price before saving.";
  return "";
}

export async function sellerOrders() {
  return fulfillmentOrders(await sellerEmail());
}
export async function packingSlip(id: string) {
  const seller = await sellerEmail();
  if (!seller || typeof id !== "string" || id.length !== 36) return null;
  const order = fulfillmentOrders(seller, id)[0];
  if (!order || order.stage < 0 || order.stage >= 3) return null;
  return {
    id: order.id,
    date: order.date,
    address: order.address,
    items: order.items,
    tracking: order.tracking,
  };
}
function fulfillmentOrders(seller: string, id = "") {
  if (!seller) throw Error("Seller access required");
  const rows = db()
    .prepare(
      `SELECT a.orderId,a.sku,a.units,o.summary,o.address,coalesce(f.stage,0) AS stage,coalesce(f.tracking,'') AS tracking
 FROM allocations a JOIN orders o ON a.orderId=o.id LEFT JOIN fulfillment f USING(orderId,seller)
 WHERE a.seller=? AND (?='' OR a.orderId=?) ORDER BY o.rowid DESC,a.sku`,
    )
    .all(seller, id, id);
  const groups = new Map<
    string,
    {
      id: string;
      date: string;
      stage: number;
      tracking: string;
      items: string[];
      lines: { sku: number; request: ReturnInfo | null }[];
      address: string[];
    }
  >();
  for (const row of rows) {
    const id = String(row.orderId);
    const receipt: Receipt = JSON.parse(String(row.summary));
    const stage = receipt.cancelledAt ? -1 : Number(row.stage);
    const shipment = groups.get(id) ?? {
      id,
      date: receipt.date,
      stage,
      tracking: String(row.tracking),
      items: [],
      lines: [],
      address: stage < 0 || stage === 3 ? [] : JSON.parse(String(row.address)),
    };
    shipment.lines.push({
      sku: Number(row.sku),
      request: returnInfo(id, Number(row.sku)),
    });
    shipment.items.push(
      row.units + " × " + catalogItems()[Number(row.sku)].name,
    );
    groups.set(id, shipment);
  }
  return [...groups.values()];
}

export async function advanceShipment(
  id: string,
  stage: number,
  tracking: string,
) {
  const seller = await sellerEmail();
  if (!seller || ![0, 1, 2].includes(stage) || typeof tracking !== "string")
    return false;
  const reference = tracking.trim();
  if (stage === 1 && (!reference || reference.length > 80)) return false;
  return transaction(() => {
    const order = db()
      .prepare(
        `SELECT coalesce(stage,0) AS stage FROM orders o JOIN allocations a ON o.id=a.orderId LEFT JOIN fulfillment USING(orderId,seller)
 WHERE o.id=? AND a.seller=? AND json_extract(o.summary,'$.cancelledAt') IS NULL`,
      )
      .get(id, seller);
    if (!order || Number(order.stage) !== stage) return false;
    db()
      .prepare(
        `INSERT INTO fulfillment VALUES (?,?,?,?) ON CONFLICT(orderId,seller) DO UPDATE SET stage=excluded.stage,tracking=CASE WHEN excluded.stage=2 THEN excluded.tracking ELSE fulfillment.tracking END`,
      )
      .run(id, seller, stage + 1, stage === 1 ? reference : "");
    db()
      .prepare("INSERT INTO shipmentEvents VALUES (?,?,?,?)")
      .run(id, seller, stage + 1, new Date().toISOString());
    const items = db()
      .prepare("SELECT sku FROM allocations WHERE orderId=? AND seller=?")
      .all(id, seller);
    const catalog = catalogItems();
    notifyBuyer(
      id,
      ["Packed", "Shipped", "Delivered"][stage] +
        ": " +
        items.map((row) => catalog[Number(row.sku)].name).join(", ") +
        (stage === 1 ? " (tracking " + reference + ")" : ""),
    );
    return true;
  });
}

export type ReturnInfo = { status: string; reason: string };
function returnInfo(id: string, sku: number): ReturnInfo | null {
  const row = db()
    .prepare("SELECT status,reason FROM returns WHERE orderId=? AND sku=?")
    .get(id, sku);
  return row
    ? { status: String(row.status), reason: String(row.reason) }
    : null;
}

export async function requestReturn(id: string, sku: number, reason: string) {
  const guest = await owner();
  if (
    !guest ||
    typeof reason !== "string" ||
    !reason.trim() ||
    reason.length > 300
  )
    return false;
  return (
    db()
      .prepare(
        `INSERT OR IGNORE INTO returns
 SELECT a.orderId,a.sku,?,'Requested' FROM allocations a
 JOIN orders o ON o.id=a.orderId JOIN fulfillment f USING(orderId,seller)
 WHERE o.guest=? AND a.orderId=? AND a.sku=? AND f.stage=3 AND json_extract(o.summary,'$.cancelledAt') IS NULL`,
      )
      .run(reason.trim(), guest, id, sku).changes === 1
  );
}

export async function reviewReturn(id: string, sku: number, status: string) {
  const seller = await sellerEmail();
  if (!seller || !["Approved", "Declined", "Received"].includes(status))
    return false;
  return transaction(() => {
    const result = db()
      .prepare(
        `UPDATE returns SET status=? WHERE orderId=? AND sku=? AND status=? AND EXISTS(SELECT 1 FROM allocations WHERE orderId=? AND sku=? AND seller=?)`,
      )
      .run(
        status,
        id,
        sku,
        status === "Received" ? "Approved" : "Requested",
        id,
        sku,
        seller,
      );
    if (!result.changes) return false;
    notifyBuyer(
      id,
      "Return " + status.toLowerCase() + ": " + catalogItems()[sku].name,
    );
    if (status === "Received")
      db()
        .prepare(
          "UPDATE offers SET stock=stock+(SELECT units FROM allocations WHERE orderId=? AND sku=? AND seller=?) WHERE seller=? AND sku=?",
        )
        .run(id, sku, seller, seller, sku);
    return true;
  });
}

export async function postReview(
  id: string,
  sku: number,
  rating: number,
  body: string,
) {
  const guest = await owner();
  if (
    !guest ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 600
  )
    return false;
  return (
    db()
      .prepare(
        `INSERT OR IGNORE INTO reviews
 SELECT a.orderId,a.sku,?,? FROM allocations a JOIN orders o ON o.id=a.orderId
 JOIN fulfillment f USING(orderId,seller) WHERE a.orderId=? AND a.sku=? AND o.guest=? AND f.stage=3 AND json_extract(o.summary,'$.cancelledAt') IS NULL`,
      )
      .run(rating, body.trim(), id, sku, guest).changes === 1
  );
}

export async function productReviews(
  sku: number,
  rating = 0,
  sort = "Newest",
  page = 0,
) {
  if (
    !Number.isSafeInteger(sku) ||
    sku < 0 ||
    !Number.isInteger(rating) ||
    rating < 0 ||
    rating > 5 ||
    !Number.isSafeInteger(page) ||
    page < 0
  )
    throw Error("Invalid review filters");
  const counts = [0, 0, 0, 0, 0, 0];
  for (const row of db()
    .prepare(
      "SELECT rating,count(*) AS n FROM reviews WHERE sku=? GROUP BY rating",
    )
    .all(sku)) {
    counts[Number(row.rating)] = Number(row.n);
    counts[0] += Number(row.n);
  }
  const order =
    sort === "Highest first"
      ? "r.rating DESC,r.rowid DESC"
      : sort === "Lowest first"
        ? "r.rating ASC,r.rowid DESC"
        : "r.rowid DESC";
  const total = counts[rating];
  const offset = Math.min(page * 10, total);
  const rows = db()
    .prepare(
      `SELECT rating,body,reply FROM reviews r LEFT JOIN reviewReplies USING(orderId,sku) WHERE sku=? AND (?=0 OR rating=?) ORDER BY ${order} LIMIT 10 OFFSET ?`,
    )
    .all(sku, rating, rating, offset);
  return {
    counts,
    total,
    rows: rows.map((row) => ({
      rating: Number(row.rating),
      body: String(row.body),
      reply: String(row.reply ?? ""),
    })),
  };
}

function catalogItems() {
  const listings = db()
    .prepare("SELECT name,description,category FROM listings ORDER BY sku")
    .all();
  return [
    ...products,
    ...listings.map((row) => ({
      name: String(row.name),
      description: String(row.description),
      category: String(row.category),
      price: 0,
      rating: 0,
      reviews: 0,
    })),
  ];
}

export async function listingPhoto(id: number) {
  const row = db().prepare("SELECT image FROM listings WHERE sku=?").get(id);
  return row ? new Uint8Array(row.image as Uint8Array) : null;
}

export async function createListing(form: FormData) {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  const name = String(form.get("name") ?? "").trim();
  const category = String(form.get("category") ?? "");
  const description = String(form.get("description") ?? "").trim();
  const price = Number(form.get("price"));
  const stock = Number(form.get("stock"));
  if (
    !name ||
    name.length > 90 ||
    !description ||
    description.length > 1200 ||
    !products.some((p) => p.category === category)
  )
    return "Check the name, category and description.";
  if (
    !Number.isSafeInteger(price) ||
    price < 1 ||
    price > 10000000 ||
    !Number.isSafeInteger(stock) ||
    stock < 1 ||
    stock > 100000
  )
    return "Enter a valid price and stock.";
  const file = form.get("photo");
  if (!(file instanceof File) || file.size > 800000)
    return "Choose a photo under 800 KB.";
  let photo: Buffer;
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 16000000,
    });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format))
      return "Use JPEG, PNG or WebP.";
    photo = await image
      .rotate()
      .resize(900, 900, { fit: "contain", background: "#f5f5f5" })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return "Unable to read this image.";
  }

  const revision = Number(form.get("revision"));
  if (revision) {
    const result = db()
      .prepare(
        "UPDATE submissions SET id=(SELECT max(id)+1 FROM submissions),name=?,category=?,description=?,image=?,price=?,stock=?,status='Pending',note='' WHERE id=? AND seller=? AND status='Needs changes'",
      )
      .run(name, category, description, photo, price, stock, revision, seller);
    return result.changes ? "" : "Refresh your submissions before editing.";
  }
  db()
    .prepare(
      "INSERT INTO submissions(seller,name,category,description,image,price,stock) VALUES (?,?,?,?,?,?,?)",
    )
    .run(seller, name, category, description, photo, price, stock);
  return "";
}

export async function mySubmissions() {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  return db()
    .prepare(
      "SELECT id,name,category,description,price,stock,status,note FROM submissions WHERE seller=? AND status!='Published' ORDER BY id DESC",
    )
    .all(seller)
    .map((row) => ({
      id: Number(row.id),
      name: String(row.name),
      category: String(row.category),
      description: String(row.description),
      price: Number(row.price),
      stock: Number(row.stock),
      status: String(row.status),
      note: String(row.note),
    }));
}

async function requireAdmin() {
  const email = await verifiedCustomer();
  if (
    !email ||
    !db().prepare("SELECT 1 FROM reviewers WHERE email=?").get(email)
  )
    throw Error("Review access denied");
  return email;
}
export async function pendingListings() {
  const email = await requireAdmin();
  return db()
    .prepare(
      "SELECT * FROM submissions WHERE status='Pending' AND seller<>? ORDER BY id LIMIT 12",
    )
    .all(email)
    .map((row) => ({
      id: Number(row.id),
      seller: String(row.seller),
      name: String(row.name),
      description: String(row.description),
      category: String(row.category),
      price: Number(row.price),
      stock: Number(row.stock),
      image:
        "data:image/webp;base64," +
        Buffer.from(row.image as Uint8Array).toString("base64"),
    }));
}

export async function moderateListing(
  id: number,
  note: string,
  approve: boolean,
) {
  const reviewer = await requireAdmin();
  if (
    typeof approve !== "boolean" ||
    typeof note !== "string" ||
    note.length > 400 ||
    (!approve && !note.trim())
  )
    return false;
  return transaction(() => {
    const row = db()
      .prepare("SELECT * FROM submissions WHERE id=? AND status='Pending'")
      .get(id);
    if (!row || row.seller === reviewer) return false;
    db()
      .prepare(
        "INSERT INTO decisions(listing,reviewer,product,status,note,created) VALUES (?,?,?,?,?,?)",
      )
      .run(
        id,
        reviewer,
        row.name,
        approve ? "Published" : "Needs changes",
        approve ? "" : note.trim(),
        new Date().toISOString(),
      );
    if (approve) {
      const sku = catalogItems().length;
      db()
        .prepare("INSERT INTO listings VALUES (?,?,?,?,?,?)")
        .run(
          sku,
          row.seller,
          row.name,
          row.category,
          row.description,
          row.image,
        );
      db()
        .prepare("INSERT INTO offers VALUES (?,?,?,?)")
        .run(row.seller, sku, row.price, row.stock);
    }
    db()
      .prepare("UPDATE submissions SET status=?,note=?,image=NULL WHERE id=?")
      .run(
        approve ? "Published" : "Needs changes",
        approve ? "" : note.trim(),
        id,
      );
    return true;
  });
}

export async function reviewLog() {
  await requireAdmin();
  return db()
    .prepare("SELECT * FROM decisions ORDER BY id DESC LIMIT 30")
    .all()
    .map((row) => ({
      id: Number(row.id),
      product: String(row.product),
      reviewer: String(row.reviewer),
      created: String(row.created),
      status: String(row.status),
      note: String(row.note),
    }));
}

export async function verifiedCustomer() {
  const email = await currentCustomer();
  return email &&
    db().prepare("SELECT 1 FROM verified WHERE email=?").get(email)
    ? email
    : "";
}
export async function sendCode() {
  const email = await currentCustomer();
  const token = (await cookies()).get("vistoraSession")?.value;
  if (!email || !token) return "Sign in again.";
  if (!mailReady()) return "Email delivery has not been configured.";
  const code = String(randomInt(100000, 1000000));
  const digest = await hash(code, 10);
  const now = Date.now();
  const saved = db()
    .prepare(
      "INSERT INTO codes VALUES (?,?,?,?,0) ON CONFLICT(email) DO UPDATE SET token=excluded.token,digest=excluded.digest,expires=excluded.expires,tries=0 WHERE codes.expires<=?",
    )
    .run(email, token, digest, now + 600000, now + 540000);
  if (!saved.changes) return "Wait a minute before requesting another code.";
  try {
    await deliver(
      email,
      "Verify your Vistora email",
      "Your Vistora verification code is " +
        code +
        ". It expires in 10 minutes. Enter it only in the browser where you requested it.",
    );
    return "";
  } catch {
    db()
      .prepare("DELETE FROM codes WHERE email=? AND digest=?")
      .run(email, digest);
    return "Unable to send email. Please retry.";
  }
}

function mailReady() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  return (
    process.env.VISTORA_TEST === "1" ||
    Boolean(SMTP_HOST && SMTP_USER && SMTP_PASSWORD && SMTP_FROM)
  );
}
async function deliver(email: string, subject: string, text: string) {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  const test = process.env.VISTORA_TEST === "1";
  const mail = {
    from: SMTP_FROM || "store@example.com",
    to: { name: "", address: email },
    subject,
    text,
  };
  if (test) {
    const result = await createTransport({ jsonTransport: true }).sendMail(
      mail,
    );
    writeFileSync(
      ".data/mail-" + process.env.VISTORA_RUN + ".json",
      result.message,
    );
  } else {
    await createTransport({
      host: SMTP_HOST,
      port: 465,
      secure: true,
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
      connectionTimeout: 10000,
    }).sendMail(mail);
  }
}
export async function confirmCode(code: string) {
  const email = await currentCustomer();
  const token = (await cookies()).get("vistoraSession")?.value;
  if (!email || !token || typeof code !== "string" || !/^\d{6}$/.test(code))
    return false;
  const row = db()
    .prepare(
      "UPDATE codes SET tries=tries+1 WHERE email=? AND token=? AND expires>? AND tries<5 RETURNING digest",
    )
    .get(email, token, Date.now());
  if (!row || !(await compare(code, String(row.digest)))) return false;
  return transaction(() => {
    const result = db()
      .prepare(
        "DELETE FROM codes WHERE email=? AND token=? AND digest=? AND expires>? AND EXISTS(SELECT 1 FROM sessions WHERE token=? AND expires>?)",
      )
      .run(email, token, row.digest, Date.now(), token, Date.now());
    if (!result.changes) return false;
    db()
      .prepare("INSERT OR IGNORE INTO verified VALUES (?,?)")
      .run(email, Date.now());
    db()
      .prepare("DELETE FROM sessions WHERE email=? AND token<>?")
      .run(email, token);
    return true;
  });
}

function resetDigest(code: string) {
  return createHash("sha256").update(code).digest("hex");
}
export async function requestReset(input: string) {
  if (!mailReady()) return "Email delivery has not been configured.";
  const email = String(input).trim().toLowerCase();
  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email))
    return "Check your email address.";
  after(async () => {
    const now = Date.now();
    const code = randomBytes(16).toString("hex");
    const digest = resetDigest(code);
    const saved = db()
      .prepare(
        `INSERT INTO resets SELECT email,?,? FROM verified WHERE email=?
 ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,expires=excluded.expires WHERE resets.expires<=?`,
      )
      .run(digest, now + 900000, email, now + 840000);
    if (!saved.changes) return;
    try {
      await deliver(
        email,
        "Reset your Vistora password",
        "Password reset code: " +
          code +
          ". It expires in 15 minutes. If you did not request a reset, ignore this email.",
      );
    } catch {
      db()
        .prepare("DELETE FROM resets WHERE email=? AND digest=?")
        .run(email, digest);
    }
  });
  return "";
}
export async function resetPassword(data: FormData) {
  const email = String(data.get("email")).trim().toLowerCase();
  const password = String(data.get("password"));
  const code = String(data.get("code")).trim();
  if (password.length < 10 || Buffer.byteLength(password) > 72)
    return "Use at least 10 characters and at most 72 bytes.";
  const invalid = "Invalid or expired reset code.";
  if (!/^[a-f0-9]{32}$/.test(code) || email.length > 254) return invalid;
  const digest = resetDigest(code);
  if (
    !db()
      .prepare("SELECT 1 FROM resets WHERE email=? AND digest=? AND expires>?")
      .get(email, digest, Date.now())
  )
    return invalid;
  const passwordHash = await hash(password, 12);
  return transaction(() => {
    if (
      !db()
        .prepare("DELETE FROM resets WHERE email=? AND digest=? AND expires>?")
        .run(email, digest, Date.now()).changes
    )
      return invalid;
    db()
      .prepare("UPDATE customers SET password=? WHERE email=?")
      .run(passwordHash, email);
    for (const table of ["sessions", "attempts", "codes"])
      db()
        .prepare("DELETE FROM " + table + " WHERE email=?")
        .run(email);
    return "";
  });
}

async function salesRows(days: number) {
  const seller = await sellerEmail();
  if (!seller || ![0, 7, 30, 90].includes(days))
    throw Error("Report unavailable");
  const start = days
    ? new Date(Date.now() - days * 86400000).toISOString()
    : "";
  const store = db();
  const rows = store
    .prepare(
      `SELECT a.sku, a.units, sp.price, a.orderId,json_extract(o.summary,'$.date') AS placed,
 json_extract(o.summary,'$.cancelledAt') IS NOT NULL AS cancelled,
 coalesce(r.status='Received',0) AS returned
 FROM allocations a JOIN orders o ON a.orderId=o.id
 LEFT JOIN salePrices sp USING(orderId,sku)
 LEFT JOIN returns r USING(orderId,sku)
 WHERE a.seller=? AND json_extract(o.summary,'$.date')>=? ORDER BY placed DESC,a.sku`,
    )
    .all(seller, start);
  return rows;
}
export async function salesReport(days: number) {
  const rows = await salesRows(days);
  const names = catalogItems();
  const orders = new Set<string>();
  const cancelled = new Set<string>();
  const lines = new Map<
    number,
    { name: string; units: number; returned: number; net: number }
  >();
  let gross = 0,
    returns = 0,
    missing = 0;
  for (const row of rows) {
    const id = String(row.orderId);
    if (row.cancelled) {
      cancelled.add(id);
      continue;
    }
    if (row.price === null) {
      missing++;
      continue;
    }
    orders.add(id);
    const sku = Number(row.sku);
    const units = Number(row.units);
    const amount = units * Number(row.price);
    const line = lines.get(sku) ?? {
      name: names[sku].name,
      units: 0,
      returned: 0,
      net: 0,
    };
    gross += amount;
    line.units += units;
    if (row.returned) {
      returns += amount;
      line.returned += units;
    } else line.net += amount;
    lines.set(sku, line);
  }
  return {
    orders: orders.size,
    cancelled: cancelled.size,
    gross,
    returns,
    net: gross - returns,
    missing,
    lines: [...lines.values()].sort((a, b) => b.net - a.net),
  };
}

function quoteCoupon(code: string, bag: Bag) {
  const coupon = db()
    .prepare("SELECT * FROM coupons WHERE code=? AND enabled=1 AND expires>=?")
    .get(code, new Date().toISOString().slice(0, 10));
  if (!coupon) return null;
  const sku = Number(coupon.sku);
  const count = bag[sku];
  const offer = bestOffer(sku);
  if (
    !offer ||
    offer.seller !== coupon.seller ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > offer.stock ||
    count > 99
  )
    return null;
  const perUnit = Math.floor((offer.price * Number(coupon.percent)) / 100);
  return perUnit ? { sku, perUnit, discount: perUnit * count, code } : null;
}
export async function applyCoupon(code: string, bag: Bag) {
  if (typeof code !== "string" || code.length > 32 || !bag) return null;
  return quoteCoupon(code.trim().toUpperCase(), bag);
}
export async function sellerCoupons() {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  return db()
    .prepare("SELECT * FROM coupons WHERE seller=? ORDER BY rowid DESC")
    .all(seller)
    .map((r) => ({
      code: String(r.code),
      sku: Number(r.sku),
      percent: Number(r.percent),
      expires: String(r.expires),
      enabled: Boolean(r.enabled),
    }));
}
export async function addCoupon(data: FormData) {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  const sku = Number(data.get("sku"));
  const percent = Number(data.get("percent"));
  const code = String(data.get("code")).trim().toUpperCase();
  const expires = String(data.get("expires"));
  const date = new Date(expires);
  if (
    !/^[A-Z0-9-]{4,24}$/.test(code) ||
    !Number.isInteger(percent) ||
    percent < 1 ||
    percent > 90 ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== expires ||
    expires < new Date().toISOString().slice(0, 10)
  )
    return "Check the code, discount and expiry.";
  const offer = db()
    .prepare("SELECT price FROM offers WHERE seller=? AND sku=?")
    .get(seller, sku);
  if (!offer || Number(offer.price) * percent < 100)
    return "Choose an offer with a discount of at least one rupee.";
  const row = db()
    .prepare(
      "INSERT OR IGNORE INTO coupons(code,seller,sku,percent,expires) VALUES(?,?,?,?,?)",
    )
    .run(code, seller, sku, percent, expires);
  return row.changes ? "" : "Code already in use.";
}
export async function disableCoupon(code: string) {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  db()
    .prepare("UPDATE coupons SET enabled=0 WHERE seller=? AND code=?")
    .run(seller, code);
}

export async function adjustInventory(
  sku: number,
  units: number,
  level: number,
) {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  if (
    ![sku, units, level].every(Number.isSafeInteger) ||
    units < 0 ||
    units > 100000 ||
    level < 0 ||
    level > 100000
  )
    return "Enter whole numbers between 0 and 100,000.";
  return transaction(() => {
    const updated = db()
      .prepare(
        "UPDATE offers SET stock=stock+? WHERE seller=? AND sku=? AND stock+?<=100000",
      )
      .run(units, seller, sku, units);
    if (!updated.changes)
      return "Offer unavailable or stock would exceed 100,000.";
    db()
      .prepare("INSERT OR REPLACE INTO thresholds VALUES (?,?,?)")
      .run(seller, sku, level);
    return "";
  });
}

function notifyBuyer(id: string, body: string) {
  db()
    .prepare("INSERT INTO notifications(orderId,body,created) VALUES(?,?,?)")
    .run(id, body, new Date().toISOString());
}
export async function unreadCount() {
  const guest = await owner();
  if (!guest) return 0;
  return Number(
    db()
      .prepare(
        "SELECT count(*) AS n FROM notifications n JOIN orders o ON o.id=n.orderId WHERE o.guest=? AND n.seen=0",
      )
      .get(guest)?.n,
  );
}
export async function orderUpdates() {
  const guest = await owner();
  if (!guest) return [];
  return db()
    .prepare(
      "SELECT n.* FROM notifications n JOIN orders o ON o.id=n.orderId WHERE o.guest=? ORDER BY n.id DESC",
    )
    .all(guest)
    .map((r) => ({
      id: Number(r.id),
      order: String(r.orderId).slice(0, 8),
      body: String(r.body),
      created: String(r.created),
      seen: Boolean(r.seen),
    }));
}
export async function readUpdates(through: number) {
  const guest = await owner();
  if (!guest || !Number.isSafeInteger(through)) return;
  db()
    .prepare(
      "UPDATE notifications SET seen=1 WHERE id<=? AND orderId IN (SELECT id FROM orders WHERE guest=?)",
    )
    .run(through, guest);
}

export async function reorder(
  id: string,
  email: string,
  guestBag: Bag,
  confirmation?: string,
) {
  const user = await owner();
  if (
    !user ||
    (email ? "customer:" + email !== user : user.startsWith("customer:"))
  )
    throw Error("Session changed");
  return transaction(() => {
    const row = db()
      .prepare("SELECT summary FROM orders WHERE id=? AND guest=?")
      .get(id, user);
    if (!row) throw Error("Order unavailable");
    const receipt: Receipt = JSON.parse(String(row.summary));
    const state: Shopping = email
      ? readShopping(email)
      : { bag: { ...guestBag }, saved: [] };
    const catalog = catalogItems();
    const lines = (receipt.lines ?? []).map((line) => {
      const offer = bestOffer(line.sku);
      const product = catalog[line.sku];
      const price = offer?.price ?? product?.price ?? 0;
      const stock = offer?.stock ?? (product ? 99 : 0);
      const existing = Number(state.bag[line.sku] || 0);
      if (!Number.isSafeInteger(existing) || existing < 0)
        throw Error("Invalid quantity");
      const add = Math.max(
        0,
        Math.min(line.quantity, Math.min(stock, 99) - existing),
      );
      if (add) state.bag[line.sku] = existing + add;
      return {
        ...line,
        name: product?.name ?? "Unavailable item",
        current: price,
        existing,
        add,
        stock,
      };
    });
    const accepted =
      confirmation === JSON.stringify(lines) &&
      lines.some((line) => line.add > 0);
    if (accepted && email) writeShopping(email, state);
    return { lines, state: accepted ? state : null };
  });
}

export async function orderReceipt(id: string): Promise<Receipt | null> {
  const user = await owner();
  if (!user || typeof id !== "string" || id.length !== 36) return null;
  const row = db()
    .prepare("SELECT summary FROM orders WHERE id=? AND guest=?")
    .get(id, user);
  return row ? JSON.parse(String(row.summary)) : null;
}

export async function recentViews(
  email: string,
  operation: "view" | "clear" | "remove" | "list",
  sku: number,
) {
  if (!email || (await currentCustomer()) !== email)
    throw Error("Session changed");
  const store = db();
  if (operation === "clear")
    store.prepare("DELETE FROM recentViews WHERE email=?").run(email);
  if (operation === "remove" || operation === "view") {
    if (!Number.isSafeInteger(sku) || sku < 0 || !catalogItems()[sku])
      throw Error("Unknown product");
    if (operation === "remove")
      store
        .prepare("DELETE FROM recentViews WHERE email=? AND sku=?")
        .run(email, sku);
    else
      transaction(() => {
        store
          .prepare("INSERT OR REPLACE INTO recentViews VALUES (?,?)")
          .run(email, sku);
        store
          .prepare(
            "DELETE FROM recentViews WHERE email=? AND rowid NOT IN (SELECT rowid FROM recentViews WHERE email=? ORDER BY rowid DESC LIMIT 12)",
          )
          .run(email, email);
      });
  }
  return store
    .prepare(
      "SELECT sku FROM recentViews WHERE email=? ORDER BY rowid DESC LIMIT 12",
    )
    .all(email)
    .map((row) => Number(row.sku));
}

export async function listingQuestions(sku?: number) {
  const seller = sku === undefined ? await sellerEmail() : "";
  if (sku === undefined && !seller) throw Error("Seller access required");
  const rows =
    sku === undefined
      ? db()
          .prepare(
            "SELECT q.* FROM questions q JOIN offers o USING(sku) WHERE o.seller=? ORDER BY answer IS NULL DESC,q.id DESC",
          )
          .all(seller)
      : db()
          .prepare("SELECT * FROM questions WHERE sku=? ORDER BY id DESC")
          .all(sku);
  const catalog = catalogItems();
  return rows.map((row) => ({
    id: Number(row.id),
    product: catalog[Number(row.sku)].name,
    question: String(row.body),
    answer: String(row.answer ?? ""),
  }));
}

export async function askProduct(sku: number, body: string) {
  const buyer = await verifiedCustomer();
  if (!buyer) return "Verify your email in Account before posting.";
  if (
    !Number.isSafeInteger(sku) ||
    sku < 0 ||
    !catalogItems()[sku] ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 400
  )
    return "Enter a question of up to 400 characters.";
  if (
    db()
      .prepare("SELECT 1 FROM offers WHERE seller=? AND sku=?")
      .get(buyer, sku)
  )
    return "You already sell this product.";
  const result = db()
    .prepare("INSERT OR IGNORE INTO questions(sku,buyer,body) VALUES(?,?,?)")
    .run(sku, buyer, body.trim());
  return result.changes ? "" : "You already asked this question.";
}

export async function answerProduct(id: number, body: string) {
  const seller = await sellerEmail();
  if (!seller || typeof body !== "string" || !body.trim() || body.length > 800)
    return "Check your seller access and answer.";
  const result = db()
    .prepare(
      "UPDATE questions SET answer=?,responder=? WHERE id=? AND answer IS NULL AND buyer<>? AND sku IN (SELECT sku FROM offers WHERE seller=?)",
    )
    .run(body.trim(), seller, id, seller, seller);
  return result.changes
    ? ""
    : "This question has been answered or is unavailable.";
}

export async function sellerReviews() {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  const items = catalogItems();
  return db()
    .prepare(
      `SELECT r.rowid AS id,r.sku,r.rating,r.body,reply FROM reviews r JOIN allocations a USING(orderId,sku)
 LEFT JOIN reviewReplies USING(orderId,sku) WHERE a.seller=? ORDER BY reply IS NULL DESC,r.rowid DESC`,
    )
    .all(seller)
    .map((row) => ({
      id: Number(row.id),
      name: items[Number(row.sku)].name,
      rating: Number(row.rating),
      body: String(row.body),
      reply: String(row.reply ?? ""),
    }));
}
export async function replyToReview(id: number, reply: string) {
  const seller = await sellerEmail();
  if (
    !seller ||
    !Number.isSafeInteger(id) ||
    typeof reply !== "string" ||
    !reply.trim() ||
    reply.length > 600
  )
    return false;
  return (
    db()
      .prepare(
        `INSERT OR IGNORE INTO reviewReplies SELECT r.orderId,r.sku,a.seller,? FROM reviews r JOIN allocations a USING(orderId,sku) WHERE r.rowid=? AND a.seller=?`,
      )
      .run(reply.trim(), id, seller).changes === 1
  );
}

export async function customerProfile() {
  const email = await currentCustomer();
  const row = email
    ? db().prepare("SELECT name,phone FROM profiles WHERE email=?").get(email)
    : undefined;
  return { name: String(row?.name ?? ""), phone: String(row?.phone ?? "") };
}
export async function saveProfile(data: FormData) {
  const email = await currentCustomer();
  if (!email) return "Sign in again to save your profile.";
  const name = String(data.get("name") ?? "").trim();
  const phone = String(data.get("phone") ?? "").trim();
  if (!name || name.length > 100 || !/^\d{10}$/.test(phone))
    return "Enter your name and a 10-digit mobile number.";
  db()
    .prepare("INSERT OR REPLACE INTO profiles VALUES(?,?,?)")
    .run(email, name, phone);
  return "";
}

export async function salesCsv(days: number) {
  const rows = await salesRows(days);
  const catalog = catalogItems();
  const lines = [
    "Order ID,Order date (UTC),SKU,Product,Quantity,Unit price after discounts (INR),Status,Net sales (INR)",
  ];
  for (const row of rows) {
    const name = catalog[Number(row.sku)].name;
    const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(name) ? "'" + name : name;
    const status = row.cancelled
      ? "Cancelled"
      : row.returned
        ? "Received return"
        : row.price === null
          ? "Price unavailable"
          : "Sale";
    const net =
      row.cancelled || row.returned
        ? 0
        : row.price === null
          ? ""
          : Number(row.price) * Number(row.units);
    lines.push(
      [
        row.orderId,
        row.placed,
        row.sku,
        '"' + safe.replaceAll('"', '""') + '"',
        row.units,
        row.price ?? "",
        status,
        net,
      ].join(","),
    );
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

async function authorizeSupport(id: string, staff: boolean) {
  if (typeof staff !== "boolean" || typeof id !== "string")
    throw Error("Invalid request");
  if (staff) return requireAdmin();
  const guest = await owner();
  if (
    !guest ||
    !db().prepare("SELECT 1 FROM orders WHERE id=? AND guest=?").get(id, guest)
  )
    throw Error("Order unavailable");
  return "Buyer";
}

export async function ticketMessages(id: string, staff: boolean) {
  await authorizeSupport(id, staff);
  return db()
    .prepare("SELECT * FROM supportMessages WHERE orderId=? ORDER BY id")
    .all(id)
    .map((row) => ({
      key: Number(row.id),
      author: row.author === "Buyer" ? "Buyer" : "Support",
      body: String(row.body),
      date: String(row.created),
      closed: Boolean(row.closed),
    }));
}

export async function postTicket(
  id: string,
  staff: boolean,
  body: string,
  close: boolean,
  previous: number,
) {
  const author = await authorizeSupport(id, staff);
  if (
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 1000 ||
    typeof close !== "boolean" ||
    (!staff && close)
  )
    return false;
  return transaction(() => {
    const last = db()
      .prepare(
        "SELECT id,closed FROM supportMessages WHERE orderId=? ORDER BY id DESC LIMIT 1",
      )
      .get(id);
    if (Number(last?.id ?? 0) !== previous || (staff && (!last || last.closed)))
      return false;
    db()
      .prepare(
        "INSERT INTO supportMessages(orderId,author,body,created,closed) VALUES(?,?,?,?,?)",
      )
      .run(id, author, body.trim(), new Date().toISOString(), Number(close));
    if (staff)
      notifyBuyer(
        id,
        close
          ? "Support resolved your request."
          : "Support replied to your request.",
      );
    return true;
  });
}

export async function supportQueue() {
  await requireAdmin();
  return db()
    .prepare(
      "SELECT * FROM supportMessages WHERE id IN (SELECT max(id) FROM supportMessages GROUP BY orderId) ORDER BY closed, id DESC",
    )
    .all()
    .map((row) => ({
      id: String(row.orderId),
      closed: Boolean(row.closed),
      preview: String(row.body).slice(0, 100),
    }));
}

export type SearchCriteria = {
  query: string;
  filters: { min: string; max: string; rating: string; available: boolean };
  sort: string;
};
export async function saveSearch(criteria: SearchCriteria) {
  const email = await currentCustomer();
  if (!email) return "Sign in to save searches.";
  const { query, filters, sort } = criteria;
  if (
    typeof query !== "string" ||
    !query.trim() ||
    query.length > 120 ||
    !filters ||
    !["Featured", "Lowest price", "Highest rated"].includes(sort)
  )
    return "Check your search terms.";
  const { min, max, rating, available } = filters;
  if (
    ![min, max].every(
      (v) =>
        typeof v === "string" &&
        v.length <= 15 &&
        Number.isFinite(Number(v)) &&
        Number(v) >= 0,
    ) ||
    (max && Number(min) > Number(max)) ||
    !["", "3", "4", "4.5"].includes(rating) ||
    typeof available !== "boolean"
  )
    return "Check your filter values.";
  const data = JSON.stringify({
    query: query.trim(),
    filters: { min, max, rating, available },
    sort,
  });
  return transaction(() => {
    if (
      db()
        .prepare("SELECT 1 FROM savedSearches WHERE email=? AND criteria=?")
        .get(email, data)
    )
      return "Search already saved.";
    if (
      Number(
        db()
          .prepare("SELECT count(*) AS n FROM savedSearches WHERE email=?")
          .get(email)?.n,
      ) >= 30
    )
      return "Remove a saved search before adding another.";
    db()
      .prepare("INSERT INTO savedSearches(email,criteria) VALUES (?,?)")
      .run(email, data);
    return "Search saved.";
  });
}
export async function savedSearches() {
  const email = await currentCustomer();
  if (!email) return [];
  return db()
    .prepare(
      "SELECT id,criteria FROM savedSearches WHERE email=? ORDER BY id DESC",
    )
    .all(email)
    .map((row) => ({
      id: Number(row.id),
      criteria: JSON.parse(String(row.criteria)) as SearchCriteria,
    }));
}
export async function deleteSearch(id: number) {
  const email = await currentCustomer();
  if (email)
    db()
      .prepare("DELETE FROM savedSearches WHERE email=? AND id=?")
      .run(email, id);
}

export async function bestBagCoupon(bag: Bag) {
  if (!bag || typeof bag !== "object") return null;
  let best: ReturnType<typeof quoteCoupon> = null;
  const candidates = db()
    .prepare(
      "SELECT code FROM coupons WHERE enabled=1 AND expires>=? ORDER BY code",
    )
    .all(new Date().toISOString().slice(0, 10));
  for (const candidate of candidates) {
    const quote = quoteCoupon(String(candidate.code), bag);
    if (quote && quote.discount > (best?.discount ?? 0)) best = quote;
  }
  return best;
}

export async function approvedReturnSlip(id: string, sku: number) {
  const guest = await owner();
  if (!guest || typeof id !== "string" || !Number.isSafeInteger(sku) || sku < 0)
    return null;
  const row = db()
    .prepare(
      "SELECT a.units,r.reason FROM returns r JOIN allocations a USING(orderId,sku) JOIN orders o ON o.id=r.orderId WHERE r.orderId=? AND r.sku=? AND o.guest=? AND r.status='Approved'",
    )
    .get(id, sku, guest);
  if (!row) return null;
  return {
    name: catalogItems()[sku].name,
    units: Number(row.units),
    reason: String(row.reason),
  };
}

export async function salesAlerts(readId?: number) {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  if (Number.isSafeInteger(readId))
    db()
      .prepare("UPDATE sellerAlerts SET seen=1 WHERE seller=? AND id=?")
      .run(seller, readId!);
  return db()
    .prepare(
      "SELECT * FROM sellerAlerts WHERE seller=? ORDER BY seen,id DESC LIMIT 100",
    )
    .all(seller)
    .map((row) => ({
      id: Number(row.id),
      order: String(row.orderId),
      event: String(row.event),
      date: String(row.created).replace(" ", "T") + "Z",
      read: Boolean(row.seen),
    }));
}

export async function sellerPickList() {
  const seller = await sellerEmail();
  if (!seller) return null;
  const catalog = catalogItems();
  return db()
    .prepare(
      `SELECT a.sku,sum(a.units) AS quantity,count(DISTINCT a.orderId) AS orders
 FROM allocations a JOIN orders o ON o.id=a.orderId LEFT JOIN fulfillment f USING(orderId,seller)
 WHERE a.seller=? AND coalesce(f.stage,0)=0 AND json_extract(o.summary,'$.cancelledAt') IS NULL
 GROUP BY a.sku ORDER BY a.sku`,
    )
    .all(seller)
    .map((row) => ({
      sku: Number(row.sku),
      name: catalog[Number(row.sku)].name,
      quantity: Number(row.quantity),
      orders: Number(row.orders),
    }));
}
