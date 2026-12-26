import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";

const [action, account] = process.argv.slice(2);
const email = account?.trim().toLowerCase();
if (!email || !["grant", "revoke"].includes(action))
  throw Error("Usage: node reviewer.mjs grant|revoke account@email");
const path =
  process.env.VISTORA_TEST === "1" && process.env.VISTORA_RUN
    ? ".data/test-" + process.env.VISTORA_RUN + ".sqlite"
    : (process.env.VISTORA_DATA_DIR||".data")+"/store.sqlite";
if (!existsSync(path))
  throw Error("Start the storefront and register the reviewer first.");
const store = new DatabaseSync(path);
try {
  store.exec("BEGIN IMMEDIATE");
  if (!store.prepare("SELECT 1 FROM customers WHERE email=?").get(email))
    throw Error("Account not found");
  if (
    action === "grant" &&
    !store.prepare("SELECT 1 FROM verified WHERE email=?").get(email)
  )
    throw Error("Verify this email before granting reviewer access.");
  if (action === "grant")
    store.prepare("INSERT OR IGNORE INTO reviewers VALUES (?)").run(email);
  else store.prepare("DELETE FROM reviewers WHERE email=?").run(email);
  store.prepare("DELETE FROM sessions WHERE email=?").run(email);
  store.exec("COMMIT");
  console.log("Reviewer access updated. Sign in again.");
} finally {
  store.close();
}
