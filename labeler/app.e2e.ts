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

async function open(page: Page) {
  await page.route(`${URL_}**`, (route) =>
    route.request().url().endsWith("app.js")
      ? route.fulfill({ contentType: "text/javascript", body: script })
      : route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto(URL_);
}

async function loadAudio(page: Page) {
  await page.getByLabel("Audio").setInputFiles({
    name: "a.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(generateAudio({ durationSec: 10 })),
  });
}

async function load(page: Page) {
  await open(page);
  await page.getByLabel("Text").setInputFiles({
    name: "t.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>Конда́к 1</p><p>Аллилу́иа.</p><p>Ами́нь.</p>"),
  });
  await loadAudio(page);
  await expect(page.locator("li")).toHaveCount(3);
}

async function markAt(page: Page, time: number) {
  await page.locator("audio").evaluate((audio: HTMLAudioElement, at) => {
    audio.currentTime = at;
  }, time);
  await page.keyboard.press("Space");
}

async function exported(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  return readFileSync(await (await download).path(), "utf8");
}

const starts = async (page: Page) =>
  parseTimings(await exported(page)).timeline.map((entry) => entry.start);

const next = (page: Page) => page.locator('li[aria-current="true"]');

test("labels synthetic audio with keystrokes and exports the expected JSON", async ({
  page,
}) => {
  await load(page);
  await page.keyboard.press("KeyS");
  await markAt(page, 1);
  await markAt(page, 4);
  expect(await starts(page)).toEqual([1, 4]);
});

test("loads an audio file and a text file", async ({ page }) => {
  await load(page);
  await expect(page.locator("audio")).toHaveJSProperty("duration", 10);
});

test("lists the text blocks and highlights the next one to mark", async ({
  page,
}) => {
  await load(page);
  await expect(next(page)).toContainText("Конда́к 1");
  await markAt(page, 1);
  await expect(next(page)).toContainText("Аллилу́иа.");
});

test("returns to an earlier block on click", async ({ page }) => {
  await load(page);
  await markAt(page, 1);
  await page.locator("li").first().click();
  await expect(next(page)).toContainText("Конда́к 1");
});

test("undoes and redoes with keyboard shortcuts", async ({ page }) => {
  await load(page);
  await markAt(page, 1);
  await page.keyboard.press("Control+KeyZ");
  expect(await starts(page)).toEqual([]);
  await page.keyboard.press("Control+Shift+KeyZ");
  expect(await starts(page)).toEqual([1]);
});

test("restores the work after a reload", async ({ page }) => {
  await load(page);
  await markAt(page, 1);
  await page.reload();
  await loadAudio(page);
  await expect(next(page)).toContainText("Аллилу́иа.");
  expect(await starts(page)).toEqual([1]);
});

test("imports exported JSON and continues labeling", async ({ page }) => {
  await load(page);
  await markAt(page, 1);
  const json = await exported(page);
  await page.keyboard.press("Control+KeyZ");
  await page.getByLabel("Import").setInputFiles({
    name: "t.json",
    mimeType: "application/json",
    buffer: Buffer.from(json),
  });
  await expect(next(page)).toContainText("Аллилу́иа.");
  await markAt(page, 4);
  expect(await starts(page)).toEqual([1, 4]);
});

const box = (page: Page, line: number) => page.getByRole("checkbox").nth(line);

test("shows the selector next to each line", async ({ page }) => {
  await load(page);
  await expect(page.locator("li button").first()).toHaveText("p");
});

test("colors lines by selector", async ({ page }) => {
  await load(page);
  await expect(page.locator("li").first()).toHaveAttribute("data-color", "0");
});

test("selects all lines with the same selector", async ({ page }) => {
  await load(page);
  await page.locator("li button").first().click();
  await expect(page.locator("li input:checked")).toHaveCount(3);
});

test("selects a range with shift-click", async ({ page }) => {
  await load(page);
  await box(page, 0).click();
  await box(page, 2).click({ modifiers: ["Shift"] });
  await expect(page.locator("li input:checked")).toHaveCount(3);
});

test("skips and unskips the selected lines", async ({ page }) => {
  await load(page);
  await box(page, 0).click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(next(page)).toContainText("Аллилу́иа.");
  await box(page, 0).click();
  await page.getByRole("button", { name: "Unskip" }).click();
  await expect(page.locator("li.skipped")).toHaveCount(0);
});

test("keeps skipped lines after a reload", async ({ page }) => {
  await load(page);
  await box(page, 1).click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.reload();
  await loadAudio(page);
  await expect(page.locator("li.skipped")).toContainText("Аллилу́иа.");
});
