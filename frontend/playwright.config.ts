import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const venvUvicorn = path.resolve("../backend/.venv/bin/uvicorn");
const backendCmd = fs.existsSync(venvUvicorn)
  ? `${venvUvicorn} app.main:app --port 8000`
  : "python3 -m uvicorn app.main:app --port 8000";

const cachedChrome = "/home/cypher/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const systemChrome = "/usr/bin/google-chrome";
const executablePath = fs.existsSync(systemChrome)
  ? systemChrome
  : fs.existsSync(cachedChrome)
    ? cachedChrome
    : undefined;

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.pw\.ts/,
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:5173",
    headless: true,
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: [
    {
      command: backendCmd,
      cwd: "../backend",
      env: { ...process.env, DATABASE_PATH: ":memory:", ASR_ENGINE: "mock" },
      url: "http://127.0.0.1:8000/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
    {
      command: "npm run dev -- --port 5173 --host 127.0.0.1",
      cwd: ".",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
  ],
});
