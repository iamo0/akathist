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
    audio.currentTime = seconds - (audio.id === "precise-audio" ? 1 : 0);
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
  await page.locator("li").first().focus();
  await page.locator("#open-precise").click();
  await expect(page.locator("#precise")).toBeVisible();
});

test("places the precise editor inside the selected row", async ({ page }) => {
  await expect(page.locator("li").first().locator("#precise")).toBeVisible();
});

test("uses a separate player and disables rough controls", async ({ page }) => {
  await expect(page.locator("#rough-audio")).toHaveJSProperty(
    "controls",
    false,
  );
  await expect(page.locator("#precise-audio")).toBeHidden();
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
  await page.getByRole("radio", { name: "chanting-reverb" }).check();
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

const canvas = (page: Page) => page.locator("canvas");
const duration = (page: Page) =>
  page.locator("#precise-audio").evaluate((a: HTMLAudioElement) => a.duration);
const mark = async (page: Page, from: number, to: number) => {
  await at(page, from);
  await page.keyboard.press("BracketLeft");
  await at(page, to);
  await page.keyboard.press("BracketRight");
};

test("opens the focused line from the toolbar and disables rough controls", async ({
  page,
}) => {
  await expect(page.locator("li #open-precise, li .open-precise")).toHaveCount(
    0,
  );
  await expect(page.locator("#open-precise")).toBeDisabled();
  await expect(page.locator("#mark-start")).toBeDisabled();
});

test("shows precise buttons like toolbar buttons", async ({ page }) => {
  await expect(page.locator("#word-start")).toHaveCSS(
    "border-top-style",
    "outset",
  );
});

test("gives the precise player the duration of the line", async ({ page }) => {
  await expect.poll(() => duration(page)).toBeCloseTo(2, 2);
});

test("stores word times relative to the whole audio", async ({ page }) => {
  await mark(page, 1.2, 1.8);
  expect(await page.locator("canvas").getAttribute("data-boundaries")).toBe(
    "1.2,1.8",
  );
});

test("undoes and redoes word edits in precise mode", async ({ page }) => {
  await mark(page, 1.2, 1.8);
  await page.keyboard.press("Control+KeyZ");
  await expect(canvas(page)).toHaveAttribute("data-boundaries", "");
  await page.keyboard.press("Control+Shift+KeyZ");
  await expect(canvas(page)).toHaveAttribute("data-boundaries", "1.2,1.8");
});

test("does not undo past the point where precise mode was opened", async ({
  page,
}) => {
  await page.keyboard.press("Control+KeyZ");
  await page.keyboard.press("Control+KeyZ");
  await expect(page.locator("#precise")).toBeVisible();
});

test("highlights the selected word on the waveform", async ({ page }) => {
  await mark(page, 1.2, 1.8);
  await expect(canvas(page)).toHaveAttribute("data-highlight", "");
  await word(page, "Ра́дуйся").click();
  await expect(canvas(page)).toHaveAttribute("data-highlight", "1.2,1.8");
});

test("removes the timing of the selected word", async ({ page }) => {
  await mark(page, 1.2, 1.8);
  await word(page, "Ра́дуйся").click();
  await page.keyboard.press("Delete");
  await expect(canvas(page)).toHaveAttribute("data-boundaries", "");
});

test("shows a time ruler on the waveform", async ({ page }) => {
  await expect(canvas(page)).toHaveAttribute("data-ticks", "0,1,2");
  await expect(page.locator("#time")).toHaveText("0.00 / 2.00");
});

test("moves the playhead while the line plays", async ({ page }) => {
  await page.keyboard.press("Space");
  await expect
    .poll(async () => Number(await canvas(page).getAttribute("data-playhead")))
    .toBeGreaterThan(0.2);
});

test("seeks by dragging on the waveform", async ({ page }) => {
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error("canvas is missing");
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.25, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, y);
  await page.mouse.up();
  await expect(page.locator("#time")).toHaveText("1.50 / 2.00");
});

test("hides the native player in precise mode", async ({ page }) => {
  await expect(page.locator("#precise-audio")).toBeHidden();
});

test("offers very slow playback speeds", async ({ page }) => {
  for (const rate of [0.1, 0.0625]) {
    await page.getByLabel("Speed").selectOption(String(rate));
    await expect(page.locator("#precise-audio")).toHaveJSProperty(
      "playbackRate",
      rate,
    );
  }
});

test("closes from the top right corner of the panel", async ({ page }) => {
  const panel = await page.locator("#precise").boundingBox();
  const close = await page.locator("#close").boundingBox();
  expect((close?.y ?? 0) - (panel?.y ?? 0)).toBeLessThan(20);
  expect((panel?.x ?? 0) + (panel?.width ?? 0) - (close?.x ?? 0)).toBeLessThan(
    80,
  );
});

test("selects a word when it gets focus and moves with up and down", async ({
  page,
}) => {
  await expect(word(page, "Ра́дуйся")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(word(page, "Неве́сто")).toBeFocused();
  await expect(word(page, "Неве́сто")).toHaveAttribute("aria-pressed", "true");
});

test("keeps focus on the selected word after setting an end", async ({
  page,
}) => {
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  await expect(word(page, "Неве́сто")).toBeFocused();
});

test("shows the segment type above the words with reading by default", async ({
  page,
}) => {
  await expect(page.getByRole("radio", { name: "reading" })).toBeChecked();
  const segment = await page.locator("#segment").boundingBox();
  const words = await page.locator("#words").boundingBox();
  expect(segment?.y).toBeLessThan(words?.y ?? 0);
});

test("separates player controls from markup controls", async ({ page }) => {
  await expect(page.locator(".precise-actions .action-group")).toHaveCount(3);
});

test("keeps undo on word edits after clicking inside the panel", async ({
  page,
}) => {
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  await word(page, "Ра́дуйся").click();
  await page.keyboard.press("Control+KeyZ");
  await expect(page.locator("canvas")).toHaveAttribute("data-boundaries", "");
});

test("seeks with left and right arrows", async ({ page }) => {
  const time = page.locator("#time");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(time).toHaveText("1.00 / 2.00");
  await page.keyboard.press("ArrowRight");
  await expect(time).toHaveText("1.10 / 2.00");
  await page.keyboard.press("ArrowLeft");
  await expect(time).toHaveText("1.00 / 2.00");
});

test("undoes and redoes with panel buttons", async ({ page }) => {
  const undo = page.locator("#word-undo");
  const redo = page.locator("#word-redo");
  await expect(undo).toBeDisabled();
  await at(page, 1.8);
  await page.keyboard.press("BracketRight");
  await undo.click();
  await expect(page.locator("canvas")).toHaveAttribute("data-boundaries", "");
  await redo.click();
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-boundaries",
    "1,1.8",
  );
});

test("switches the active word with Tab and Shift+Tab", async ({ page }) => {
  await word(page, "Ра́дуйся").focus();
  await page.keyboard.press("Tab");
  await expect(word(page, "Неве́сто")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Shift+Tab");
  await expect(word(page, "Ра́дуйся")).toHaveAttribute("aria-pressed", "true");
});

test("returns focus to the line after closing", async ({ page }) => {
  await page.keyboard.press("Escape");
  await expect(page.locator("li").first()).toBeFocused();
});

test("puts every word in the tab order explicitly", async ({ page }) => {
  for (const name of ["Ра́дуйся", "Неве́сто"]) {
    await expect(word(page, name)).toHaveAttribute("tabindex", "0");
  }
});
