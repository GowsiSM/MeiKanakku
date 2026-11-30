import { expect, test } from "@playwright/test";

const SILENT_WAV_B64 = "UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=";
const TAMIL_HINT = "இந்தப் படி சமமானதல்ல. ஒரு பக்கம் மட்டுமே செய்யப்பட்டுள்ளது.";

test("wrong step renders translated Tamil hint and audio element via mocked Sarvam endpoint", async ({ page }) => {
  await page.route("**/api/feedback-audio", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        translated_text: TAMIL_HINT,
        audio_base64: SILENT_WAV_B64,
        mime: "audio/wav",
        cached: false,
        reason: null,
      }),
    });
  });

  await page.goto("/#/solve");
  await page.getByRole("button", { name: /Two-step equation/i }).click();
  await expect(page.getByText("2x + 4 = 10")).toBeVisible();

  // Open typed fallback and submit a wrong step
  await page.getByRole("button", { name: /Type instead/i }).click();
  await page.getByLabel(/Type instead/i).fill("x equals six");
  await page.getByRole("button", { name: /^Send$/i }).click();

  // Confirm what was understood
  await expect(page.getByText("x = 6")).toBeVisible();
  await page.getByRole("button", { name: /Yes, correct/i }).click();

  // Translated Tamil hint appears visibly in #main AND in the assertive live-region alert
  await expect(page.locator("#main").getByText(TAMIL_HINT)).toBeVisible();
  await expect(page.locator('[role="alert"][aria-live="assertive"]')).toHaveText(TAMIL_HINT);
  await expect(page.getByRole("button", { name: /Play explanation/i })).toBeVisible();
  const audio = page.locator("audio");
  await expect(audio).toBeAttached();
  await expect(audio).toHaveAttribute("src", `data:audio/wav;base64,${SILENT_WAV_B64}`);
});
