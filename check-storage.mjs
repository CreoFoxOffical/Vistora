import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import sharp from "sharp";

const dir = mkdtempSync(join(tmpdir(), "market-storage-"));
const path = join(dir, "store.sqlite");
const portProbe = createServer();
portProbe.listen(0, "127.0.0.1");
await once(portProbe, "listening");
const { port } = portProbe.address();
portProbe.close();
await once(portProbe, "close");
const url = "http://127.0.0.1:" + port + "/listing/7741";
async function check(fresh) {
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        VISTORA_TEST: "0",
        VISTORA_DATA_DIR: dir,
        NODE_ENV: "production",
      },
    },
  );
  try {
    let response;
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null)
        throw Error("Server stopped before accepting requests");
      try {
        response = await fetch(url);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    assert.equal(response?.status, fresh ? 404 : 200);
    if (!fresh)
      assert.equal(response.headers.get("content-type"), "image/webp");
    await response.arrayBuffer();
  } finally {
    if (server.exitCode === null) {
      server.kill();
      await once(server, "exit");
    }
  }
}
try {
  await check(true);
  assert(existsSync(path));
  const db = new DatabaseSync(path);
  const image = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "white" },
  })
    .webp()
    .toBuffer();
  db.prepare("INSERT INTO listings VALUES(?,?,?,?,?,?)").run(
    7741,
    "test@example.com",
    "Sample",
    "Example",
    "Storage test",
    image,
  );
  db.close();
  await check(false);
  console.log("Storage and image restart check passed.");
} finally {
  rmSync(dir, { force: true, recursive: true, maxRetries: 3 });
}
