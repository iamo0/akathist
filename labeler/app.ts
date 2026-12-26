import { identifyFragments } from "../core/fragments";
import { readBlocks } from "../core/page";
import { parseTimings, serializeTimings, type Timings } from "../core/timings";
import { createSession } from "./session";

const STORAGE_KEY = "labeler";

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`${selector} is missing`);
  return element;
}

const player = find("audio", HTMLAudioElement);
const list = find("ol", HTMLOListElement);

let markup = "";
let saved: Timings | undefined;
let session: ReturnType<typeof createSession> | undefined;
let skipped: number[] = [];
let selected = new Set<number>();
let anchor = 0;
let shownCursor = -1;

function read(source: string) {
  if (!source.includes("<")) {
    const lines = source.split("\n").filter((line) => line.trim() !== "");
    return { blocks: lines, selectors: lines.map(() => "") };
  }
  const selectors: string[] = [];
  const { body } = new DOMParser().parseFromString(source, "text/html");
  return { blocks: readBlocks(body, selectors), selectors };
}

function showSelection() {
  list.querySelectorAll("input").forEach((box, index) => {
    box.checked = selected.has(index);
  });
}

function select(index: number, range: boolean) {
  if (range) {
    const [from, to] = [anchor, index].toSorted((a, b) => a - b);
    for (let at = from ?? 0; at <= (to ?? 0); at += 1) selected.add(at);
  } else if (!selected.delete(index)) {
    selected.add(index);
  }
  anchor = index;
}

function render() {
  const { blocks, selectors } = read(markup);
  const kinds = [...new Set(selectors)];
  const cursor = session?.cursor ?? 0;
  list.replaceChildren(
    ...identifyFragments(blocks).map((fragment, index) => {
      const selector = selectors[index] ?? "";
      const item = document.createElement("li");
      item.dataset["color"] = String(kinds.indexOf(selector) % 6);
      item.classList.toggle("skipped", skipped.includes(index));
      item.ariaCurrent = String(index === cursor);
      const box = document.createElement("input");
      box.type = "checkbox";
      box.addEventListener("click", (event) => {
        event.stopPropagation();
        select(index, event.shiftKey);
        box.blur();
        setTimeout(showSelection);
      });
      const label = document.createElement("button");
      label.type = "button";
      label.textContent = selector;
      label.addEventListener("click", (event) => {
        event.stopPropagation();
        selectors.forEach((other, at) => {
          if (other === selector) selected.add(at);
        });
        label.blur();
        showSelection();
      });
      const text = document.createElement("span");
      text.textContent = fragment.text;
      item.append(box, label, text);
      item.addEventListener("click", () => {
        session?.returnTo(index);
        update();
      });
      return item;
    }),
  );
  showSelection();
  if (cursor === shownCursor) return;
  shownCursor = cursor;
  list
    .querySelector('[aria-current="true"]')
    ?.scrollIntoView({ block: "center" });
}

function update() {
  saved = session?.export() ?? saved;
  skipped = [...(session?.skipped ?? skipped)];
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      markup,
      skipped,
      timings: saved && serializeTimings(saved),
    }),
  );
  render();
}

function start(src: string) {
  session = createSession({
    fragments: identifyFragments(read(markup).blocks),
    audio: { src, durationSec: Math.floor(player.duration * 1000) / 1000 },
    clock: { now: () => player.currentTime },
    skipped,
    ...(saved && { restore: saved }),
  });
  update();
}

function onFile(selector: string, use: (file: File) => Promise<void> | void) {
  const input = find(selector, HTMLInputElement);
  const handle = async () => {
    const file = input.files?.[0];
    if (file) await use(file);
    input.value = "";
    input.blur();
  };
  input.addEventListener("change", () => void handle());
}

let audioName = "";

onFile("#text", async (file) => {
  markup = await file.text();
  saved = undefined;
  session = undefined;
  skipped = [];
  selected = new Set();
  if (audioName) start(audioName);
  else update();
});

onFile("#audio", (file) => {
  audioName = file.name;
  session = undefined;
  player.src = URL.createObjectURL(file);
});

onFile("#import", async (file) => {
  saved = parseTimings(await file.text());
  session = undefined;
  if (audioName) start(audioName);
});

player.addEventListener("loadedmetadata", () => {
  start(audioName);
});

find("#export", HTMLButtonElement).addEventListener("click", () => {
  if (!session) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([serializeTimings(session.export())]),
  );
  link.download = `${audioName}.json`;
  link.click();
});

for (const [id, skip] of [
  ["#skip", true],
  ["#unskip", false],
] as const) {
  find(id, HTMLButtonElement).addEventListener("click", (event) => {
    session?.setSkipped([...selected], skip);
    selected = new Set();
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.blur();
    update();
  });
}

window.addEventListener("keydown", (event) => {
  const command = event.ctrlKey || event.metaKey;
  const undo = command && event.code === "KeyZ";
  const mark = !command && ["Space", "KeyS", "KeyP"].includes(event.code);
  if (!session || !(undo || mark)) return;
  event.preventDefault();
  if (undo && event.shiftKey) session.redo();
  else if (undo) session.undo();
  else if (event.code !== "KeyP") session.press(event.code);
  else if (player.paused) void player.play();
  else player.pause();
  update();
});

const stored = localStorage.getItem(STORAGE_KEY);
if (stored !== null) {
  const data: unknown = JSON.parse(stored);
  if (typeof data === "object" && data !== null && "markup" in data) {
    markup = String(data.markup);
    if ("skipped" in data && Array.isArray(data.skipped)) {
      skipped = data.skipped.map(Number);
    }
    if ("timings" in data && typeof data.timings === "string") {
      saved = parseTimings(data.timings);
    }
    render();
  }
}
