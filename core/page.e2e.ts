import { expect, type Page, test } from "@playwright/test";

import { identifyFragments } from "./fragments";
import { readBlocks } from "./page";

const fromPravoslavie = `<p class="os" data-enum="p2" data-field=" paragraph"> <span class="b-doc__dropcap">И</span>збра́нной от   всех родо́в Засту́пнице ро́да   христиа́нскаго,</p>`;
const fromPetrAndFevronia = `<p class="gprayer">Ра́дуйтеся, сиро́т и вдови́ц корми́тели;<br/>
<strong>р</strong>а́дуйтеся, су́щих в беда́х предста́тели.</p>`;
const fromPredanie = `<p id="predanie-p-9">Слава, и ныне.</p>
<p id="predanie-p-10">Приидите, поклонимся (трижды).</p>
<br/>
<p id="predanie-p-11"><em>Аще ли есть первая неделя Великаго поста, глаголем, <strong><a class="book-bible-reference-link" data-bible-preview-ref="Пс. 69" href="/bible-reader/псалтирь/69" rel="noopener noreferrer" target="_blank">псалом 69</a>:</strong></em></p>`;
const fromGreatAkathist = `<h2>Конда́к 1</h2>
<p class="paint">Взбра́нной Воево́де победи́тельная, я́ко изба́вльшеся от злы́х, благода́рственная воспису́ем Ти́ раби́ Твои́, Богоро́дице; но я́ко иму́щая держа́ву непобеди́мую, от вся́ких на́с бе́д свободи́, да зове́м Ти́:</p>
<p class="translate"><em>Перевод 1:</em> Бранноподвизающейся за нас военачальнице дары победные, и, как избавленные от бед, ‒ дары благодарственные приносим Тебе, Богородице, мы рабы Твои: но Ты, как имеющая державу непреоборимую, освободи нас от всяких опасностей, да взываем Тебе:</p>`;
const fromKazanAkathist = `<p class="gprayer">Ра́дуйся, Засту́пнице усе́рдная ро́да христиа́нскаго.</p>
<p class="translate">Радуйся, усердная Заступница христианского рода.</p>`;

const read = async (page: Page, content: string, around = "") => {
  await page.setContent(`<div id="text">${content}</div>${around}`);
  return page.locator("#text").evaluate(readBlocks);
};
const plain = (blocks: string[]) =>
  blocks.map((block) =>
    block
      .replaceAll(/[\u0300\u0301]/g, "")
      .replaceAll(/\s+/g, " ")
      .trim(),
  );

test("finds blocks inside the container only", async ({ page }) => {
  const blocks = await read(page, fromKazanAkathist, fromKazanAkathist);

  expect(blocks).toHaveLength(2);
});

test("keeps a word split by inline tags as one token", async ({ page }) => {
  const dropcap = plain(await read(page, fromPravoslavie));
  const bold = plain(await read(page, fromPetrAndFevronia));

  expect(dropcap[0]).toMatch(/^Избранной от всех родов/);
  expect(bold[1]).toMatch(/^радуйтеся, сущих/);
});

test("splits blocks at every non-inline element", async ({ page }) => {
  const blocks = plain(await read(page, fromGreatAkathist));

  expect(blocks).toHaveLength(3);
  expect(blocks[0]).toBe("Кондак 1");
  expect(blocks[1]).toMatch(/^Взбранной Воеводе/);
  expect(blocks[2]).toMatch(/^Перевод 1:/);
});

test("splits blocks at a line break", async ({ page }) => {
  expect(plain(await read(page, fromPetrAndFevronia))).toEqual([
    "Радуйтеся, сирот и вдовиц кормители;",
    "радуйтеся, сущих в бедах предстатели.",
  ]);
  expect(await read(page, fromPredanie)).toHaveLength(3);
});

test("takes loose text in the container as a block (artificial)", async ({
  page,
}) => {
  const blocks = plain(await read(page, "Слава<p>и ныне</p>Аминь"));

  expect(blocks).toEqual(["Слава", "и ныне", "Аминь"]);
});

test("skips script, style, comments, and blocks without tokens (artificial)", async ({
  page,
}) => {
  const html =
    "<p>Сла<script>1</script><!-- 2 -->ва<style>p {}</style></p><p> * </p>";

  expect(await read(page, html)).toEqual(["Слава"]);
});

test("numbers identical blocks in document order", async ({ page }) => {
  const blocks = await read(page, fromKazanAkathist + fromKazanAkathist);
  const fragments = identifyFragments(blocks);

  expect(fragments.map(({ occurrence }) => occurrence)).toEqual([0, 0, 1, 1]);
});

test("skips template contents", async ({ page }) => {
  const blocks = await read(
    page,
    "<p>До<template><p>Скрытый текст</p></template>после</p>",
  );

  expect(plain(blocks)).toEqual(["Допосле"]);
});

test("uses tag names rather than computed display", async ({ page }) => {
  const html = `
    <style>
      span { display: block; }
      div { display: inline; }
    </style>
    <p>До<span>после</span></p>
    <p>Текст<div>внутри</div>снова</p>
  `;

  expect(plain(await read(page, html))).toEqual([
    "Допосле",
    "Текст",
    "внутри",
    "снова",
  ]);
});

test("reports the selector of each block", async ({ page }) => {
  await page.setContent(
    '<div id="text"><h3>Икос 1</h3><p class="paint">Аллилу́иа<br><span>Ами́нь</span></p></div>',
  );
  const selectors = await page.locator("#text").evaluate((root, source) => {
    const script = document.createElement("script");
    script.textContent = `window.read = ${source}`;
    document.head.append(script);
    const found: string[] = [];
    const read: unknown = Reflect.get(window, "read");
    if (typeof read === "function") Reflect.apply(read, null, [root, found]);
    return found;
  }, readBlocks.toString());

  expect(selectors).toEqual(["h3", "p.paint", "p.paint"]);
});
