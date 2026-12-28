import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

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
  await expect(page.getByRole("button", { name: "Mark start" })).toBeEnabled();
}

async function markAt(page: Page, time: number) {
  await page.locator("#rough-audio").evaluate((audio: HTMLAudioElement, at) => {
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
  await expect(page.locator("#rough-audio")).toHaveJSProperty("duration", 10);
});

test("focuses the first line when text is loaded", async ({ page }) => {
  await open(page);
  await page.getByLabel("Text").setInputFiles({
    name: "t.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>Конда́к 1</p><p>Аллилу́иа.</p>"),
  });
  await expect(page.locator("li").first()).toBeFocused();
});

test("S toggles the checkbox of the focused line without moving focus", async ({
  page,
}) => {
  await load(page);
  const first = page.locator("li").first();
  await expect(first).toBeFocused();
  await page.keyboard.press("KeyS");
  await expect(box(page, 0)).toBeChecked();
  await expect(first).toBeFocused();
  await page.keyboard.press("KeyS");
  await expect(box(page, 0)).not.toBeChecked();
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

test("starts a fresh session after a reload", async ({ page }) => {
  await load(page);
  await markAt(page, 1);
  await page.reload();
  await page.getByLabel("Text").setInputFiles({
    name: "t.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>Конда́к 1</p><p>Аллилу́иа.</p><p>Ами́нь.</p>"),
  });
  await loadAudio(page);
  await expect(page.locator("li")).toHaveCount(3);
  expect(await starts(page)).toEqual([]);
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

test("import focuses the last possible line when every line is marked", async ({
  page,
}) => {
  await load(page);
  await markAt(page, 1);
  await markAt(page, 4);
  await markAt(page, 8);
  const json = await exported(page);
  await page.getByLabel("Import").setInputFiles({
    name: "t.json",
    mimeType: "application/json",
    buffer: Buffer.from(json),
  });
  await expect(next(page)).toContainText("Ами́нь.");
});

const box = (page: Page, line: number) => page.getByRole("checkbox").nth(line);

test("shows the selector next to each line", async ({ page }) => {
  await load(page);
  await expect(page.locator("li button").first()).toHaveText("p");
});

test("keeps the audio player above the list while scrolling", async ({
  page,
}) => {
  await load(page);
  await page.locator("ol").evaluate((list) => {
    const first = list.querySelector("li");
    if (!first) throw new Error("No list items");
    for (let i = 0; i < 40; i += 1) {
      list.append(first.cloneNode(true));
    }
  });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const audio = await page.locator("#rough-audio").boundingBox();
  if (!audio) throw new Error("Audio player is not visible");
  const target = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.tagName,
    { x: audio.x + audio.width / 2, y: audio.y + audio.height / 2 },
  );
  expect(target).toBe("AUDIO");
});

test("shows and updates the timeline in each line", async ({ page }) => {
  await load(page);
  const first = page.locator("li").nth(0);
  await expect(first).not.toContainText("—");
  await markAt(page, 1);
  await expect(first).toContainText("00:01 – 00:10");
  await markAt(page, 4);
  await expect(first).toContainText("00:01 – 00:04");
  await expect(page.locator("li").nth(1)).toContainText("00:04 – 00:10");
});

test("removes timing from the selected line", async ({ page }) => {
  await load(page);
  await markAt(page, 1);
  await markAt(page, 4);
  await box(page, 0).click();
  await page.getByRole("button", { name: "Remove timing" }).click();
  expect(await starts(page)).toEqual([4]);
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

test("deselects all lines when clicking the selected selector again", async ({
  page,
}) => {
  await load(page);
  const selector = page.locator("li button").first();
  await selector.click();
  await expect(page.locator("li input:checked")).toHaveCount(3);
  await selector.click();
  await expect(page.locator("li input:checked")).toHaveCount(0);
});

test("selects a range with shift-click", async ({ page }) => {
  await load(page);
  await box(page, 0).click();
  await box(page, 2).click({ modifiers: ["Shift"] });
  await expect(page.locator("li input:checked")).toHaveCount(3);
});

test("skipped lines are excluded from tab focus and arrow navigation", async ({
  page,
}) => {
  await load(page);
  await box(page, 1).click();
  await page.getByRole("button", { name: /^Skip/ }).click();
  await expect(page.locator("li").nth(1)).toHaveAttribute("tabindex", "-1");
  await page.locator("li").first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("li").nth(2)).toBeFocused();
});

test("skips and unskips the selected lines", async ({ page }) => {
  await load(page);
  await box(page, 0).click();
  await page.getByRole("button", { name: /^Skip/ }).click();
  await expect(next(page)).toContainText("Аллилу́иа.");
  await box(page, 0).click();
  await page.getByRole("button", { name: "Unskip" }).click();
  await expect(page.locator("li.skipped")).toHaveCount(0);
});

test("does not persist skipped lines after a reload", async ({ page }) => {
  await load(page);
  await box(page, 1).click();
  await page.getByRole("button", { name: /Skip/ }).click();
  await expect(page.locator("li.skipped")).toHaveCount(1);
  await page.reload();
  await page.getByLabel("Text").setInputFiles({
    name: "t.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>Конда́к 1</p><p>Аллилу́иа.</p><p>Ами́нь.</p>"),
  });
  await loadAudio(page);
  await expect(page.locator("li.skipped")).toHaveCount(0);
});

test("Delete removes timings from all selected lines and one undo restores them", async ({
  page,
}) => {
  await load(page);
  await markAt(page, 1);
  await markAt(page, 4);
  await box(page, 0).click();
  await box(page, 1).click({ modifiers: ["Shift"] });
  await page.keyboard.press("Delete");
  expect(await starts(page)).toEqual([]);
  await page.keyboard.press("Control+KeyZ");
  expect(await starts(page)).toEqual([1, 4]);
});

test("Ctrl+A selects every line", async ({ page }) => {
  await load(page);
  await page.locator("li").first().focus();
  await page.keyboard.press("Control+A");
  await expect(page.locator("li input:checked")).toHaveCount(3);
});

test("marking a focused line focuses the next line", async ({ page }) => {
  await load(page);
  const first = page.locator("li").nth(0);
  const second = page.locator("li").nth(1);
  await first.focus();
  await page.locator("#rough-audio").evaluate((audio: HTMLAudioElement) => {
    audio.currentTime = 1;
  });
  await page.keyboard.press("Space");
  await expect(next(page)).toContainText("Аллилу́иа.");
  await expect(second).toBeFocused();
});

test("actions are disabled until audio and text are loaded", async ({
  page,
}) => {
  await open(page);
  for (const id of [
    "#export",
    "#mark-start",
    "#select",
    "#skip",
    "#unskip",
    "#remove-timing",
    "#undo",
    "#redo",
    "#play-pause",
  ]) {
    await expect(page.locator(id)).toBeDisabled();
  }
  await expect(page.locator("#selection-hint")).toHaveText(
    "Загрузите аудио и текст",
  );
  await expect(page.locator("#next")).toHaveCount(0);
  await expect(page.getByLabel("Text")).toBeEnabled();
  await expect(page.getByLabel("Audio")).toBeEnabled();
});

test("warns before leaving with unexported changes", async ({ page }) => {
  const warns = () =>
    page.evaluate(
      () =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    );
  await load(page);
  expect(await warns()).toBe(false);
  await markAt(page, 1);
  expect(await warns()).toBe(true);
  await exported(page);
  expect(await warns()).toBe(false);
  await markAt(page, 4);
  expect(await warns()).toBe(true);
});

test("X skips the selected lines, or the focused one", async ({ page }) => {
  await load(page);
  await page.keyboard.press("KeyX");
  await expect(page.locator("li.skipped")).toContainText("Конда́к 1");
  await box(page, 1).click();
  await box(page, 2).click();
  await page.keyboard.press("KeyX");
  await expect(page.locator("li.skipped")).toHaveCount(3);
});

test("Z unskips the selected lines", async ({ page }) => {
  await load(page);
  await page.keyboard.press("KeyX");
  await expect(page.locator("li.skipped")).toHaveCount(1);
  await box(page, 0).click();
  await page.keyboard.press("KeyZ");
  await expect(page.locator("li.skipped")).toHaveCount(0);
});

test("asks before choosing another file when there are unexported changes", async ({
  page,
}) => {
  await load(page);
  await markAt(page, 1);
  const messages: string[] = [];
  page.on("dialog", (dialog) => {
    messages.push(dialog.message());
    void dialog.dismiss();
  });
  await page.getByLabel("Audio").click();
  await page.getByLabel("Text").click();
  expect(messages).toHaveLength(2);
});

async function chooseAudio(page: Page, path: string, durationSec: number) {
  if (!existsSync(path)) writeFileSync(path, generateAudio({ durationSec }));
  await page.getByLabel("Audio").setInputFiles(path);
}

test("ignores choosing the same audio file again", async ({
  page,
}, testInfo) => {
  await load(page);
  const path = testInfo.outputPath("same.wav");
  await chooseAudio(page, path, 10);
  await expect(page.getByRole("button", { name: "Mark start" })).toBeEnabled();
  await markAt(page, 1);
  const source = await page.locator("#rough-audio").getAttribute("src");
  await chooseAudio(page, path, 10);
  await expect(page.locator("#rough-audio")).toHaveAttribute(
    "src",
    source ?? "",
  );
  expect(await starts(page)).toEqual([1]);
});

test("drops the timings when a different audio file is chosen", async ({
  page,
}, testInfo) => {
  await load(page);
  await markAt(page, 1);
  await chooseAudio(page, testInfo.outputPath("other.wav"), 8);
  await expect(page.locator("li .timeline").first()).toBeEmpty();
});

test("clicking a skipped line does not make it active", async ({ page }) => {
  await load(page);
  await page.keyboard.press("KeyX");
  await page.locator("li").first().hover();
  await page.mouse.down();
  await expect(next(page)).toContainText("Аллилу́иа.");
  await page.mouse.up();
  await expect(next(page)).toContainText("Аллилу́иа.");
});

test("shows a focus ring on a clicked line", async ({ page }) => {
  await load(page);
  await page.locator("li").nth(1).click();
  await expect(page.locator("li").nth(1)).toBeFocused();
  await expect(page.locator("li").nth(1)).toHaveCSS("outline-style", "solid");
});

test("draws large line checkboxes in the line color", async ({ page }) => {
  await load(page);
  await expect(box(page, 0)).toHaveCSS("accent-color", "rgb(47, 111, 219)");
  const checkbox = await box(page, 0).boundingBox();
  const text = await page.locator("li span").first().boundingBox();
  expect(checkbox?.height).toBeCloseTo(19.5, 0);
  expect((checkbox?.y ?? 0) + (checkbox?.height ?? 0) / 2).toBeCloseTo(
    (text?.y ?? 0) + (text?.height ?? 0) / 2,
    0,
  );
});

test("Delete removes the timing of the focused line when nothing is selected", async ({
  page,
}) => {
  await load(page);
  await markAt(page, 1);
  await page.locator("li").first().focus();
  await page.keyboard.press("Delete");
  expect(await starts(page)).toEqual([]);
  await page.keyboard.press("Control+KeyZ");
  await page.locator("li").first().focus();
  await page.getByRole("button", { name: "Remove timing" }).first().click();
  expect(await starts(page)).toEqual([]);
});
