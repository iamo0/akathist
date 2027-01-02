import { parseTimings, type Timings } from "../core/timings";
import { mountPlayer } from "./player";

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`${selector} is missing`);
  return element;
}

const text = find("main", HTMLElement);
const audio = find("audio", HTMLAudioElement);
const jump = find("#jump", HTMLButtonElement);
let timings: Timings | undefined;
let unmount: (() => void) | undefined;

function mount() {
  unmount?.();
  if (timings && text.hasChildNodes()) {
    unmount = mountPlayer({ text, audio, timings, jump });
  }
}

function onFile(selector: string, use: (file: File) => Promise<void> | void) {
  const input = find(selector, HTMLInputElement);
  const handle = async () => {
    const file = input.files?.[0];
    if (file) await use(file);
    mount();
  };
  input.addEventListener("change", () => void handle());
}

onFile("#text", async (file) => {
  const parsed = new DOMParser().parseFromString(
    await file.text(),
    "text/html",
  );
  text.replaceChildren(...parsed.body.childNodes);
});
onFile("#audio", (file) => {
  audio.src = URL.createObjectURL(file);
});
onFile("#timings", async (file) => {
  timings = parseTimings(await file.text());
});
