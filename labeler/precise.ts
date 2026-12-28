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
  const segment = find("#segment", HTMLFieldSetElement);
  const radios = [...segment.querySelectorAll("input")];
  let fragment: Fragment | undefined;
  let rowIndex = -1;
  let word = 0;
  let pending: number | undefined;
  let span = { start: 0, end: 0 };
  let samples: Float32Array | undefined;
  let ready = Promise.resolve();
  let shape: { min: number; max: number }[] = [];
  let shown: Entry | undefined;
  let edits = 0;
  let undone = 0;
  let rate = 1;
  const hz = 44_100;
  const time = find("#time", HTMLElement);
  const length = () => span.end - span.start;
  const now = () => span.start + player.currentTime;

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

  function draw() {
    const context = canvas.getContext("2d");
    if (!context || !shown) return;
    const { width, height } = canvas;
    const x = (at: number) => ((at - span.start) / length()) * width;
    const items = shown.words ?? [];
    const times = items.flatMap((item) => (item ? [item.start, item.end] : []));
    const chosen = items[word];
    const step = length() > 30 ? 5 : length() > 12 ? 2 : 1;
    const ticks: number[] = [];
    context.clearRect(0, 0, width, height);
    if (chosen) {
      context.fillStyle = "#2f6fdb55";
      const left = x(chosen.start);
      context.fillRect(left, 0, x(chosen.end) - left, height);
    }
    context.fillStyle = "#808890";
    shape.forEach(({ min, max }, at) => {
      const top = ((1 - max) * (height - 20)) / 2;
      const size = ((max - min) * (height - 20)) / 2;
      context.fillRect(at, top, 1, Math.max(1, size));
    });
    context.font = "12px system-ui";
    for (let tenth = 0; tenth <= length() * 10 + 0.001; tenth += 1) {
      const left = x(span.start + tenth / 10);
      const major = tenth % (step * 10) === 0;
      context.fillRect(left, height - (major ? 20 : 14), 1, major ? 8 : 3);
      if (!major) continue;
      ticks.push(tenth / 10);
      context.fillText(String(tenth / 10), Math.min(left, width - 14), height);
    }
    context.fillStyle = "#c2375a";
    for (const at of times) context.fillRect(x(at), 0, 2, height - 20);
    context.fillStyle = "#1f8a4c";
    context.fillRect(x(now()), 0, 2, height);
    canvas.dataset["boundaries"] = times.join(",");
    canvas.dataset["range"] = `${span.start},${span.end}`;
    canvas.dataset["highlight"] = chosen ? `${chosen.start},${chosen.end}` : "";
    canvas.dataset["ticks"] = ticks.join(",");
    canvas.dataset["playhead"] = player.currentTime.toFixed(2);
    time.textContent = `${player.currentTime.toFixed(2)} / ${length().toFixed(2)}`;
  }

  function wav(part: Float32Array): Blob {
    const view = new DataView(new ArrayBuffer(44 + part.length * 2));
    const text = (at: number, value: string) => {
      [...value].forEach((char, i) => {
        view.setUint8(at + i, char.charCodeAt(0));
      });
    };
    text(0, "RIFF");
    view.setUint32(4, 36 + part.length * 2, true);
    text(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, hz, true);
    view.setUint32(28, hz * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, part.length * 2, true);
    part.forEach((sample, i) => {
      const clipped = Math.max(-1, Math.min(1, sample));
      view.setInt16(44 + i * 2, clipped * 32_767, true);
    });
    return new Blob([view.buffer], { type: "audio/wav" });
  }

  async function slice() {
    await ready;
    if (!fragment || !samples) return;
    const part = samples.subarray(
      Math.round(span.start * hz),
      Math.round(span.end * hz),
    );
    shape = peaks(part, canvas.width);
    URL.revokeObjectURL(player.src);
    player.src = URL.createObjectURL(wav(part));
    player.loop = true;
    player.playbackRate = rate;
  }

  function edit(change: () => void) {
    const before = JSON.stringify(entry());
    change();
    if (JSON.stringify(entry()) === before) return;
    edits += 1;
    undone = 0;
    changed();
  }

  function undo() {
    if (edits === 0) return;
    edits -= 1;
    undone += 1;
    session()?.undo();
    changed();
  }

  function redo() {
    if (undone === 0) return;
    undone -= 1;
    edits += 1;
    session()?.redo();
    changed();
  }

  const remove = () => {
    edit(() => session()?.clearWord(index(), word));
  };
  const dispute = () => {
    edit(() => session()?.toggleDisputed(index(), word));
  };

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
    const row = document.querySelectorAll("ol > li").item(rowIndex);
    if (row instanceof HTMLElement) row.focus();
  }

  function refresh() {
    const current = entry();
    if (!fragment || !current) {
      close();
      return;
    }
    attach();
    const { text, tokens } = fragment;
    if (words.childElementCount === 0) {
      words.replaceChildren(
        ...tokens.map((token, at) => {
          const button = document.createElement("button");
          button.type = "button";
          button.tabIndex = 0;
          button.textContent = text.slice(token.startIndex, token.endIndex);
          button.addEventListener("focus", () => {
            select(at);
          });
          button.addEventListener("click", () => {
            button.focus();
            select(at);
          });
          button.addEventListener("keydown", (event) => {
            const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
            if (step === undefined) return;
            event.preventDefault();
            event.stopPropagation();
            focusWord(at + step);
          });
          return button;
        }),
      );
    }
    words.querySelectorAll("button").forEach((button, at) => {
      const timed = current.words?.[at];
      button.ariaPressed = String(at === word);
      button.classList.toggle("timed", Boolean(timed));
      button.classList.toggle("untimed", !timed);
      button.classList.toggle("disputed", timed?.disputed === true);
      button.dataset["timing"] = timed ? "set" : "unset";
      button.title = timed ? "Timing set" : "No timing";
    });
    find("#word-undo", HTMLButtonElement).disabled = edits === 0;
    find("#word-redo", HTMLButtonElement).disabled = undone === 0;
    for (const radio of radios) {
      radio.checked = radio.value === (current.segment ?? "reading");
    }
    shown = current;
    draw();
  }

  function focusWord(at: number) {
    words.querySelectorAll("button").item(at)?.focus();
  }

  function select(at: number) {
    word = at;
    pending = undefined;
    const timed = shown?.words?.[at];
    if (timed) player.currentTime = timed.start - span.start;
    refresh();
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
    edits = 0;
    undone = 0;
    shape = [];
    roughPlayer.pause();
    roughPlayer.controls = false;
    panel.hidden = false;
    modeChanged(true);
    void slice();
    words.replaceChildren();
    refresh();
    focusWord(0);
  }

  function setEnd() {
    const current = entry();
    if (!current) return;
    const to = Math.min(now(), span.end);
    const from =
      pending ??
      current.words?.[word]?.start ??
      current.words?.slice(0, word).findLast((item) => item !== null)?.end ??
      span.start;
    const at = word;
    pending = undefined;
    word = Math.min(word + 1, (fragment?.tokens.length ?? 1) - 1);
    edit(() => session()?.setWord(index(), at, from, to));
    refresh();
    focusWord(word);
  }

  function setStart() {
    pending = Math.min(now(), span.end);
    const timed = entry()?.words?.[word];
    if (timed) {
      const from = pending;
      edit(() => session()?.setWord(index(), word, from, timed.end));
    }
  }

  function togglePlay() {
    if (player.paused) void player.play();
    else player.pause();
  }

  function nudge(seconds: number) {
    const next = player.currentTime + seconds;
    player.currentTime = Math.min(Math.max(next, 0), length() - 0.001);
  }

  find("#word-undo", HTMLButtonElement).addEventListener("click", undo);
  find("#word-redo", HTMLButtonElement).addEventListener("click", redo);

  speed.addEventListener("change", () => {
    rate = Number(speed.value);
    player.playbackRate = rate;
    speed.blur();
  });
  segment.addEventListener("change", (event) => {
    const radio = event.target;
    if (!(radio instanceof HTMLInputElement)) return;
    const { value } = radio;
    if (
      value === "reading" ||
      value === "chanting" ||
      value === "chanting-reverb"
    ) {
      edit(() => session()?.setSegment(index(), value));
    }
    radio.blur();
  });
  panel.addEventListener("click", (event) => {
    event.stopPropagation();
  });
  const seek = (event: PointerEvent) => {
    const ratio = Math.min(Math.max(event.offsetX / canvas.clientWidth, 0), 1);
    player.currentTime = ratio * length();
  };
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    seek(event);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.buttons === 1) seek(event);
  });
  find("#word-start", HTMLButtonElement).addEventListener("click", setStart);
  find("#word-end", HTMLButtonElement).addEventListener("click", setEnd);
  find("#word-disputed", HTMLButtonElement).addEventListener("click", dispute);
  find("#word-remove", HTMLButtonElement).addEventListener("click", remove);
  find("#word-play", HTMLButtonElement).addEventListener("click", togglePlay);
  find("#close", HTMLButtonElement).addEventListener("click", close);

  const frame = () => {
    if (fragment) draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  return {
    open,
    close,
    refresh() {
      if (fragment) refresh();
    },
    async load(file: File) {
      samples = undefined;
      const decode = async () => {
        const audio = new OfflineAudioContext(1, 1, hz);
        const buffer = await audio.decodeAudioData(await file.arrayBuffer());
        samples = buffer.getChannelData(0);
      };
      ready = decode();
      await ready;
    },
    handle(event: KeyboardEvent): boolean {
      if (!fragment) return false;
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      )
        return false;
      if (event.ctrlKey || event.metaKey) {
        if (event.code !== "KeyZ") return false;
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return true;
      }
      const actions: Record<string, () => void> = {
        BracketLeft: setStart,
        BracketRight: setEnd,
        KeyD: dispute,
        Delete: remove,
        Backspace: remove,
        Space: togglePlay,
        KeyP: togglePlay,
        Escape: close,
        ArrowLeft: () => {
          nudge(event.shiftKey ? -1 : -0.1);
        },
        ArrowRight: () => {
          nudge(event.shiftKey ? 1 : 0.1);
        },
      };
      const action = actions[event.code];
      if (!action) return false;
      event.preventDefault();
      action();
      return true;
    },
  };
}
