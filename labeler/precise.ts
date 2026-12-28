import type { Fragment } from "../core/fragments";
import type { Entry } from "../core/timings";
import { peaks } from "./peaks";
import type { createSession } from "./session";

interface Options {
  player: HTMLAudioElement;
  roughPlayer: HTMLAudioElement;
  session: () => ReturnType<typeof createSession> | undefined;
  changed: () => void;
  modeChanged: (active: boolean) => void;
}

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`${selector} is missing`);
  return element;
}

export function createPrecise({
  player,
  roughPlayer,
  session,
  changed,
  modeChanged,
}: Options) {
  const panel = find("#precise", HTMLElement);
  const words = find("#words", HTMLElement);
  const canvas = find("canvas", HTMLCanvasElement);
  const speed = find("#speed", HTMLSelectElement);
  const segment = find("#segment", HTMLSelectElement);
  let fragment: Fragment | undefined;
  let rowIndex = -1;
  let word = 0;
  let pending: number | undefined;
  let span = { start: 0, end: 0 };
  let samples: Float32Array | undefined;
  let rate = 1;
  let source = "";

  const index = () =>
    session()
      ?.export()
      .timeline.findIndex(
        (item) =>
          item.hash === fragment?.hash &&
          item.occurrence === fragment.occurrence,
      ) ?? -1;
  const entry = (): Entry | undefined => {
    const at = index();
    return at < 0 ? undefined : session()?.export().timeline[at];
  };

  function draw(current: Entry) {
    const context = canvas.getContext("2d");
    const times = (current.words ?? []).flatMap((item) =>
      item ? [item.start, item.end] : [],
    );
    canvas.dataset["boundaries"] = times.join(",");
    canvas.dataset["range"] = `${span.start},${span.end}`;
    if (!context) return;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#808890";
    if (samples && player.duration > 0) {
      const perSecond = samples.length / player.duration;
      const from = Math.floor(span.start * perSecond);
      const to = Math.ceil(span.end * perSecond);
      const part = samples.subarray(from, to);
      peaks(part, width).forEach(({ min, max }, x) => {
        const top = ((1 - max) * height) / 2;
        context.fillRect(x, top, 1, Math.max(1, ((max - min) * height) / 2));
      });
    }
    context.fillStyle = "#c2375a";
    for (const time of times) {
      context.fillRect(
        ((time - span.start) / (span.end - span.start)) * width,
        0,
        2,
        height,
      );
    }
  }

  function attach() {
    const row = document.querySelectorAll("ol > li").item(rowIndex);
    if (row instanceof HTMLElement && panel.parentElement !== row) {
      row.append(panel);
    }
  }

  function close() {
    if (!fragment) return;
    fragment = undefined;
    pending = undefined;
    player.pause();
    player.playbackRate = 1;
    panel.hidden = true;
    panel.remove();
    roughPlayer.controls = true;
    modeChanged(false);
  }

  function refresh() {
    const current = entry();
    if (!fragment || !current) {
      close();
      return;
    }
    attach();
    const { text, tokens } = fragment;
    words.replaceChildren(
      ...tokens.map((token, at) => {
        const button = document.createElement("button");
        const timed = current.words?.[at];
        button.type = "button";
        button.textContent = text.slice(token.startIndex, token.endIndex);
        button.ariaPressed = String(at === word);
        button.classList.toggle("timed", Boolean(timed));
        button.classList.toggle("untimed", !timed);
        button.classList.toggle("disputed", timed?.disputed === true);
        button.dataset["timing"] = timed ? "set" : "unset";
        button.title = timed ? "Timing set" : "No timing";
        button.addEventListener("click", () => {
          word = at;
          pending = undefined;
          if (timed) player.currentTime = timed.start;
          button.blur();
          refresh();
        });
        return button;
      }),
    );
    segment.value = current.segment ?? "";
    draw(current);
  }

  function open(next: Fragment, row: HTMLElement) {
    if (fragment) close();
    fragment = next;
    rowIndex = [...(row.parentElement?.children ?? [])].indexOf(row);
    const current = entry();
    if (!current) {
      close();
      return;
    }
    span = { start: current.start, end: current.end };
    word = 0;
    pending = undefined;
    roughPlayer.pause();
    roughPlayer.controls = false;
    player.pause();
    if (source && player.src !== source) player.src = source;
    player.playbackRate = rate;
    panel.hidden = false;
    modeChanged(true);
    player.currentTime = span.start;
    refresh();
  }

  function setEnd() {
    const current = entry();
    if (!current) return;
    const to = Math.min(Math.max(player.currentTime, span.start), span.end);
    const from =
      pending ??
      current.words?.[word]?.start ??
      current.words?.slice(0, word).findLast((item) => item !== null)?.end ??
      span.start;
    session()?.setWord(index(), word, from, to);
    pending = undefined;
    word = Math.min(word + 1, (fragment?.tokens.length ?? 1) - 1);
    changed();
  }

  function setStart() {
    const at = Math.min(Math.max(player.currentTime, span.start), span.end);
    pending = at;
    const timed = entry()?.words?.[word];
    if (timed) {
      session()?.setWord(index(), word, pending, timed.end);
      changed();
    }
  }

  function togglePlay() {
    if (player.paused) void player.play();
    else player.pause();
  }

  speed.addEventListener("change", () => {
    rate = Number(speed.value);
    player.playbackRate = rate;
    speed.blur();
  });
  segment.addEventListener("change", () => {
    const value = segment.value;
    if (
      value === "reading" ||
      value === "chanting" ||
      value === "chanting-reverb"
    ) {
      session()?.setSegment(index(), value);
      changed();
    }
    segment.blur();
  });
  canvas.addEventListener("click", (event) => {
    const ratio = Math.min(Math.max(event.offsetX / canvas.clientWidth, 0), 1);
    player.currentTime = span.start + ratio * (span.end - span.start);
  });
  find("#word-start", HTMLButtonElement).addEventListener("click", setStart);
  find("#word-end", HTMLButtonElement).addEventListener("click", setEnd);
  find("#word-disputed", HTMLButtonElement).addEventListener("click", () => {
    session()?.toggleDisputed(index(), word);
    changed();
  });
  find("#word-play", HTMLButtonElement).addEventListener("click", togglePlay);
  find("#close", HTMLButtonElement).addEventListener("click", close);

  player.addEventListener("timeupdate", () => {
    if (fragment && player.currentTime >= span.end - 0.015) {
      player.currentTime = span.start;
    }
  });
  player.addEventListener("seeking", () => {
    if (!fragment) return;
    if (player.currentTime < span.start || player.currentTime >= span.end) {
      player.currentTime = span.start;
    }
  });

  return {
    open,
    close,
    refresh() {
      if (fragment) refresh();
    },
    setSource(value: string) {
      source = value;
      player.src = value;
    },
    async load(file: File) {
      samples = undefined;
      const audio = new OfflineAudioContext(1, 1, 16_000);
      const buffer = await audio.decodeAudioData(await file.arrayBuffer());
      samples = buffer.getChannelData(0);
      if (fragment) refresh();
    },
    handle(event: KeyboardEvent): boolean {
      if (!fragment || event.ctrlKey || event.metaKey) return false;
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      )
        return false;
      const actions: Record<string, () => void> = {
        BracketLeft: setStart,
        BracketRight: setEnd,
        KeyD: () => {
          session()?.toggleDisputed(index(), word);
          changed();
        },
        Space: togglePlay,
        KeyP: togglePlay,
        Escape: close,
      };
      const action = actions[event.code];
      if (!action) return false;
      event.preventDefault();
      action();
      return true;
    },
  };
}
