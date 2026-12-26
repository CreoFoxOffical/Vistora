"use server";
import { deliveryOptions } from "./delivery";
import { after } from "next/server";
import {
  timingSafeEqual,
  randomInt,
  randomBytes,
  createHash,
} from "node:crypto";
import { writeFileSync } from "node:fs";
import { createTransport } from "nodemailer";
import sharp from "sharp";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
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
    const folder = process.env.VISTORA_DATA_DIR || ".data";
    mkdirSync(process.env.VISTORA_TEST === "1" ? ".data" : folder, {
      recursive: true,
    });

    database = new DatabaseSync(
      process.env.VISTORA_TEST === "1"
        ? ".data/test-" + (process.env.VISTORA_RUN ?? process.pid) + ".sqlite"
        : join(folder, "store.sqlite"),
    );
    database.exec(`PRAGMA busy_timeout=5000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS memberships(email TEXT PRIMARY KEY,joined TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS zones(prefix TEXT PRIMARY KEY,standard INTEGER,threshold INTEGER,express INTEGER,days INTEGER,enabled INTEGER);
 CREATE TABLE IF NOT EXISTS merchants(email TEXT PRIMARY KEY,shop TEXT,contact TEXT,pickup TEXT,pin TEXT,registration TEXT,state TEXT,note TEXT,updated TEXT);
 CREATE TABLE IF NOT EXISTS courierMessages(eventId TEXT PRIMARY KEY,reference TEXT NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pickupJobs(
 revision INTEGER PRIMARY KEY AUTOINCREMENT,reference TEXT UNIQUE NOT NULL,
 action TEXT NOT NULL,accepted INTEGER DEFAULT 0,carrier TEXT,waybill TEXT,updated TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS pendingJobs ON pickupJobs(accepted,revision);
 CREATE TABLE IF NOT EXISTS retiredPickups(reference TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS logistics(orderId TEXT,seller TEXT,reference TEXT UNIQUE,slot TEXT,weight INTEGER,carrier TEXT,step TEXT,updated TEXT,PRIMARY KEY(orderId,seller));
 CREATE TABLE IF NOT EXISTS scans(id INTEGER PRIMARY KEY,orderId TEXT,seller TEXT,label TEXT,created TEXT);
 CREATE TABLE IF NOT EXISTS resolutions(orderId TEXT,sku INTEGER,kind TEXT,slot TEXT DEFAULT '',progress TEXT DEFAULT '',reference TEXT DEFAULT '',PRIMARY KEY(orderId,sku));
 CREATE TABLE IF NOT EXISTS disputes(orderId TEXT,sku INTEGER,reason TEXT,status TEXT,note TEXT,created TEXT,PRIMARY KEY(orderId,sku));
 CREATE TABLE IF NOT EXISTS restrictions(email TEXT PRIMARY KEY,reason TEXT);
 CREATE TABLE IF NOT EXISTS policies(sku INTEGER PRIMARY KEY,days INTEGER,blocked INTEGER,note TEXT);
 CREATE TABLE IF NOT EXISTS campaigns(
 position INTEGER PRIMARY KEY,label TEXT,title TEXT,body TEXT,selection TEXT,starts TEXT,ends TEXT,enabled INTEGER);
 CREATE TABLE IF NOT EXISTS pages(slug TEXT PRIMARY KEY,title TEXT,body TEXT,enabled INTEGER);
 CREATE TABLE IF NOT EXISTS opsLog(id INTEGER PRIMARY KEY,actor TEXT,action TEXT,subject TEXT,created TEXT);
 CREATE TABLE IF NOT EXISTS hiddenReviews(orderId TEXT,sku INTEGER,reason TEXT,PRIMARY KEY(orderId,sku));
 CREATE TABLE IF NOT EXISTS orders(
 id TEXT PRIMARY KEY, guest TEXT NOT NULL, address TEXT NOT NULL, summary TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS supportMessages(id INTEGER PRIMARY KEY,orderId TEXT NOT NULL,author TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,closed INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS supportByOrder ON supportMessages(orderId,id);
 CREATE TABLE IF NOT EXISTS submissions(id INTEGER PRIMARY KEY,seller TEXT,name TEXT,category TEXT,description TEXT,image BLOB,price INTEGER,stock INTEGER,status TEXT DEFAULT 'Pending',note TEXT DEFAULT '');
 CREATE TABLE IF NOT EXISTS productDetails(
 submission INTEGER PRIMARY KEY,sku INTEGER UNIQUE,brand TEXT NOT NULL,
 kind TEXT NOT NULL,colour TEXT NOT NULL,warranty TEXT NOT NULL,specifications TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS variants(submission INTEGER PRIMARY KEY,base TEXT NOT NULL,label TEXT NOT NULL,sku INTEGER UNIQUE);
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
 CREATE TABLE IF NOT EXISTS feeRules(category TEXT PRIMARY KEY,bps INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS feeSnapshot(orderId TEXT,sku INTEGER,bps INTEGER,PRIMARY KEY(orderId,sku));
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
      .prepare(
        "SELECT email FROM sessions WHERE token=? AND expires>? AND email NOT IN (SELECT email FROM restrictions)",
      )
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
  if (store.prepare("SELECT 1 FROM restrictions WHERE email=?").get(email))
    return "Account access restricted. Contact support.";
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

export async function accountSessions(revokeOthers = false) {
  const token = (await cookies()).get("vistoraSession")?.value;
  if (!token || typeof revokeOthers !== "boolean") throw Error("Sign in again.");
  const email = await currentCustomer();
  if (!email) throw Error("Sign in again.");
  return transaction(() => {
    const now = Date.now();
    const store = db();
    if (revokeOthers)
      store.prepare("DELETE FROM sessions WHERE email=? AND token<>?").run(email, token);
    return store.prepare(
      "SELECT expires,token=? AS here FROM sessions WHERE email=? AND expires>? ORDER BY here DESC,expires DESC",
    ).all(token, email, now).map((row) => ({
      current: !!row.here,
      expires: Number(row.expires),
    }));
  });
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
  gift?: { note: string; wrap: boolean };
  lines?: {
    sku: number;
    quantity: number;
    price: number;
    returnDays?: number;
  }[];
  delivery?: ReturnType<typeof deliveryOptions>[number];
  coupon?: string;
  discount?: number;
  cancelledAt?: string;
  shipments?: {
    logistics: ReturnType<typeof parcel>;
    scans: ReturnType<typeof parcelEvents>;
    returnDays: number;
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
        .map((r) => {
          const seller = String(r.seller);
          const logistics = parcel(receipt.id, seller);
          return {
            logistics,
            scans: logistics?.events ?? parcelEvents(receipt.id, seller),
            returnDays:
              receipt.lines?.find((l) => l.sku === Number(r.sku))?.returnDays ??
              policy(Number(r.sku)).days,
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
          };
        });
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
  const gift = data.get("gift") === "yes";
  const note = gift ? String(data.get("giftNote") ?? "").trim() : "";
  if (note.length > 240) return "Shorten the gift message to 240 characters.";
  const receipt: Receipt = {
    ...(gift ? { gift: { note, wrap: data.has("giftWrap") } } : {}),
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
    if (policy(Number(key)).blocked) return "Product restricted.";
    const offer = bestOffer(Number(key));
    selected.set(
      Number(key),
      offer ?? { seller: "__store__", price: p.price, stock: 99 },
    );
    if (
      !offer &&
      db().prepare("SELECT 1 FROM offers WHERE sku=?").get(Number(key))
    )
      return "Product unavailable.";
    const price = offer?.price ?? p.price;
    if (data.get("price" + key) !== String(price))
      return "Price changed. Reload and review your bag.";
    if (offer && offer.stock < n) return "Insufficient stock for " + p.name;
    (receipt.lines ??= []).push({
      sku: Number(key),
      quantity: n,
      price,
      returnDays: policy(Number(key)).days,
    });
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
    const delivery = deliveryOptions(
      address[5],
      receipt.total,
      shippingZones(),
      guest!.startsWith('customer:') && isMember(guest!.slice('customer:'.length)),
    ).find((option) => option.method === data.get("delivery"));
    if (!delivery || String(delivery.fee) !== data.get("deliveryFee"))
      return "Review the delivery method and fee before placing this order.";
    receipt.delivery = delivery;
    receipt.total += delivery.fee;
    for (const [sku, offer] of selected) {
      if (offer.seller === "__store__")
        db()
          .prepare("INSERT OR IGNORE INTO offers VALUES (?,?,?,?)")
          .run(offer.seller, sku, offer.price, 99);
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
      db()
        .prepare("INSERT INTO feeSnapshot VALUES(?,?,?)")
        .run(
          id,
          sku,
          offer.seller === "__store__"
            ? 0
            : commission(catalogItems()[sku].category),
        );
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
    if (!result.changes) return false;
    const pickups = db()
      .prepare(
        "SELECT seller,reference,slot FROM logistics WHERE orderId=? AND step='Pickup booked'",
      )
      .all(id);
    for (const pickup of pickups) {
      retirePickup(
        id,
        String(pickup.seller),
        String(pickup.reference),
        String(pickup.slot),
      );
    }
    db()
      .prepare(
        "UPDATE offers SET stock=stock+(SELECT units FROM allocations WHERE orderId=? AND allocations.seller=offers.seller AND allocations.sku=offers.sku) WHERE (seller,sku) IN (SELECT seller,sku FROM allocations WHERE orderId=?)",
        )
      .run(id, id);
    return true;
  });
}

function transaction<T>(work: () => T): T {
  const store = db();
  if (store.isTransaction) return work();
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
      "SELECT * FROM offers WHERE sku=? AND seller NOT IN (SELECT email FROM merchants WHERE state!='Approved' UNION SELECT email FROM restrictions) ORDER BY seller='__store__',stock>0 DESC,price,seller LIMIT 1",
    )
    .get(sku) as Offer | undefined;
}
async function sellerEmail() {
  const email = await verifiedCustomer();
  return email && sellerEnabled(email) ? email : "";
}
function sellerEnabled(email: string) {
  const row = db()
    .prepare("SELECT state FROM merchants WHERE email=?")
    .get(email);
  return row
    ? row.state === "Approved"
    : !!process.env.VISTORA_SELLERS?.split(",").some(
        (value) => value.trim().toLowerCase() === email,
      );
}
function isMember(email:string) {
  return !!email && !!db().prepare("SELECT 1 FROM memberships JOIN verified USING(email) WHERE email=?").get(email);
}

export async function setMembership(active:boolean) {
  const email = await verifiedCustomer();
  if (!email || typeof active!=="boolean") return false;
  if (active) db().prepare("INSERT OR IGNORE INTO memberships VALUES(?,?)").run(email,stamp());
  else db().prepare("DELETE FROM memberships WHERE email=?").run(email);
  return true;
}

function campaigns(includeDrafts = false) {
  const now = stamp();
  return db()
    .prepare(
      "SELECT * FROM campaigns WHERE ?=1 OR (enabled=1 AND starts<=? AND (ends='' OR ends>?)) ORDER BY position",
    )
    .all(Number(includeDrafts), now, now)
    .map((row) => ({
      position: Number(row.position),
      label: String(row.label),
      title: String(row.title),
      body: String(row.body),
      selection: JSON.parse(String(row.selection)) as number[],
      starts: String(row.starts),
      ends: String(row.ends),
      enabled: !!row.enabled,
    }));
}

export async function storefront() {
  const seller = await sellerEmail();
  return {
    seller,
    campaigns: campaigns(),
    member: isMember(await currentCustomer()),
    zones: shippingZones(),
    items: catalogItems().map((p, sku) => {
      const offer = bestOffer(sku);
      const stats = db()
        .prepare(
          "SELECT count(*) AS count,avg(rating) AS average FROM reviews WHERE sku=? AND (orderId,sku) NOT IN (SELECT orderId,sku FROM hiddenReviews)",
        )
        .get(sku)!;

      return {
        ...p,
        restricted: policy(sku).blocked,
        returnDays: policy(sku).days,
        rating: Number(Number(stats.average).toFixed(1)),
        reviews: Number(stats.count),
        price: offer?.price ?? p.price,
        stock:
          offer?.stock ??
          (db().prepare("SELECT 1 FROM offers WHERE sku=?").get(sku) ? 0 : 99),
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
    gift: order.gift,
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
      gift?: Receipt["gift"];
      courierEnabled: boolean;
      logistics: ReturnType<typeof parcel>;
      scans: ReturnType<typeof parcelEvents>;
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
    const logistics = groups.has(id) ? null : parcel(id, seller);
    const shipment = groups.get(id) ?? {
      id,
      date: receipt.date,
      gift: stage >= 0 && stage < 3 ? receipt.gift : undefined,
      stage,
      courierEnabled: pickupEnabled(),
      logistics,
      scans: logistics?.events ?? parcelEvents(id, seller),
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
  return moveParcel(id, stage, tracking, seller);
}
function moveParcel(
  id: string,
  stage: number,
  tracking: string,
  seller: string,
) {
  if (typeof tracking !== "string" || ![0, 1, 2].includes(stage)) return false;
  const reference = tracking.trim();
  if (![0, 1, 2].includes(stage)) return false;
  if (stage === 1 && (!reference || reference.length > 80)) return false;
  return transaction(() => {
    const order = db()
      .prepare(
        `SELECT coalesce(stage,0) AS stage FROM orders o JOIN allocations a ON o.id=a.orderId LEFT JOIN fulfillment USING(orderId,seller)
 WHERE o.id=? AND a.seller=? AND json_extract(o.summary,'$.cancelledAt') IS NULL`,
      )
      .get(id, seller);
    if (!order || Number(order.stage) !== stage) return false;
    const booking = parcel(id, seller);
    if (
      stage === 1 &&
      !booking &&
      db()
        .prepare("SELECT 1 FROM logistics WHERE reference=? UNION ALL SELECT 1 FROM retiredPickups WHERE reference=?")
        .get(reference, reference)
    )
      return false;
    if (stage === 1 && booking && booking.reference !== reference) return false;
    if (stage === 1 && booking?.pickup && !booking.pickup.accepted) return false;
    if (stage === 2 && booking?.step === "Delivery failed") return false;
    if (stage > 0) {
      if (!booking)
        db()
          .prepare("INSERT INTO logistics VALUES(?,?,?,?,?,?,?,?)")
          .run(
            id,
            seller,
            reference,
            "Manual dispatch",
            0,
            "Manual",
            "Shipped",
            new Date().toISOString(),
          );
      else
        db()
          .prepare(
            "UPDATE logistics SET step=?,updated=? WHERE orderId=? AND seller=?",
          )
          .run(
            stage === 1 ? "Shipped" : "Delivered",
            new Date().toISOString(),
            id,
            seller,
          );
      scan(id, seller, stage === 1 ? "Shipped" : "Delivered");
    }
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

export type ReturnInfo = {
  status: string;
  reason: string;
  case: ReturnType<typeof returnCase>;
};
function returnInfo(id: string, sku: number): ReturnInfo | null {
  const row = db()
    .prepare("SELECT status,reason FROM returns WHERE orderId=? AND sku=?")
    .get(id, sku);
  return row
    ? {
        status: String(row.status),
        reason: String(row.reason),
        case: returnCase(id, sku),
      }
    : null;
}

export async function requestReturn(
  id: string,
  sku: number,
  reason: string,
  kind = "Refund",
) {
  const guest = await owner();
  if (
    !guest ||
    !["Refund", "Replacement", "Exchange"].includes(kind) ||
    typeof reason !== "string" ||
    !reason.trim() ||
    reason.length > 300
  )
    return false;
  return transaction(() => {
    const parent = db()
      .prepare("SELECT summary FROM orders WHERE id=? AND guest=?")
      .get(id, guest);
    if (!parent) return false;
    const days =
      (JSON.parse(String(parent.summary)) as Receipt).lines?.find(
        (line) => line.sku === sku,
      )?.returnDays ?? policy(sku).days;
    if (!days) return false;
    const saved = db()
      .prepare(
        `INSERT OR IGNORE INTO returns
 SELECT a.orderId,a.sku,?,'Requested' FROM allocations a
 JOIN orders o ON o.id=a.orderId JOIN fulfillment f USING(orderId,seller)
 WHERE o.guest=? AND a.orderId=? AND a.sku=? AND f.stage=3 AND coalesce((SELECT recorded FROM shipmentEvents WHERE orderId=a.orderId AND seller=a.seller AND stage=3),json_extract(o.summary,'$.date'))>=? AND json_extract(o.summary,'$.cancelledAt') IS NULL`,
      )
      .run(
        reason.trim(),
        guest,
        id,
        sku,
        new Date(Date.now() - days * 86400000).toISOString(),
      ).changes;
    if (!saved) return false;
    db()
      .prepare("INSERT INTO resolutions(orderId,sku,kind) VALUES(?,?,?)")
      .run(id, sku, kind);
    return true;
  });
}

export async function reviewReturn(
  id: string,
  sku: number,
  status: string,
  store = false,
) {
  const seller = store
    ? (await requireAdmin(), "__store__")
    : await sellerEmail();
  return decideReturn(id, sku, status, seller);
}
function decideReturn(id: string, sku: number, status: string, seller: string) {
  if (!seller || !["Approved", "Declined", "Received"].includes(status))
    return false;
  if (status === "Received" && returnCase(id, sku).progress !== "Collected")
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
    if (status === "Received") {
      const info = returnCase(id, sku);
      if (info.progress !== "Collected") throw Error("Confirm pickup first");
      db()
        .prepare("UPDATE resolutions SET progress=? WHERE orderId=? AND sku=?")
        .run(
          info.kind === "Refund"
            ? "Demo refund recorded"
            : "Replacement pending",
          id,
          sku,
        );
    }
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
      "SELECT rating,count(*) AS n FROM reviews WHERE sku=? AND (orderId,sku) NOT IN (SELECT orderId,sku FROM hiddenReviews) GROUP BY rating",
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
      `SELECT rating,body,reply FROM reviews r LEFT JOIN reviewReplies USING(orderId,sku) WHERE sku=? AND (orderId,sku) NOT IN (SELECT orderId,sku FROM hiddenReviews) AND (?=0 OR rating=?) ORDER BY ${order} LIMIT 10 OFFSET ?`,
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

function detailsFor(row: Record<string, unknown>) {
  return {
    brand: String(row.brand ?? ""),
    kind: String(row.kind ?? ""),
    colour: String(row.colour ?? ""),
    warranty: String(row.warranty ?? ""),
    specifications: String(row.specifications ?? ""),
  };
}

function catalogItems() {
  const listings = db()
    .prepare(
      "SELECT name,description,category,label,brand,kind,colour,warranty,specifications,min(sku) OVER (PARTITION BY seller,category,base COLLATE NOCASE) AS family FROM listings LEFT JOIN variants USING(sku) LEFT JOIN productDetails USING(sku) ORDER BY sku",
    )
    .all();
  return [
    ...products.map((product) => ({ ...product, family: "", option: "" })),
    ...listings.map((row) => ({
      ...detailsFor(row),
      family: row.label ? String(row.family) : "",
      option: String(row.label ?? ""),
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
  const fields = ["brand", "kind", "colour", "warranty", "specifications"].map(
    (key) => String(form.get(key) ?? "").trim(),
  );
  if (fields.some((value, i) => value.length > [60, 60, 40, 120, 800][i]))
    return "Check the length of your product details.";
  const base = String(form.get("name") ?? "").trim();
  const label = String(form.get("variant") ?? "").trim();
  if (!base || label.length > 40) return "Check the product name and option.";
  const name = label ? base + " · " + label : base;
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

  return transaction(() => {
    const revision = Number(form.get("revision"));
    if (
      label &&
      db()
        .prepare(
          "SELECT 1 FROM submissions WHERE seller=? AND category=? AND name=? COLLATE NOCASE AND status IN ('Pending','Published')",
        )
        .get(seller, category, name)
    ) {
      return "This option is already listed or awaiting review.";
    }
    let submission;
    if (revision) {
      submission = Number(
        db()
          .prepare("SELECT coalesce(max(id),0)+1 AS next FROM submissions")
          .get()!.next,
      );
      const result = db()
        .prepare(
          "UPDATE submissions SET id=?,name=?,category=?,description=?,image=?,price=?,stock=?,status='Pending',note='' WHERE id=? AND seller=? AND status='Needs changes'",
        )
        .run(
          submission,
          name,
          category,
          description,
          photo,
          price,
          stock,
          revision,
          seller,
        );
      if (!result.changes) return "Refresh your submissions before editing.";
      db().prepare("DELETE FROM variants WHERE submission=?").run(revision);
    } else {
      submission = Number(
        db()
          .prepare(
            "INSERT INTO submissions(seller,name,category,description,image,price,stock) VALUES (?,?,?,?,?,?,?)",
          )
          .run(seller, name, category, description, photo, price, stock)
          .lastInsertRowid,
      );
    }
    if (revision)
      db().prepare("DELETE FROM productDetails WHERE submission=?").run(revision);
    db().prepare(
      "INSERT INTO productDetails(submission,brand,kind,colour,warranty,specifications) VALUES(?,?,?,?,?,?)",
    ).run(submission, ...fields);
    if (label)
      db()
        .prepare("INSERT INTO variants(submission,base,label) VALUES(?,?,?)")
        .run(submission, base, label);
    return "";
  });
}

export async function mySubmissions() {
  const seller = await sellerEmail();
  if (!seller) throw Error("Seller access required");
  return db()
    .prepare(
      "SELECT id,coalesce(base,name) AS name,label,category,description,price,stock,status,note,brand,kind,colour,warranty,specifications FROM submissions LEFT JOIN variants v ON v.submission=id LEFT JOIN productDetails d ON d.submission=id WHERE seller=? AND status!='Published' ORDER BY id DESC",
    )
    .all(seller)
    .map((row) => ({
      id: Number(row.id),
      ...detailsFor(row),
      variant: String(row.label ?? ""),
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
      "SELECT * FROM submissions LEFT JOIN productDetails ON submission=id WHERE status='Pending' AND seller<>? ORDER BY id LIMIT 12",
    )
    .all(email)
    .map((row) => ({
      id: Number(row.id),
      ...detailsFor(row),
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
      db().prepare("UPDATE productDetails SET sku=? WHERE submission=?").run(sku, id);
      db().prepare("UPDATE variants SET sku=? WHERE submission=?").run(sku, id);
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
  const monthly = new Map<string, { orders: Set<string>; gross: number; returns: number }>();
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
    const month = new Date(Date.parse(String(row.placed)) + 19800000)
      .toISOString().slice(0, 7);
    const period = monthly.get(month) ?? { orders: new Set<string>(), gross: 0, returns: 0 };
    period.orders.add(id);
    period.gross += amount;
    if (row.returned) period.returns += amount;
    monthly.set(month, period);
    gross += amount;
    line.units += units;
    if (row.returned) {
      returns += amount;
      line.returned += units;
    } else line.net += amount;
    lines.set(sku, line);
  }
  return {
    monthly: [...monthly.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([month, period]) => ({
        month,
        orders: period.orders.size,
        net: period.gross - period.returns,
      })),
    unitsSold: [...lines.values()].reduce((sum, line) => sum + line.units, 0),
    unitsReturned: [...lines.values()].reduce(
      (sum, line) => sum + line.returned,
      0,
    ),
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
    !["Featured", "Lowest price", "Highest price", "Highest rated", "Most reviewed"].includes(sort)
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

function stamp() {
  return new Date().toISOString();
}
function shippingZones() {
  return db()
    .prepare("SELECT * FROM zones ORDER BY length(prefix) DESC,prefix")
    .all()
    .map((z) => ({
      prefix: String(z.prefix),
      standard: Number(z.standard),
      threshold: Number(z.threshold),
      express: Number(z.express),
      days: Number(z.days),
      enabled: Boolean(z.enabled),
    }));
}
function policy(sku: number) {
  const row = db().prepare("SELECT * FROM policies WHERE sku=?").get(sku);
  return { days: Number(row?.days ?? 7), blocked: Boolean(row?.blocked) };
}
function scan(id: string, seller: string, label: string) {
  db()
    .prepare("INSERT INTO scans(orderId,seller,label,created) VALUES(?,?,?,?)")
    .run(id, seller, label, stamp());
}
function parcelEvents(id: string, seller: string) {
  const events = db()
    .prepare(
      "SELECT label,created FROM scans WHERE orderId=? AND seller=? ORDER BY id",
    )
    .all(id, seller);
  return events.map((row) => ({
    label: String(row.label),
    at: String(row.created),
  }));
}

function parcel(id: string, seller: string) {
  const row = db()
    .prepare("SELECT * FROM logistics WHERE orderId=? AND seller=?")
    .get(id, seller);
  if (!row) return null;
  return {
    carrier: String(row.carrier),
    pickup: pickupState(String(row.reference)),
    reference: String(row.reference),
    slot: String(row.slot),
    step: String(row.step),
    weight: Number(row.weight),
    events: parcelEvents(id, seller),
  };
}
function pickupEnabled() {
  const token = process.env.VISTORA_PICKUP_TOKEN;
  return !!token && token.length >= 32 && token !== process.env.VISTORA_TRACKING_TOKEN;
}

function pickupState(reference: string) {
  const job = db()
    .prepare("SELECT accepted,waybill FROM pickupJobs WHERE reference=?")
    .get(reference);
  if (!job) return null;
  return { accepted: !!job.accepted, waybill: String(job.waybill ?? "") };
}

function queuePickup(reference: string, action: "book" | "cancel") {
  db().prepare(
    "INSERT OR REPLACE INTO pickupJobs(reference,action,updated) VALUES(?,?,?)",
  ).run(reference, action, stamp());
}

export async function bookPickup(
  id: string,
  slot: string,
  weight: number,
  connected = false,
) {
  const seller = await sellerEmail();
  if (
    !seller ||
    typeof connected !== "boolean" ||
    (connected && !pickupEnabled()) ||
    !validSlot(slot) ||
    !Number.isInteger(weight) ||
    weight < 10 ||
    weight > 30000
  )
    return false;
  return transaction(() => {
    const ref = "VS-" + crypto.randomUUID().slice(0, 12).toUpperCase();
    const result = db()
      .prepare(
        `INSERT OR IGNORE INTO logistics
 SELECT DISTINCT a.orderId,a.seller,?,?,?,?,'Pickup booked',? FROM allocations a JOIN orders o ON o.id=a.orderId JOIN fulfillment f USING(orderId,seller)
 WHERE a.orderId=? AND a.seller=? AND f.stage=1 AND json_extract(o.summary,'$.cancelledAt') IS NULL`,
      )
      .run(
        ref,
        slot,
        weight,
        connected ? "Courier request" : "Vistora demo courier",
        stamp(),
        id,
        seller,
      );
    if (!result.changes) return false;
    if (connected) queuePickup(ref, "book");
    scan(id, seller, (connected ? "Pickup requested for " : "Pickup booked for ") + slot + " · " + ref);
    return true;
  });
}
function retirePickup(id: string, seller: string, reference: string, slot: string) {
  if (pickupState(reference)) queuePickup(reference, "cancel");
  db().prepare("INSERT INTO retiredPickups VALUES(?)").run(reference);
  db().prepare("DELETE FROM logistics WHERE reference=?").run(reference);
  scan(id, seller, "Pickup cancelled for " + slot + " · " + reference);
}

export async function changePickup(
  id: string,
  reference: string,
  slot: string | null,
) {
  const seller = await sellerEmail();
  if (!seller || typeof id !== "string" || typeof reference !== "string")
    return false;
  if (slot !== null && !validSlot(slot)) return false;
  return transaction(() => {
    const booking = db()
      .prepare(
        `SELECT slot FROM logistics l JOIN fulfillment USING(orderId,seller)
 JOIN orders o ON l.orderId=o.id
 WHERE l.orderId=? AND seller=? AND reference=? AND stage=1
 AND step='Pickup booked' AND weight>0 AND json_extract(o.summary,'$.cancelledAt') IS NULL`,
      )
      .get(id, seller, reference);
    if (!booking || booking.slot === slot) return false;
    if (slot === null) {
      retirePickup(id, seller, reference, String(booking.slot));
    } else {
      db().prepare("UPDATE logistics SET slot=?,updated=? WHERE reference=?")
        .run(slot, stamp(), reference);
      if (pickupState(reference)) {
        queuePickup(reference, "book");
        db().prepare("UPDATE logistics SET carrier='Courier request' WHERE reference=?")
          .run(reference);
      }
      scan(id, seller, "Pickup rescheduled for " + slot);
    }
    return true;
  });
}

function validSlot(value: string) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d (09-13|14-18)$/.test(value)
  )
    return false;
  const date = value.split(" ")[0];
  return Array.from({ length: 7 }, (_, i) =>
    new Date(Date.now() + 19800000 + (i + 1) * 86400000)
      .toISOString()
      .slice(0, 10),
  ).includes(date);
}
export async function shipmentUpdate(id: string, next: string) {
  const seller = await sellerEmail();
  return updateStep(id, next, seller);
}
function updateStep(id: string, next: string, seller: string) {
  if (
    !seller ||
    !["Out for delivery", "Delivery failed", "Retry scheduled"].includes(next)
  )
    return false;
  return transaction(() => {
    const item = parcel(id, seller);
    if (
      !item ||
      !(next === "Out for delivery"
        ? ["Shipped", "Retry scheduled"].includes(item.step)
        : next === "Delivery failed"
          ? item.step === "Out for delivery"
          : item.step === "Delivery failed")
    )
      return false;
    if (
      !db()
        .prepare(
          "UPDATE logistics SET step=?,updated=? WHERE seller=? AND orderId=? AND EXISTS(SELECT 1 FROM fulfillment WHERE orderId=? AND seller=? AND stage=2)",
        )
        .run(next, stamp(), seller, id, id, seller).changes
    )
      return false;
    scan(id, seller, next);
    notifyBuyer(id, next + " - " + item.reference);
    return true;
  });
}
function returnCase(id: string, sku: number) {
  const row = db()
    .prepare(
      "SELECT * FROM resolutions LEFT JOIN disputes USING(orderId,sku) WHERE orderId=? AND sku=?",
    )
    .get(id, sku);
  return {
    kind: String(row?.kind ?? "Refund"),
    slot: String(row?.slot ?? ""),
    progress: String(row?.progress ?? ""),
    reference: String(row?.reference ?? ""),
    dispute: String(row?.status ?? ""),
    note: String(row?.note ?? ""),
  };
}
export async function scheduleReturn(id: string, sku: number, slot: string) {
  const guest = await owner();
  if (!guest || !validSlot(slot)) return false;
  return (
    db()
      .prepare(
        `UPDATE resolutions SET slot=?,progress='Pickup scheduled',reference=? WHERE orderId=? AND sku=? AND progress IN ('','Pickup scheduled') AND EXISTS(SELECT 1 FROM returns r JOIN orders o ON o.id=r.orderId WHERE r.orderId=? AND r.sku=? AND r.status='Approved' AND o.guest=?)`,
      )
      .run(
        slot,
        "RT-" + crypto.randomUUID().slice(0, 8),
        id,
        sku,
        id,
        sku,
        guest,
      ).changes === 1
  );
}
export async function processReturn(
  id: string,
  sku: number,
  next: string,
  store = false,
) {
  const seller = store
    ? (await requireAdmin(), "__store__")
    : await sellerEmail();
  if (
    !seller ||
    !["Collected", "Replacement sent", "Replacement delivered"].includes(next)
  )
    return false;
  return transaction(() => {
    const prev = {
      Collected: "Pickup scheduled",
      "Replacement sent": "Replacement pending",
      "Replacement delivered": "Replacement sent",
    }[next]!;
    const result = db()
      .prepare(
        "UPDATE resolutions SET progress=? WHERE orderId=? AND sku=? AND progress=? AND EXISTS(SELECT 1 FROM allocations WHERE orderId=? AND sku=? AND seller=?)",
      )
      .run(next, id, sku, prev, id, sku, seller);
    if (!result.changes) return false;
    if (
      next === "Replacement sent" &&
      !db()
        .prepare(
          "UPDATE offers SET stock=stock-(SELECT units FROM allocations WHERE orderId=? AND sku=?) WHERE seller=? AND sku=? AND stock>=(SELECT units FROM allocations WHERE orderId=? AND sku=?)",
        )
        .run(id, sku, seller, sku, id, sku).changes
    )
      throw Error("Stock unavailable");
    notifyBuyer(id, next + ": " + catalogItems()[sku].name);
    return true;
  });
}
export async function raiseDispute(id: string, sku: number, reason: string) {
  const guest = await owner();
  if (
    !guest ||
    typeof reason !== "string" ||
    reason.trim().length < 5 ||
    reason.length > 500
  )
    return false;
  return (
    db()
      .prepare(
        `INSERT OR IGNORE INTO disputes SELECT r.orderId,r.sku,?,'Open','',? FROM returns r JOIN orders o ON o.id=r.orderId WHERE o.guest=? AND r.orderId=? AND r.sku=? AND r.status IN ('Declined','Requested','Approved')`,
      )
      .run(reason.trim(), stamp(), guest, id, sku).changes === 1
  );
}

function audit(actor: string, action: string, subject: string) {
  db()
    .prepare("INSERT INTO opsLog(actor,action,subject,created) VALUES(?,?,?,?)")
    .run(actor, action, subject, stamp());
}
export async function merchantProfile() {
  const email = await currentCustomer();
  if (!email) return null;
  const row = db().prepare("SELECT * FROM merchants WHERE email=?").get(email);
  return {
    verified: !!(await verifiedCustomer()),
    name: String(row?.shop ?? ""),
    contact: String(row?.contact ?? ""),
    pickup: String(row?.pickup ?? ""),
    pin: String(row?.pin ?? ""),
    registration: String(row?.registration ?? ""),
    state: String(
      row?.state ?? (sellerEnabled(email) ? "Approved" : "Not submitted"),
    ),
    note: String(row?.note ?? ""),
  };
}
export async function applyMerchant(form: FormData) {
  const email = await verifiedCustomer();
  if (!email) return "Verify your account before applying.";
  const [shop, contact, address, pin, registration] = [
    "shop",
    "contact",
    "pickup",
    "pin",
    "registration",
  ].map((k) => String(form.get(k) ?? "").trim());
  if (
    !shop ||
    shop.length > 80 ||
    !/^\d{10}$/.test(contact) ||
    address.length < 5 ||
    address.length > 250 ||
    !deliveryOptions(pin, 0).length ||
    !registration ||
    registration.length > 60
  )
    return "Check business and pickup details.";
  if (sellerEnabled(email)) return "Seller access already enabled.";
  const result = db()
    .prepare(
      "INSERT INTO merchants VALUES (?,?,?,?,?,?,'Pending','',?) ON CONFLICT(email) DO UPDATE SET shop=excluded.shop,contact=excluded.contact,pickup=excluded.pickup,pin=excluded.pin,registration=excluded.registration,state='Pending',note='',updated=excluded.updated WHERE state='Changes required'",
    )
    .run(email, shop, contact, address, pin, registration, stamp());
  return result.changes ? "" : "Application already under review or suspended.";
}
export async function operations() {
  await requireAdmin();
  const store = db();
  const items = catalogItems();
  const rows = store
    .prepare("SELECT id,summary FROM orders ORDER BY rowid DESC")
    .all();
  const totals = new Map<string, number>();
  for (const line of store.prepare(
    `SELECT a.sku,sum(a.units*p.price) AS net FROM allocations a
     JOIN orders o ON o.id=a.orderId JOIN salePrices p USING(orderId,sku)
     LEFT JOIN returns r USING(orderId,sku)
     WHERE json_extract(o.summary,'$.cancelledAt') IS NULL AND coalesce(r.status,'')!='Received'
     GROUP BY a.sku`,
  ).all()) {
    const category = items[Number(line.sku)]?.category ?? "Uncategorised";
    totals.set(category, (totals.get(category) ?? 0) + Number(line.net));
  }
  let gmv = 0,
    repeat = 0,
    cancelled = 0;
  const activity = new Map<string, { recent: number; cancelled: number }>();
  const since = Date.now() - 24 * 60 * 60 * 1000;
  for (const order of store
    .prepare(
      "SELECT guest, json_extract(summary,'$.date') AS placed, json_extract(summary,'$.cancelledAt') AS cancelled FROM orders WHERE guest LIKE 'customer:%'",
    )
    .all()) {
    if (!(Date.parse(String(order.placed)) >= since)) continue;
    const email = String(order.guest).slice("customer:".length);
    const counts = activity.get(email) ?? { recent: 0, cancelled: 0 };
    counts.recent++;
    if (order.cancelled) counts.cancelled++;
    activity.set(email, counts);
  }
  const customers = store
    .prepare(
      "SELECT c.email,verifiedAt,reason FROM customers c LEFT JOIN verified USING(email) LEFT JOIN restrictions USING(email) ORDER BY c.rowid DESC",
    )
    .all();
  const buyers = new Set<string>();
  for (const row of store
    .prepare(
      "SELECT guest,count(*) AS n FROM orders WHERE json_extract(summary,'$.cancelledAt') IS NULL GROUP BY guest",
    )
    .all()) {
    buyers.add(String(row.guest));
    if (Number(row.n) > 1) repeat++;
  }
  for (const row of rows) {
    const r: Receipt = JSON.parse(String(row.summary));
    if (r.cancelledAt) cancelled++;
    else gmv += r.total - (r.delivery?.fee ?? 0);
  }
  const sellers = store
    .prepare(
      "SELECT * FROM merchants ORDER BY state='Pending' DESC,updated DESC",
    )
    .all()
    .map((r) => ({
      email: String(r.email),
      shop: String(r.shop),
      state: String(r.state),
      pickup: String(r.pickup),
      pin: String(r.pin),
      registration: String(r.registration),
      contact: String(r.contact),
      note: String(r.note),
    }));
  const cases = store
    .prepare(
      "SELECT d.*,r.reason AS original,r.status AS decision,a.seller FROM disputes d JOIN returns r USING(orderId,sku) JOIN allocations a USING(orderId,sku) ORDER BY d.status='Open' DESC,d.created DESC",
    )
    .all()
    .map((r) => ({
      id: String(r.orderId),
      sku: Number(r.sku),
      name: items[Number(r.sku)].name,
      seller: String(r.seller),
      status: String(r.status),
      note: String(r.note),
      reason: String(r.reason),
      original: String(r.original),
      decision: String(r.decision),
    }));
  const reviews = store
    .prepare(
      "SELECT r.rowid AS id,r.sku,r.body,r.rating,h.reason FROM reviews r LEFT JOIN hiddenReviews h USING(orderId,sku) ORDER BY r.rowid DESC LIMIT 100",
    )
    .all()
    .map((row) => ({
      id: Number(row.id),
      product: items[Number(row.sku)].name,
      rating: Number(row.rating),
      body: String(row.body),
      reason: String(row.reason ?? ""),
    }));
  const shipments = store
    .prepare(
      `SELECT DISTINCT a.orderId,a.seller,coalesce(f.stage,0) AS stage,coalesce(f.tracking,'') AS tracking,json_extract(o.summary,'$.cancelledAt') AS cancelled FROM allocations a JOIN orders o ON o.id=a.orderId LEFT JOIN fulfillment f USING(orderId,seller) ORDER BY o.rowid DESC LIMIT 150`,
    )
    .all()
    .map((r) => ({
      id: String(r.orderId),
      seller: String(r.seller),
      stage: r.cancelled ? -1 : Number(r.stage),
      tracking: String(r.tracking),
      step: parcel(String(r.orderId), String(r.seller))?.step ?? "",
    }));
  const log = store
    .prepare("SELECT * FROM opsLog ORDER BY id DESC LIMIT 50")
    .all()
    .map((r) => ({
      id: Number(r.id),
      actor: String(r.actor),
      action: String(r.action),
      subject: String(r.subject),
      created: String(r.created),
    }));
  return {
    zones: shippingZones(),
    campaigns: campaigns(true),
    activeCustomers: Number(store.prepare(
      "SELECT COUNT(DISTINCT email) AS n FROM sessions WHERE expires>?",
    ).get(Date.now())?.n),
    categories: [...totals.entries()].map(([category, net]) => ({ category, net }))
      .sort((a, b) => b.net - a.net),
    returnedOrders: Number(store.prepare(
      "SELECT count(DISTINCT orderId) AS n FROM returns WHERE status='Received'",
    ).get()?.n),
    ledger: accounting(),
    rates: [...new Set(products.map((p) => p.category))].map((category) => ({
      category,
      bps: commission(category),
    })),
    gmv,
    orders: rows.length,
    cancelled,
    repeat,
    buyers: buyers.size,
    storeOrders: fulfillmentOrders("__store__").filter(
      (o) => o.stage === 3 && o.lines.some((l) => l.request),
    ),
    warehouse: products.map((p, sku) => {
      const offer = store
        .prepare(
          "SELECT price,stock FROM offers WHERE seller='__store__' AND sku=?",
        )
        .get(sku);
      return {
        sku,
        name: p.name,
        price: Number(offer?.price ?? p.price),
        stock: Number(offer?.stock ?? 99),
        created: !!offer,
      };
    }),
    customers: customers.map((r) => ({
      activity: activity.get(String(r.email)) ?? { recent: 0, cancelled: 0 },
      email: String(r.email),
      verified: Boolean(r.verifiedAt),
      reason: String(r.reason ?? ""),
    })),
    sellers,
    cases,
    reviews,
    shipments,
    log,
    products: items.map((p, id) => ({ name: p.name, id, ...policy(id) })),
    pages: await publicPages(true),
    returns: Number(
      store.prepare("SELECT count(*) AS n FROM returns").get()?.n,
    ),
  };
}

export async function publicPages(all = false) {
  if (all) await requireAdmin();
  return db()
    .prepare("SELECT * FROM pages WHERE enabled=1 OR ?=1 ORDER BY slug")
    .all(all ? 1 : 0)
    .map((row) => ({
      slug: String(row.slug),
      title: String(row.title),
      body: String(row.body),
      enabled: Boolean(row.enabled),
    }));
}
export async function manageStore(action: string, data: FormData) {
  const actor = await requireAdmin();
  const field = (name: string) => String(data.get(name) ?? "").trim();
  const email = field("email"),
    note = field("note"),
    id = field("order"),
    sku = Number(field("sku")),
    status = field("status");
  if (note.length > 1000 || email === actor) return "Check your selection.";
  const store = db();
  if (action === "campaign") {
    const position = Number(field("position"));
    const label = field("label");
    const title = field("title");
    const body = field("body");
    const start = field("starts");
    const end = field("ends");
    const dates = [start, end].map((value) => {
      if (!value) return "";
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return null;
      const date = Date.parse(value + ":00+05:30");
      if (!Number.isFinite(date) ||
          new Date(date + 19800000).toISOString().slice(0,16) !== value)
        return null;
      return new Date(date).toISOString();
    });
    const [starts, ends] = dates;
    const choices = data.getAll("featured").map(String).filter(Boolean);
    const selection = [...new Set(choices.map(Number))];
    const catalog = catalogItems();
    if (
      ![1, 2, 3].includes(position) ||
      !label || label.length > 32 || !title || title.length > 55 ||
      !body || body.length > 100 ||
      starts === null || ends === null ||
      (ends && ends <= (starts || stamp()) && data.has("enabled")) ||
      (starts && ends && starts >= ends) ||
      !selection.length || choices.length !== selection.length || selection.length > 4 ||
      selection.some((sku) => !Number.isSafeInteger(sku) || sku < 0 ||
        !catalog[sku] || policy(sku).blocked)
    ) return "Choose distinct available products and check the campaign dates and text.";
    return transaction(() => {
      store.prepare("INSERT OR REPLACE INTO campaigns VALUES(?,?,?,?,?,?,?,?)")
        .run(position, label, title, body, JSON.stringify(selection), starts, ends, Number(data.has("enabled")));
      audit(actor, data.has("enabled") ? "Published campaign" : "Saved draft", title);
      return "";
    });
  }
  if (action === "commission") {
    const category = field("category");
    const bps = Number(field("bps"));
    if (
      !products.some((p) => p.category === category) ||
      !Number.isSafeInteger(bps) ||
      bps < 0 ||
      bps > 5000
    )
      return "Enter a commission between 0 and 5000 basis points.";
    return transaction(() => {
      store
        .prepare("INSERT OR REPLACE INTO feeRules VALUES (?,?)")
        .run(category, bps);
      audit(actor, "Commission " + bps + " bps", category);
      return "";
    });
  }
  if (action === "warehouse") {
    const stock = Number(field("stock")),
      price = Number(field("price"));
    if (
      !catalogItems()[sku] ||
      !Number.isInteger(stock) ||
      !Number.isInteger(price) ||
      stock < 0 ||
      stock > 100000 ||
      price < 1 ||
      price > 10000000
    )
      return "Check inventory.";
    return transaction(() => {
      const row = store
        .prepare("SELECT 1 FROM offers WHERE sku=? AND seller='__store__'")
        .get(sku);
      if (row) {
        if (
          !store
            .prepare(
              "UPDATE offers SET price=?,stock=? WHERE seller='__store__' AND sku=? AND stock=? AND price=?",
            )
            .run(
              price,
              stock,
              sku,
              Number(field("oldStock")),
              Number(field("oldPrice")),
            ).changes
        )
          return "Stock changed. Refresh the dashboard.";
      } else if (!products[sku] || field("oldStock") !== "new")
        return "Refresh store inventory.";
      else
        store
          .prepare("INSERT INTO offers VALUES ('__store__',?,?,?)")
          .run(sku, price, stock);
      audit(actor, "Store stock " + stock + " at " + price, String(sku));
      return "";
    });
  }
  if (action === "dispatch") {
    if (!moveParcel(id, Number(field("stage")), field("tracking"), "__store__"))
      return "Shipment changed. Refresh orders.";
    audit(actor, action, id);
    return "";
  }
  return transaction(() => {
    let subject = email || id || String(sku);
    if (action === "zone") {
      const prefix = field("prefix");
      if (!/^[1-9][0-9]{0,5}$/.test(prefix))
        return "Use 1 to 6 digits starting with a nonzero digit.";
      const [standard, threshold, express, days] = [
        "standard",
        "threshold",
        "express",
        "days",
      ].map((k) => Number(field(k)));
      if (
        ![standard, threshold, express, days].every(Number.isSafeInteger) ||
        standard < 0 ||
        standard > 50000 ||
        threshold < 0 ||
        threshold > 1000000 ||
        express < -1 ||
        express > 50000 ||
        days < 1 ||
        days > 60
      )
        return "Check the rate and delivery days.";
      if (status === "Remove rule")
        store.prepare("DELETE FROM zones WHERE prefix=?").run(prefix);
      else
        store
          .prepare("INSERT OR REPLACE INTO zones VALUES (?,?,?,?,?,?)")
          .run(
            prefix,
            standard,
            threshold,
            express,
            days,
            Number(data.has("enabled")),
          );
      subject = prefix;
    } else if (action === "seller") {
      if (
        !["Approved", "Suspended", "Changes required"].includes(status) ||
        (!note && status !== "Approved") ||
        !store
          .prepare(
            "UPDATE merchants SET state=?,note=?,updated=? WHERE email=? AND state=?",
          )
          .run(status, note, stamp(), email, field("previous")).changes
      )
        return "Enter feedback and refresh the seller status.";
    } else if (action === "access") {
      if (
        !store.prepare("SELECT 1 FROM customers WHERE email=?").get(email) ||
        store.prepare("SELECT 1 FROM reviewers WHERE email=?").get(email)
      )
        return "Reviewer accounts are managed separately.";
      if (status === "Restrict" && note) {
        store
          .prepare("INSERT OR REPLACE INTO restrictions VALUES (?,?)")
          .run(email, note);
        store.prepare("DELETE FROM sessions WHERE email=?").run(email);
      } else if (status === "Restore")
        store.prepare("DELETE FROM restrictions WHERE email=?").run(email);
      else return "Provide a reason.";
    } else if (action === "policy") {
      const days = Number(field("days"));
      if (
        !Number.isInteger(days) ||
        days < 0 ||
        days > 90 ||
        !catalogItems()[sku]
      )
        return "Choose a valid product and 0 to 90 days.";
      store
        .prepare("INSERT OR REPLACE INTO policies VALUES(?,?,?,?)")
        .run(sku, days, Number(data.has("blocked")), note);
    } else if (action === "review") {
      const row = store.prepare("SELECT * FROM reviews WHERE rowid=?").get(sku);
      if (!row) return "Review unavailable.";
      if (status === "Hide" && note)
        store
          .prepare("INSERT OR REPLACE INTO hiddenReviews VALUES(?,?,?)")
          .run(row.orderId, row.sku, note);
      else if (status === "Restore")
        store
          .prepare("DELETE FROM hiddenReviews WHERE orderId=? AND sku=?")
          .run(row.orderId, row.sku);
      else return "Provide a moderation reason.";
    } else if (action === "page") {
      const slug = field("slug"),
        title = field("title");
      if (
        ![
          "announcement",
          "FAQ",
          "Returns policy",
          "Shipping policy",
          "Privacy",
        ].includes(slug) ||
        !title ||
        title.length > 100 ||
        !note
      )
        return "Check your content.";
      store
        .prepare("INSERT OR REPLACE INTO pages VALUES(?,?,?,?)")
        .run(slug, title, note, Number(data.has("enabled")));
      subject = slug;
    } else if (action === "dispute") {
      const row = store
        .prepare(
          "SELECT a.seller,o.guest,r.status FROM allocations a JOIN orders o ON o.id=a.orderId JOIN returns r USING(orderId,sku) JOIN disputes d USING(orderId,sku) WHERE a.orderId=? AND a.sku=? AND d.status='Open'",
        )
        .get(id, sku);
      if (
        !row ||
        row.seller === actor ||
        row.guest === "customer:" + actor ||
        !note ||
        !["Resolve", "Authorize return"].includes(status)
      )
        return "Check decision and reason.";
      if (
        status === "Authorize return" &&
        !store
          .prepare(
            "UPDATE returns SET status='Approved' WHERE orderId=? AND sku=? AND status IN ('Requested','Declined')",
          )
          .run(id, sku).changes
      )
        return "Return already processed.";
      store
        .prepare(
          "UPDATE disputes SET status='Resolved',note=? WHERE orderId=? AND sku=?",
        )
        .run(note, id, sku);
      notifyBuyer(id, "Dispute resolved: " + note);
      store
        .prepare(
          "INSERT INTO sellerAlerts(seller,orderId,event,created) VALUES(?,?,?,?)",
        )
        .run(row.seller, id, "Dispute resolved", stamp());
    } else return "Unknown operation.";
    audit(actor, action + " " + status, subject);
    return "";
  });
}

function commission(category: string) {
  return Number(
    db().prepare("SELECT bps FROM feeRules WHERE category=?").get(category)
      ?.bps ?? 0,
  );
}
function accounting(seller = "") {
  const result = new Map<
    string,
    {
      seller: string;
      available: number;
      pending: number;
      fee: number;
      missing: number;
    }
  >();
  const rows = db()
    .prepare(
      `SELECT a.seller,a.units,p.price,f.bps,coalesce(t.stage,0) AS stage,t.orderId,r.status,v.progress,json_extract(o.summary,'$.cancelledAt') AS cancelled,
 (SELECT recorded FROM shipmentEvents WHERE orderId=a.orderId AND seller=a.seller AND stage=3) AS delivered,
 a.sku,o.summary
 FROM allocations a JOIN orders o ON o.id=a.orderId
 LEFT JOIN salePrices p USING(orderId,sku)
 LEFT JOIN feeSnapshot f USING(orderId,sku)
 LEFT JOIN fulfillment t USING(orderId,seller)
 LEFT JOIN returns r USING(orderId,sku)
 LEFT JOIN resolutions v USING(orderId,sku)
 WHERE (?='' OR a.seller=?) AND a.seller!='__store__'`,
    )
    .all(seller, seller);
  for (const row of rows) {
    const key = String(row.seller);
    const line = result.get(key) ?? {
      seller: key,
      available: 0,
      pending: 0,
      fee: 0,
      missing: 0,
    };
    result.set(key, line);
    if (row.cancelled || row.status === "Received") continue;
    if (row.price === null) {
      line.missing++;
      continue;
    }
    const gross = Number(row.units) * Number(row.price);
    const fee = Math.round((gross * Number(row.bps ?? 0)) / 10000);
    const order = JSON.parse(String(row.summary)) as Receipt;
    const days =
      order.lines?.find((item) => item.sku === row.sku)?.returnDays ?? 7;
    const date = Date.parse(String(row.delivered));
    const held =
      row.stage !== 3 ||
      !Number.isFinite(date) ||
      Date.now() < date + days * 86400000 ||
      ["Requested", "Approved"].includes(String(row.status));
    line.fee += fee;
    if (held) line.pending += gross - fee;
    else line.available += gross - fee;
  }
  return [...result.values()];
}
export async function sellerStatement() {
  const email = await sellerEmail();
  if (!email) throw Error("Seller access required");
  return (
    accounting(email)[0] ?? {
      seller: email,
      available: 0,
      pending: 0,
      fee: 0,
      missing: 0,
    }
  );
}

export async function courierEvent(
  auth: string,
  eventId: string,
  reference: string,
  status: string,
) {
  const error = carrierAuth(auth, process.env.VISTORA_TRACKING_TOKEN);
  if (error) return error;
  if (
    typeof eventId !== "string" ||
    typeof reference !== "string" ||
    typeof status !== "string" ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(eventId) ||
    !reference ||
    reference.length > 80 ||
    ![
      "Out for delivery",
      "Delivery failed",
      "Retry scheduled",
      "Delivered",
    ].includes(status)
  )
    return 400;
  return transaction(() => {
    const seen = db()
      .prepare("SELECT * FROM courierMessages WHERE eventId=?")
      .get(eventId);
    if (seen)
      return seen.reference === reference && seen.status === status ? 200 : 409;
    const parcelRow = db()
      .prepare("SELECT orderId,seller,step FROM logistics WHERE reference=?")
      .get(reference);
    if (!parcelRow) return 404;
    const { orderId, seller, step } = parcelRow;
    const ok =
      status === "Delivered"
        ? step === "Out for delivery" &&
          moveParcel(String(orderId), 2, "", String(seller))
        : updateStep(String(orderId), status, String(seller));
    if (!ok) return 409;
    db()
      .prepare("INSERT INTO courierMessages VALUES(?,?,?,?)")
      .run(eventId, reference, status, stamp());
    return 200;
  });
}

function carrierAuth(auth: string, secret: string | undefined) {

  if (!secret || secret.length < 32) return 503;
  if (
    typeof auth !== "string" ||
    auth.length > 512 ||
    !timingSafeEqual(
      createHash("sha256").update(auth).digest(),
      createHash("sha256")
        .update("Bearer " + secret)
        .digest(),
    )
  )
    return 401;
  return 0;
}

export async function pickupRequests(auth: string, after: number) {
  if (!pickupEnabled()) return { status: 503, jobs: [] };
  const error = carrierAuth(auth, process.env.VISTORA_PICKUP_TOKEN);
  if (error) return { status: error, jobs: [] };
  if (!Number.isSafeInteger(after) || after < 0) return { status: 400, jobs: [] };
  const rows = db()
    .prepare(
      `SELECT j.revision,j.reference,j.action,l.slot,l.weight,o.address,
 m.shop,m.contact,m.pickup,m.pin,l.seller
 FROM pickupJobs j LEFT JOIN logistics l USING(reference)
 LEFT JOIN orders o ON o.id=l.orderId LEFT JOIN merchants m ON m.email=l.seller
 WHERE j.accepted=0 AND j.revision>? ORDER BY j.revision LIMIT 25`,
    )
    .all(after);
  const jobs = rows.map((row) => {
    const job = {
      revision: Number(row.revision),
      reference: String(row.reference),
      action: String(row.action),
    };
    if (job.action === "cancel") return job;
    const [name, phone, street, city, state, pin] = JSON.parse(String(row.address));
    return {
      ...job,
      slot: String(row.slot),
      timeZone: "Asia/Kolkata",
      weightGrams: Number(row.weight),
      origin: row.pickup
        ? { shop: row.shop, contact: row.contact, street: row.pickup, pin: row.pin }
        : { locationId: createHash("sha256").update(String(row.seller)).digest("hex") },
      destination: { name, phone, street, city, state, pin },
    };
  });
  return { status: 200, jobs };
}

export async function confirmPickup(
  auth: string,
  revision: number,
  reference: string,
  carrier: string,
  waybill: string,
) {
  if (!pickupEnabled()) return 503;
  const error = carrierAuth(auth, process.env.VISTORA_PICKUP_TOKEN);
  if (error) return error;
  if (
    !Number.isSafeInteger(revision) || revision < 1 ||
    typeof reference !== "string" || reference.length > 80 ||
    typeof carrier !== "string" || typeof waybill !== "string" ||
    carrier.length > 60 || waybill.length > 80
  ) return 400;
  return transaction(() => {
    const job = db().prepare("SELECT * FROM pickupJobs WHERE reference=?").get(reference);
    if (!job) return 404;
    if (job.revision !== revision) return 409;
    if (job.action === "book" &&
      (!carrier.trim() || !/^[a-zA-Z0-9._-]{1,80}$/.test(waybill))) return 400;
    if (job.action === "cancel" && (carrier || waybill)) return 400;
    if (job.accepted)
      return job.carrier === carrier && job.waybill === waybill ? 200 : 409;
    if (job.action === "book") {
      const parcel = db().prepare("SELECT orderId,seller FROM logistics WHERE reference=?").get(reference);
      if (!parcel) return 409;
      db().prepare("UPDATE logistics SET carrier=?,updated=? WHERE reference=?")
        .run(carrier, stamp(), reference);
      scan(String(parcel.orderId), String(parcel.seller), "Pickup confirmed by " + carrier + " · " + waybill);
    }
    db().prepare("UPDATE pickupJobs SET accepted=1,carrier=?,waybill=?,updated=? WHERE revision=?")
      .run(carrier, waybill, stamp(), revision);
    return 200;
  });
}
