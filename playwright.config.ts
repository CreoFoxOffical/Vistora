process.env.VISTORA_RUN ??= String(process.pid);
import { defineConfig } from "@playwright/test";
export default defineConfig({
  use: { baseURL: "http://localhost:3142", channel: "msedge" },
  webServer: {
    command: "npm run start -- -p 3142",
    url: "http://localhost:3142",
    env: {
      VISTORA_TEST: "1",
      VISTORA_RUN: process.env.VISTORA_RUN ?? "",
      VISTORA_SELLERS: "seller@example.com,second@example.com",
    },
  },
});
