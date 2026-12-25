import { defineConfig } from "@playwright/test";
export default defineConfig({
  use: { baseURL: "http://localhost:3142", channel: "msedge" },
  webServer: {
    command: "npm run start -- -p 3142",
    url: "http://localhost:3142",
    env: {
      VISTORA_TEST: "1",
      VISTORA_REVIEW_KEY: "local-test-review-key-only",
      VISTORA_SELLERS: "seller@example.com",
    },
  },
});
