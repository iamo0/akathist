import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

import { generateAudio } from "../core/synthetic-audio";
import { parseTimings } from "../core/timings";

const URL_ = "http://labeler.test/";
const script = execFileSync(
  "bun",
  ["build", "labeler/app.ts", "--target=browser"],
  { encoding: "utf8" },
);
const html = readFileSync("labeler/index.html", "utf8").replace(
  "./app.ts",
  "/app.js",
);

const at = (page: Page, time: number, selector = "#precise-audio") =>
  page.locator(selector).evaluate((audio: HTMLAudioElement, seconds) => {
    audio.currentTime = seconds;
  }, time);

const currentTime = (page: Page) =>
  page
    .locator("#precise-audio")
    .evaluate((audio: HTMLAudioElement) => audio.currentTime);

const entry = async (page: Page) => {
  if (await page.locator("#precise").isVisible()) {
    await page.getByRole("button", { name: /Close/ }).click();
  }
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const path = await (await download).path();
  return parseTimings(readFileSync(path, "utf8")).timeline[0];
};

const word = (page: Page, name: string) =>
  page.locator("#words").getByRole("button", { name });

test.beforeEach(async ({ page }) => {
  await page.route(`${URL_}**`, (route) =>
    route.request().url().endsWith("app.js")
      ? route.fulfill({ contentType: "text/javascript", body: script })
      : route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto(URL_);
  await page.getByLabel("Text").setInputFiles({
    name: "t.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>Ра́дуйся, Неве́сто</p><p>Аллилу́иа.</p>"),
  });
  await page.getByLabel("Audio").setInputFiles({
    name: "a.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(generateAudio({ durationSec: 10 })),
  });
  await expect(page.getByRole("button", { name: "Mark start" })).toBeEnabled();
  await page.locator("#rough-audio").evaluate((audio: HTMLAudioElement) => {
    audio.currentTime = 1;
  });
  await page.keyboard.press("Space");
  await page.locator("#rough-audio").evaluate((audio: HTMLAudioElement) => {
    audio.currentTime = 3;
  });
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Precise line 1" }).click();
  await expect(page.locator("#precise")).toBeVisible();
});

test("opens precise editing from a visible row button", async ({ page }) => {
  await expect(page.locator("li").first().locator("#precise")).toBeVisible();
});

test("places the precise editor inside the selected row", async ({ page }) => {
  await expect(page.locator("li").first().locator("#precise")).toBeVisible();
});

test("uses a separate player and disables rough controls", async ({ page }) => {
  await expect(page.locator("#rough-audio")).toHaveJSProperty(
    "controls",
    false,
  );
  await expect(page.locator("#precise-audio")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark start" })).toBeDisabled();
  await expect(page.locator("#rough-audio")).toHaveJSProperty(
    "controls",
    false,
  );
  await page.getByRole("button", { name: /Close/ }).click();
  await expect(page.getByRole("button", { name: "Mark start" })).toBeEnabled();
  await expect(page.locator("#rough-audio")).toHaveJSProperty("controls", true);
});

test("shows shortcuts on precise controls", async ({ page }) => {
  await expect(page.getByRole("button", { name: /Word start/ })).toContainText(
    "[",
  );
  await expect(page.getByRole("button", { name: /Word end/ })).toContainText(
    "]",
  );
  await expect(page.getByRole("button", { name: /Disputed/ })).toContainText(
    "D",
  );
  await expect(page.locator("#word-play")).toContainText("Space");
  await expect(page.getByRole("button", { name: /Close/ })).toContainText(
    "Esc",
  );
});

test("loops only the selected line", async ({ page }) => {
  await at(page, 3.2);
  await expect.poll(() => currentTime(page)).toBeLessThan(3);
  await expect(page.locator("canvas")).toHaveAttribute("data-range", "1,3");
});

test("plays the selected line at 0.25 speed", async ({ page }) => {
  await page.getByLabel("Speed").selectOption("0.25");
  await expect(page.locator("#precise-audio")).toHaveJSProperty(
    "playbackRate",
    0.25,
  );
});

test("sets the start and end of the selected word at the playhead", async ({
  page,
}) => {
  await at(page, 1.2);
  await page.keyboard.press("BracketLeft");
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  expect((await entry(page))?.words?.[0]).toEqual({ start: 1.2, end: 1.8 });
});

test("moves to the next word after setting an end", async ({ page }) => {
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  await expect(word(page, "Неве́сто")).toHaveAttribute("aria-pressed", "true");
});

test("distinguishes timed and untimed tokens", async ({ page }) => {
  await expect(word(page, "Ра́дуйся")).toHaveClass(/untimed/);
  await at(page, 1.2);
  await page.keyboard.press("BracketLeft");
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  await expect(word(page, "Ра́дуйся")).toHaveClass(/timed/);
  await expect(word(page, "Неве́сто")).toHaveClass(/untimed/);
});

test("marks the selected word as disputed", async ({ page }) => {
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  await word(page, "Ра́дуйся").click();
  await page.keyboard.press("KeyD");
  expect((await entry(page))?.words?.[0]?.disputed).toBe(true);
});

test("sets the segment type of the selected line", async ({ page }) => {
  await page.getByLabel("Segment").selectOption("chanting-reverb");
  expect((await entry(page))?.segment).toBe("chanting-reverb");
});

test("draws only the selected line waveform with word boundaries", async ({
  page,
}) => {
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-boundaries",
    "1,1.8",
  );
  await expect(page.locator("canvas")).toHaveAttribute("data-range", "1,3");
});
