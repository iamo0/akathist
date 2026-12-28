import type { Fragment } from "../core/fragments";
import type { Entry } from "../core/timings";
import { peaks } from "./peaks";
import type { createSession } from "./session";

const MARGIN = 0.3;

interface Options {
  player: HTMLAudioElement;
  session: () => ReturnType<typeof createSession> | undefined;
  changed: () => void;
}

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`${selector} is missing`);
  return element;
}

export function createPrecise({ player, session, changed }: Options) {
  const panel = find("#precise", HTMLElement);
  const words = find("#words", HTMLElement);
  const canvas = find("canvas", HTMLCanvasElement);
  const speed = find("#speed", HTMLSelectElement);
  const segment = find("#segment", HTMLSelectElement);
  let fragment: Fragment | undefined;
  let word = 0;
  let pending: number | undefined;
  let span = { start: 0, end: 0 };
  let samples: Float32Array | undefined;
  let rate = 1;

  const index = () =>
    session()
      ?.export()
      .timeline.findIndex(
        (entry) =>
          entry.hash === fragment?.hash &&
          entry.occurrence === fragment.occurrence,
      ) ?? -1;
  const entry = (): Entry | undefined => session()?.export().timeline[index()];
  const view = () => ({
    from: Math.max(0, span.start - MARGIN),
    to: Math.min(player.duration, span.end + MARGIN),
  });

  function draw(current: Entry) {
    const context = canvas.getContext("2d");
    const times = (current.words ?? []).flatMap((item) =>
      item ? [item.start, item.end] : [],
    );
    canvas.dataset["boundaries"] = times.join(",");
    if (!context) return;
    const { from, to } = view();
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#808890";
    if (samples) {
      const perSecond = samples.length / player.duration;
      const part = samples.subarray(from * perSecond, to * perSecond);
      peaks(part, width).forEach(({ min, max }, x) => {
        const top = ((1 - max) * height) / 2;
        context.fillRect(x, top, 1, Math.max(1, ((max - min) * height) / 2));
      });
    }
    context.fillStyle = "#c2375a";
    for (const time of times) {
      context.fillRect(((time - from) / (to - from)) * width, 0, 2, height);
    }
  }

  function close() {
    fragment = undefined;
    panel.hidden = true;
    player.playbackRate = 1;
  }

  function refresh() {
    const current = entry();
    if (!fragment || !current) {
      close();
      return;
    }
    const { text, tokens } = fragment;
    words.replaceChildren(
      ...tokens.map((token, at) => {
        const button = document.createElement("button");
        const timed = current.words?.[at];
        button.type = "button";
        button.textContent = text.slice(token.startIndex, token.endIndex);
        button.ariaPressed = String(at === word);
        button.classList.toggle("timed", Boolean(timed));
        button.classList.toggle("disputed", timed?.disputed === true);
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

  function open(next: Fragment) {
    fragment = next;
    const current = entry();
    if (!current) {
      close();
      return;
    }
    const following = session()?.export().timeline[index() + 1];
    span = {
      start: current.start,
      end: following?.start ?? player.duration,
    };
    word = 0;
    pending = undefined;
    panel.hidden = false;
    player.playbackRate = rate;
    player.currentTime = view().from;
    refresh();
  }

  function setEnd() {
    const current = entry();
    const to = player.currentTime;
    const from =
      pending ??
      current?.words?.[word]?.start ??
      current?.words?.slice(0, word).findLast((item) => item !== null)?.end ??
      span.start;
    session()?.setWord(index(), word, from, to);
    pending = undefined;
    word = Math.min(word + 1, (fragment?.tokens.length ?? 1) - 1);
    changed();
  }

  function setStart() {
    pending = player.currentTime;
    const timed = entry()?.words?.[word];
    if (timed) {
      session()?.setWord(index(), word, pending, timed.end);
      changed();
    }
  }

  const keys: Record<string, () => void> = {
    BracketLeft: setStart,
    BracketRight: setEnd,
    KeyD: () => {
      session()?.toggleDisputed(index(), word);
      changed();
    },
    Space: () => {
      if (player.paused) void player.play();
      else player.pause();
    },
    Escape: close,
  };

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
    const { from, to } = view();
    player.currentTime =
      from + (event.offsetX / canvas.clientWidth) * (to - from);
  });
  find("#close", HTMLButtonElement).addEventListener("click", close);

  const loop = () => {
    const { from, to } = view();
    if (fragment && !player.paused && player.currentTime >= to - 0.02) {
      player.currentTime = from;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  return {
    open,
    close,
    refresh() {
      if (fragment) refresh();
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
      event.preventDefault();
      if (event.code === "KeyP") keys["Space"]?.();
      else keys[event.code]?.();
      return true;
    },
  };
}
