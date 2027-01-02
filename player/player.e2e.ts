import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

import { identifyFragments } from "../core/fragments";
import { generateAudio } from "../core/synthetic-audio";

const URL_ = "http://player.test/";
const script = execFileSync(
  "bun",
  ["build", "player/app.ts", "--target=browser"],
  {
    encoding: "utf8",
  },
);
const html = readFileSync("player/index.html", "utf8").replace(
  "./app.ts",
  "/app.js",
);

const text = `<h3>Конда́к 1</h3><p><span>И</span>ису́се преди́вный</p><p>Сы́не, Бо́жий!</p>
<p class="translate">Иисусе предивный</p><div style="height:3000px"></div><p>Аллилу́иа.</p>`;
const [, jesus, son, , alleluia] = identifyFragments([
  "Конда́к 1",
  "Иису́се преди́вный",
  "Сы́не, Бо́жий!",
  "Иисусе предивный",
  "Аллилу́иа.",
]);
const timings = JSON.stringify({
  version: 0,
  tokenizer: 1,
  normalizer: 1,
  audio: { src: "a.wav", durationSec: 30 },
  timeline: [
    {
      hash: jesus?.hash,
      occurrence: 0,
      start: 1,
      end: 5,
      words: [
        { start: 1, end: 3 },
        { start: 3, end: 5 },
      ],
    },
    {
      hash: son?.hash,
      occurrence: 0,
      start: 6,
      end: 8,
      words: [
        { start: 6, end: 8 },
        { start: 6, end: 8, joined: true },
      ],
    },
    { hash: alleluia?.hash, occurrence: 0, start: 10, end: 15 },
  ],
});

test.beforeEach(async ({ page }) => {
  await page.route(`${URL_}**`, (route) =>
    route.request().url().endsWith("app.js")
      ? route.fulfill({ contentType: "text/javascript", body: script })
      : route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto(URL_);
  const files = [
    ["Text", "t.html", Buffer.from(text)],
    ["Timings", "t.json", Buffer.from(timings)],
    ["Audio", "a.wav", Buffer.from(generateAudio({ durationSec: 30 }))],
  ] as const;
  for (const [label, name, buffer] of files) {
    await page.getByLabel(label).setInputFiles({ name, mimeType: "", buffer });
  }
  await expect(page.locator("main p").first()).toBeVisible();
});

const seek = (page: Page, time: number) =>
  page.locator("audio").evaluate((audio: HTMLAudioElement, at) => {
    audio.currentTime = at;
  }, time);
const lit =
  (page: Page, name = "word") =>
  () =>
    page.evaluate(
      (key) =>
        [...(CSS.highlights.get(key) ?? [])].map((r) =>
          r instanceof Range ? r.toString() : "",
        ),
      name,
    );
const jump = (page: Page) => page.getByRole("button", { name: /отрывку/ });

test("maps every token to a range in the page", async ({ page }) => {
  await seek(page, 4);
  await expect.poll(lit(page)).toEqual(["преди́вный"]);
});

test("maps a word split by tags", async ({ page }) => {
  await seek(page, 2);
  await expect.poll(lit(page)).toEqual(["Иису́се"]);
});

test("highlights the whole line when it has no words", async ({ page }) => {
  await seek(page, 12);
  await expect.poll(lit(page, "line")).toEqual(["Аллилу́иа."]);
});

test("does not highlight headings or translations", async ({ page }) => {
  await seek(page, 0.5);
  await expect.poll(lit(page)).toEqual([]);
  await expect.poll(lit(page, "line")).toEqual([]);
});

test("shows the jump button when the active line is off screen", async ({
  page,
}) => {
  await seek(page, 2);
  await expect(jump(page)).toBeHidden();
  await page.mouse.wheel(0, 2000);
  await expect(jump(page)).toBeVisible();
  await jump(page).click();
  await expect(jump(page)).toBeHidden();
});

test("keeps the scroll position after hide and show", async ({ page }) => {
  await seek(page, 2);
  await expect.poll(lit(page)).not.toEqual([]);
  const scrolled = () => page.evaluate(() => scrollY);
  const before = await scrolled();
  const hidden = (value: boolean) =>
    page.evaluate((state) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, value);
  await hidden(true);
  await seek(page, 12);
  await hidden(false);
  await expect.poll(lit(page, "line")).toEqual(["Аллилу́иа."]);
  expect(await scrolled()).toBe(before);
  await expect(jump(page)).toBeVisible();
});

test("highlights joined words as one block with punctuation", async ({
  page,
}) => {
  await seek(page, 7);
  await expect.poll(lit(page)).toEqual(["Сы́не, Бо́жий"]);
});
