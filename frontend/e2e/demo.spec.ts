import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("solves, recovers from an error, and verifies the sealed report", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.getByLabel("Your name").fill("Playwright Student");
  await page.getByLabel("Your name").press("Enter");
  await page.getByRole("button", { name: /Start speaking/ }).click();
  await page.getByRole("button", { name: /Two-step equation/ }).click();

  const typeStep = async (text: string) => {
    const input = page.getByLabel("Type instead");
    if (!await input.isVisible()) await page.getByRole("button", { name: /Type instead/ }).click();
    await input.fill(text);
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByRole("button", { name: /Yes, correct/ }).click();
  };

  await typeStep("irandu pakkamum naalu kazhikka");
  await expect(page.getByRole("math", { name: "2x equals 6" }).first()).toBeVisible();
  await typeStep("x equals six");
  await expect(page.getByText(/Not equivalent/).first()).toBeVisible();
  await typeStep("x equals three");
  await page.getByRole("button", { name: /Finish and submit/ }).click();
  await page.getByRole("link", { name: /View report/ }).click();
  await expect(page.getByRole("heading", { name: "Report integrity" })).toBeVisible();
  await expect(page.getByRole("img", { name: /QR code linking/ })).toBeVisible();

  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("demo-report.png"), fullPage: true });

  await page.getByRole("link", { name: /QR code linking/ }).click();
  await expect(page.getByRole("heading", { name: "Report tamper check" })).toBeVisible();
  await expect(page.getByText(/Verified:/)).toBeVisible();
});

test("accepts a saved audio recording when live microphone input is unavailable", async ({ page }) => {
  const created = await page.request.post("/api/sessions", { data: { student_name: "Audio Fallback Student", language: "en" } });
  const sessionId = (await created.json()).session.id as string;
  await page.route("**/api/transcribe", (route) => route.fulfill({
    json: { text: "two x plus four equals ten", engine: "playwright-mock", confidence: 0.99 },
  }));
  await page.goto(`/#/solve/${sessionId}`);
  await page.getByLabel("Use saved audio (server transcription)").setInputFiles({
    name: "practice.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from("test audio"),
  });
  await expect(page.getByRole("button", { name: /Yes, correct/ })).toBeVisible();
  await expect(page.getByRole("math", { name: "2x plus 4 equals 10" })).toBeVisible();
});

test("discloses a math-valid ASR alternative before confirmation", async ({ page }) => {
  const created = await page.request.post("/api/sessions", { data: { problem_id: "p1" } });
  const sessionId = (await created.json()).session.id as string;
  const operation = await page.request.post(`/api/sessions/${sessionId}/utterance`, {
    data: { text: "subtract four from both sides" },
  });
  expect(operation.ok()).toBeTruthy();
  await page.request.post(`/api/sessions/${sessionId}/confirm`, {
    data: { decision: "yes" },
  });
  const repair = await page.request.post(`/api/sessions/${sessionId}/utterance`, {
    data: { text: "x equals six", alternatives: ["x equals six", "x equals three"] },
  });
  expect(repair.ok()).toBeTruthy();

  await page.goto(`/#/solve/${sessionId}`);
  await expect(page.getByText(/selected the reading that makes a valid next step/)).toBeVisible();
  await expect(page.getByText(/x equals six/).first()).toBeVisible();
  await expect(page.getByRole("math", { name: /x equals 3/ })).toBeVisible();
});

test("keeps dataset recording disabled by default", async ({ page }) => {
  await page.goto("/#/dataset");
  await expect(page.getByRole("heading", { name: "Speech dataset recorder" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recording is off" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Record prompt" })).toHaveCount(0);
});

test("replays offline mutations once, retaining the item after a mid-queue failure", async ({ page }) => {
  const created = await page.request.post("/api/sessions", { data: { problem_id: "p1" } });
  const sessionId = (await created.json()).session.id as string;
  const ids = ["offline-utterance-e2e", "offline-confirm-e2e"];
  const queue = [
    { id: ids[0], path: `/api/sessions/${sessionId}/utterance`, body: { text: "subtract four from both sides", language: "en", source: "typed" }, sessionId, createdAt: Date.now() },
    { id: ids[1], path: `/api/sessions/${sessionId}/confirm`, body: { decision: "yes" }, sessionId, createdAt: Date.now() },
  ];
  let utteranceAttempts = 0;
  let confirmationAttempts = 0;
  await page.route(`**/api/sessions/${sessionId}/utterance`, async (route) => {
    utteranceAttempts += 1;
    const response = await route.fetch();
    if (utteranceAttempts === 1) await route.fulfill({ response, status: 503 });
    else await route.fulfill({ response });
  });
  await page.route(`**/api/sessions/${sessionId}/confirm`, async (route) => {
    confirmationAttempts += 1;
    if (confirmationAttempts === 1) await route.fulfill({ status: 503, body: "temporary sync failure" });
    else await route.continue();
  });
  await page.addInitScript((items) => {
    localStorage.setItem("gv.mutation-outbox.v1", JSON.stringify(items));
  }, queue);
  await page.goto("/#/settings");

  await expect.poll(() => utteranceAttempts).toBe(1);
  await expect(page.getByRole("alert").filter({ hasText: /could not sync/ }).first()).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => confirmationAttempts).toBe(1);
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("gv.mutation-outbox.v1") ?? "[]").length))
    .toBe(1);

  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem("gv.mutation-outbox.v1") ?? "[]").length))
    .toBe(0);
  expect(utteranceAttempts).toBe(2);
  const session = await (await page.request.get(`/api/sessions/${sessionId}`)).json();
  expect(session.steps).toHaveLength(2);
  expect(session.chain.at(-1).expression_display).toBe("2x = 6");
});
