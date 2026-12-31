import { identifyFragments } from "../core/fragments";
import { readBlocks } from "../core/page";
import { parseTimings, serializeTimings, type Timings } from "../core/timings";
import { createPrecise } from "./precise";
import { createSession } from "./session";

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`${selector} is missing`);
  return element;
}

const player = find("#rough-audio", HTMLAudioElement);
const precisePlayer = find("#precise-audio", HTMLAudioElement);
const list = find("ol", HTMLOListElement);
let preciseActive = false;

let markup = "";
let saved: Timings | undefined;
let session: ReturnType<typeof createSession> | undefined;
let skipped: number[] = [];
let selected = new Set<number>();
let anchor = 0;
let audioName = "";
let kept = "[]";
let audioKey = "";

const precise = createPrecise({
  player: precisePlayer,
  roughPlayer: player,
  session: () => session,
  changed: () => update(),
  modeChanged: (active) => {
    preciseActive = active;
    updateControls();
  },
});

function read(source: string) {
  if (!source.includes("<")) {
    const lines = source.split("\n").filter((line) => line.trim() !== "");
    return { blocks: lines, selectors: lines.map(() => "") };
  }
  const selectors: string[] = [];
  const { body } = new DOMParser().parseFromString(source, "text/html");
  return { blocks: readBlocks(body, selectors), selectors };
}

function fragments() {
  return identifyFragments(read(markup).blocks);
}

function timeline() {
  return (session?.export() ?? saved)?.timeline ?? [];
}

function snapshot() {
  return JSON.stringify(timeline());
}

function timedIndices() {
  const keys = new Set(
    timeline().map((entry) => `${entry.hash}:${entry.occurrence}`),
  );
  return new Set(
    fragments().flatMap((fragment, index) =>
      keys.has(`${fragment.hash}:${fragment.occurrence}`) ? [index] : [],
    ),
  );
}

function updateControls() {
  const active = Boolean(session);
  const indices = [...selected];
  const anyUnskipped = indices.some((index) => !skipped.includes(index));
  const anySkipped = indices.some((index) => skipped.includes(index));
  const timed = timedIndices();
  const anyTimed = removalTargets().some((index) => timed.has(index));
  find("#rough-controls", HTMLElement).setAttribute(
    "aria-disabled",
    String(preciseActive),
  );
  find("#open-precise", HTMLButtonElement).disabled =
    !active || preciseActive || !timed.has(session?.cursor ?? -1);
  find("#export", HTMLButtonElement).disabled = !active || preciseActive;
  find("#skip", HTMLButtonElement).disabled =
    !active || preciseActive || !anyUnskipped;
  find("#unskip", HTMLButtonElement).disabled =
    !active || preciseActive || !anySkipped;
  find("#remove-timing", HTMLButtonElement).disabled =
    !active || preciseActive || !anyTimed;
  find("#undo", HTMLButtonElement).disabled =
    !active || preciseActive || !session?.canUndo;
  find("#redo", HTMLButtonElement).disabled =
    !active || preciseActive || !session?.canRedo;
  find("#mark-start", HTMLButtonElement).disabled = !active || preciseActive;
  const activeIndex = session?.cursor ?? -1;
  find("#select", HTMLButtonElement).disabled =
    !active ||
    preciseActive ||
    activeIndex < 0 ||
    activeIndex >= list.children.length ||
    skipped.includes(activeIndex);
  find("#play-pause", HTMLButtonElement).disabled = !active || preciseActive;
  find("#select-all", HTMLButtonElement).disabled = !markup || preciseActive;
  find("#selection-hint", HTMLElement).hidden = active;
}

function showSelection() {
  list.querySelectorAll("input[type=checkbox]").forEach((box, index) => {
    if (box instanceof HTMLInputElement) box.checked = selected.has(index);
  });
  updateControls();
}

function select(index: number, range: boolean) {
  if (range) {
    const [from, to] = [anchor, index].toSorted((x, y) => x - y);
    for (let at = from ?? 0; at <= (to ?? 0); at += 1) selected.add(at);
  } else if (!selected.delete(index)) {
    selected.add(index);
  }
  anchor = index;
}

function selectActive() {
  if (!session) return;
  const index = session.cursor;
  if (index < 0 || index >= list.children.length || skipped.includes(index))
    return;
  select(index, false);
  showSelection();
}

function selectAll() {
  const count = list.children.length;
  if (count > 0 && selected.size === count) selected.clear();
  else selected = new Set(Array.from({ length: count }, (_, index) => index));
  showSelection();
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = String(Math.floor(seconds % 60)).padStart(2, "0");
  return `${String(minutes).padStart(2, "0")}:${remainder}`;
}

function focusRow(index: number, smooth = false, direction = 1) {
  let at = index;
  while (at >= 0 && at < list.children.length && skipped.includes(at)) {
    at += direction;
  }
  const item = list.children.item(at);
  if (!(item instanceof HTMLElement)) return;
  item.focus({ preventScroll: true });
  item.scrollIntoView({
    block: "center",
    behavior: smooth ? "smooth" : "auto",
  });
}

function render() {
  const { blocks, selectors } = read(markup);
  const kinds = [...new Set(selectors)];
  const cursor = session?.cursor ?? 0;
  const entries = timeline();

  list.replaceChildren(
    ...identifyFragments(blocks).map((fragment, index) => {
      const selector = selectors[index] ?? "";
      const item = document.createElement("li");
      item.tabIndex = skipped.includes(index) ? -1 : 0;
      item.dataset["color"] = String(kinds.indexOf(selector) % 6);
      item.classList.toggle("skipped", skipped.includes(index));
      item.ariaCurrent = String(index === cursor);

      const box = document.createElement("input");
      box.type = "checkbox";
      box.setAttribute("aria-label", `Select line ${index + 1}`);
      box.addEventListener("click", (event) => {
        event.stopPropagation();
        select(index, event.shiftKey);
        box.blur();
        showSelection();
      });

      const label = document.createElement("button");
      label.type = "button";
      label.textContent = selector;
      label.setAttribute(
        "aria-label",
        `Select all lines with selector ${selector}`,
      );
      label.addEventListener("click", (event) => {
        event.stopPropagation();
        const indices = selectors.flatMap((other, at) =>
          other === selector ? [at] : [],
        );
        const deselect = indices.every((at) => selected.has(at));
        indices.forEach((at) => {
          if (deselect) selected.delete(at);
          else selected.add(at);
        });
        label.blur();
        showSelection();
      });

      const text = document.createElement("span");
      text.textContent = fragment.text;

      const timing = entries.find(
        (entry) =>
          entry.hash === fragment.hash &&
          entry.occurrence === fragment.occurrence,
      );
      const interval = document.createElement("span");
      interval.className = "timeline";
      const last = entries.findLast(
        (other) =>
          other.hash === fragment.hash &&
          other.occurrence === fragment.occurrence,
      );
      interval.textContent = timing
        ? `${formatTime(timing.start)}\u00a0–\u00a0${formatTime(last?.end ?? timing.end)}`
        : "";

      item.append(box, label, text, interval);
      item.addEventListener("mousedown", (event) => {
        if (skipped.includes(index)) event.preventDefault();
      });
      item.addEventListener("focus", () => {
        if (skipped.includes(index)) return;
        session?.focus(index);
        list.querySelectorAll("li").forEach((row, at) => {
          row.setAttribute("aria-current", String(at === index));
        });
        updateControls();
      });
      item.addEventListener("click", () => {
        if (skipped.includes(index)) return;
        session?.returnTo(index);
        update();
        focusRow(index);
      });
      item.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && event.target === item) {
          event.preventDefault();
          precise.open(fragment, item);
          item.blur();
        }
        if (event.key === "ArrowDown") {
          event.preventDefault();
          focusRow(index + 1, true, 1);
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          focusRow(index - 1, true, -1);
        }
      });
      return item;
    }),
  );
  showSelection();
}

function update() {
  skipped = [...(session?.skipped ?? skipped)];
  render();
  precise.refresh();
}

function start(src: string) {
  session = createSession({
    fragments: fragments(),
    audio: { src, durationSec: Math.floor(player.duration * 1000) / 1000 },
    clock: { now: () => player.currentTime },
    skipped,
    ...(saved && { restore: saved }),
  });
  update();
  focusRow(session.cursor);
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

function markStart() {
  if (!session) return;
  session.press("Space");
  update();
  focusRow(session.cursor, true);
}

function undo() {
  session?.undo();
  update();
  if (session) focusRow(session.cursor);
}

function redo() {
  session?.redo();
  update();
  if (session) focusRow(session.cursor);
}

function removalTargets(): number[] {
  if (selected.size > 0) return [...selected];
  return session ? [session.cursor] : [];
}

function removeTiming() {
  const timed = timedIndices();
  const targets = removalTargets().filter((index) => timed.has(index));
  if (!session || targets.length === 0) return;
  const [first] = targets;
  const single = selected.size === 0;
  session.removeFragments(targets);
  selected.clear();
  update();
  if (single && first !== undefined) focusRow(first);
}

function skipSelected(skip: boolean, indices = [...selected]) {
  if (!session || indices.length === 0) return;
  session.setSkipped(indices, skip);
  selected.clear();
  update();
  focusRow(session.cursor, true);
}

onFile("#text", async (file) => {
  markup = await file.text();
  precise.close();
  saved = undefined;
  session = undefined;
  skipped = [];
  kept = "[]";
  selected.clear();
  if (audioName && Number.isFinite(player.duration)) start(audioName);
  else {
    render();
    focusRow(0);
  }
});

onFile("#audio", (file) => {
  const key = JSON.stringify([file.name, file.size, file.lastModified]);
  if (key === audioKey) return;
  if (audioKey) {
    saved = undefined;
    kept = "[]";
  }
  audioKey = key;
  audioName = file.name;
  session = undefined;
  const source = URL.createObjectURL(file);
  player.src = source;
  precise.close();
  void precise.load(file);
  render();
});

onFile("#import", async (file) => {
  saved = parseTimings(await file.text());
  session = undefined;
  if (audioName && Number.isFinite(player.duration)) start(audioName);
  else updateControls();
  kept = snapshot();
});

player.addEventListener("loadedmetadata", () => {
  if (markup) start(audioName);
  else updateControls();
});

find("#export", HTMLButtonElement).addEventListener("click", () => {
  if (!session) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([serializeTimings(session.export())]),
  );
  link.download = `${audioName}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  kept = snapshot();
});

find("#skip", HTMLButtonElement).addEventListener("click", () =>
  skipSelected(true),
);
find("#unskip", HTMLButtonElement).addEventListener("click", () =>
  skipSelected(false),
);
find("#remove-timing", HTMLButtonElement).addEventListener(
  "click",
  removeTiming,
);
find("#undo", HTMLButtonElement).addEventListener("click", undo);
find("#redo", HTMLButtonElement).addEventListener("click", redo);
find("#mark-start", HTMLButtonElement).addEventListener("click", markStart);
find("#select", HTMLButtonElement).addEventListener("click", selectActive);
find("#select-all", HTMLButtonElement).addEventListener("click", selectAll);
find("#play-pause", HTMLButtonElement).addEventListener("click", () => {
  if (player.paused) void player.play();
  else player.pause();
});

for (const id of ["#audio", "#text"]) {
  find(id, HTMLInputElement).addEventListener("click", (event) => {
    if (snapshot() === kept) return;
    if (!window.confirm("Unexported timings will be lost. Choose a file?")) {
      event.preventDefault();
    }
  });
}

window.addEventListener("beforeunload", (event) => {
  if (snapshot() !== kept) event.preventDefault();
});

find("#open-precise", HTMLButtonElement).addEventListener("click", () => {
  const at = session?.cursor ?? -1;
  const fragment = fragments()[at];
  const row = list.children.item(at);
  if (fragment && row instanceof HTMLElement) precise.open(fragment, row);
});

window.addEventListener("keydown", (event) => {
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
    return;

  if (precise.handle(event)) return;
  if (preciseActive) {
    const inPanel =
      target instanceof Element && target.closest("#precise") !== null;
    if (event.code === "Tab" || (event.code === "Enter" && inPanel)) return;
    event.preventDefault();
    return;
  }

  const command = event.ctrlKey || event.metaKey;
  if (command && event.code === "KeyA") {
    if (!markup) return;
    event.preventDefault();
    selectAll();
    return;
  }
  if (command && event.code === "KeyZ") {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
    return;
  }
  if (!session) return;
  if (event.code === "Delete" || event.code === "Backspace") {
    event.preventDefault();
    removeTiming();
    return;
  }
  if (command || event.altKey) return;
  if (event.code === "Space") {
    event.preventDefault();
    markStart();
  } else if (event.code === "KeyS") {
    event.preventDefault();
    selectActive();
  } else if (event.code === "KeyX") {
    event.preventDefault();
    const rows = [...list.children];
    const focused = rows.indexOf(document.activeElement ?? list);
    const fallback = focused < 0 ? [] : [focused];
    skipSelected(true, selected.size > 0 ? [...selected] : fallback);
  } else if (event.code === "KeyZ") {
    event.preventDefault();
    skipSelected(false);
  } else if (event.code === "KeyP") {
    event.preventDefault();
    if (player.paused) void player.play();
    else player.pause();
  }
});

render();
