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

const at = (page: Page, time: number) =>
  page.locator("audio").evaluate((audio: HTMLAudioElement, seconds) => {
    audio.currentTime = seconds;
  }, time);

const entry = async (page: Page) => {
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
  await at(page, 1);
  await page.keyboard.press("Space");
  await at(page, 3);
  await page.keyboard.press("Space");
  await page.locator("li").first().focus();
  await page.keyboard.press("Enter");
});

test("loops the selected line", async ({ page }) => {
  await at(page, 3.2);
  await page.keyboard.press("Space");
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a: HTMLAudioElement) => a.currentTime),
    )
    .toBeLessThan(3);
});

test("plays the line at a slower speed", async ({ page }) => {
  await page.getByLabel("Speed").selectOption("0.5");
  await expect(page.locator("audio")).toHaveJSProperty("playbackRate", 0.5);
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

test("draws the waveform of the line with word boundaries", async ({
  page,
}) => {
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-boundaries",
    "1,1.8",
  );
});
