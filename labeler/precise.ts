import type { Fragment } from "../core/fragments";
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
  let anchor = 0;
  let keeping = false;
  let key = "";
  let marked = new Set([0]);
  let pending: number | undefined;
  let span = { start: 0, end: 0 };
  let samples: Float32Array | undefined;
  let ready = Promise.resolve();
  let shape: { min: number; max: number }[] = [];
  let shown: ReturnType<ReturnType<typeof createSession>["block"]>;
  let edits = 0;
  let undone = 0;
  let rate = 1;
  const hz = 44_100;
  const time = find("#time", HTMLElement);
  const length = () => span.end - span.start;
  const now = () => span.start + player.currentTime;

  const entry = () => {
    const at = session()?.fragments.findIndex(
      (other) =>
        other.hash === fragment?.hash &&
        other.occurrence === fragment.occurrence,
    );
    return session()?.block(at ?? -1);
  };
  const index = () => entry()?.index ?? -1;

  const groupAt = (at: number) => {
    const joined = entry()?.joined ?? [];
    let first = at;
    while (first > 0 && joined[first]) first -= 1;
    const group = [first];
    while (joined[first + group.length]) group.push(first + group.length);
    return group;
  };
  const single = () => groupAt(word).length === marked.size && marked.has(word);
  const join = () => {
    edit(() => {
      if (marked.size > 1 && single()) {
        session()?.splitWords(index(), [word]);
      } else session()?.joinWords(index(), [...marked]);
    });
  };

  function choose(at: number, mode: "one" | "range" | "toggle") {
    if (mode === "range") {
      marked = new Set();
      for (let i = Math.min(anchor, at); i <= Math.max(anchor, at); i += 1) {
        marked.add(i);
      }
    } else if (mode === "toggle") {
      if (!marked.delete(at) || marked.size === 0) marked.add(at);
      anchor = at;
    } else {
      marked = new Set([at]);
      anchor = at;
    }
    marked = new Set([...marked].flatMap(groupAt));
    select(marked.has(at) ? at : ([...marked][0] ?? 0));
  }

  const copy = () => {
    edit(() => session()?.copyWords(index(), [...marked]));
  };
  const removeCopy = () => {
    edit(() => session()?.removeCopies(index(), [...marked]));
    word = Math.min(word, (entry()?.order.length ?? 1) - 1);
    marked = new Set([word]);
    anchor = word;
    refresh();
    focusWord(word);
  };

  function bracket(
    context: CanvasRenderingContext2D,
    left: number,
    side: 1 | -1,
    color: string,
  ) {
    const bottom = canvas.height - 22;
    const arm = left + side * 9;
    context.strokeStyle = color;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(arm, 2);
    context.quadraticCurveTo(left, 2, left, 14);
    context.lineTo(left, bottom - 12);
    context.quadraticCurveTo(left, bottom, arm, bottom);
    context.stroke();
  }

  let drag: { edge: "from" | "to"; from: number; to: number } | undefined;

  function active() {
    const current = entry();
    const item = current?.words[word];
    if (!current || !item || pending !== undefined || !single()) return;
    const group = groupAt(word);
    const before = current.words
      .slice(0, group[0])
      .findLast((other) => other !== null);
    const after = current.words
      .slice((group.at(-1) ?? word) + 1)
      .find((other) => other !== null);
    return {
      from: item.start,
      to: item.end,
      min: before?.end ?? span.start,
      max: after?.start ?? span.end,
    };
  }

  function moved(edge: "from" | "to", time: number) {
    const block = active();
    if (!block) return;
    const { min, max } = block;
    const { from, to } = drag ?? block;
    return edge === "from"
      ? { from: Math.min(Math.max(time, min), to - 0.001), to }
      : { from, to: Math.max(Math.min(time, max), from + 0.001) };
  }

  function commit(next: { from: number; to: number }) {
    edit(() => session()?.setWord(index(), word, next.from, next.to));
    refresh();
  }

  function draw() {
    const context = canvas.getContext("2d");
    if (!context || !shown) return;
    const { width, height } = canvas;
    const x = (at: number) => ((at - span.start) / length()) * width;
    const items = shown.words;
    const times = items.flatMap((item) => (item ? [item.start, item.end] : []));
    const chosen = items[word];
    const step = length() > 30 ? 5 : length() > 12 ? 2 : 1;
    const ticks: number[] = [];
    context.clearRect(0, 0, width, height);
    const blocks: string[] = [];
    const own = groupAt(word);
    items.forEach((source, at) => {
      if (!source || shown?.joined[at]) return;
      const item =
        drag && own[0] === at ? { start: drag.from, end: drag.to } : source;
      const picked = marked.has(at);
      const copied = shown?.order.indexOf(shown.order[at] ?? -1) !== at;
      const [fill, edge] = copied
        ? picked
          ? ["#8a5a0088", "#8a5a00"]
          : ["#f6dc9b88", "#c99a2e"]
        : picked
          ? ["#2f6fdb66", "#2f6fdb"]
          : ["#80889033", "#808890"];
      context.fillStyle = fill ?? "";
      context.strokeStyle = edge ?? "";
      context.lineWidth = 2;
      context.beginPath();
      const left = x(item.start);
      context.roundRect(left + 1, 2, x(item.end) - left - 2, height - 24, 8);
      context.fill();
      context.stroke();
      blocks.push(`${item.start}-${item.end}${picked ? "*" : ""}`);
    });
    canvas.dataset["blocks"] = blocks.join(";");
    const grips = drag ?? active();
    if (grips) {
      context.fillStyle = "#2f6fdb";
      for (const at of [grips.from, grips.to]) {
        context.beginPath();
        context.roundRect(x(at) - 4, (height - 22) / 2 - 14, 8, 28, 3);
        context.fill();
      }
    }
    canvas.dataset["handles"] = grips ? `${grips.from},${grips.to}` : "";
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
    if (pending !== undefined) {
      context.fillStyle = "#e0960055";
      const left = x(pending);
      context.fillRect(left, 0, Math.max(0, x(now()) - left), height - 22);
      bracket(context, left, 1, "#e09600");
    }
    canvas.dataset["pending"] = pending === undefined ? "" : String(pending);
    context.fillStyle = "#1f8a4c";
    context.fillRect(x(now()), 0, 2, height);
    canvas.dataset["boundaries"] = times.join(",");
    canvas.dataset["range"] = `${span.start},${span.end}`;
    canvas.dataset["highlight"] = chosen ? `${chosen.start},${chosen.end}` : "";
    canvas.dataset["ticks"] = ticks.join(",");
    canvas.dataset["playhead"] = player.currentTime.toFixed(3);
    time.textContent = `${player.currentTime.toFixed(3)} / ${length().toFixed(3)}`;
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
    if (pending !== undefined) {
      pending = undefined;
      refresh();
      return;
    }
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
    edit(() => {
      for (const at of marked) session()?.clearWord(index(), at);
    });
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
    const { order } = current;
    marked = new Set([...marked].filter((at) => at < order.length));
    if (marked.size === 0) marked.add(word);
    if (key !== order.join()) {
      key = order.join();
      words.replaceChildren(
        ...order.map((token, at) => {
          const { startIndex, endIndex } = tokens[token] ?? {};
          const button = document.createElement("button");
          button.type = "button";
          button.tabIndex = 0;
          button.className = "word";
          button.textContent = text.slice(startIndex, endIndex);
          button.addEventListener("focus", () => {
            if (!keeping) choose(at, "one");
          });
          button.addEventListener("mousedown", (event) => {
            event.preventDefault();
          });
          button.addEventListener("click", (event) => {
            const toggle = event.ctrlKey || event.metaKey;
            keeping = true;
            button.focus();
            keeping = false;
            choose(at, event.shiftKey ? "range" : toggle ? "toggle" : "one");
          });
          button.addEventListener("keydown", (event) => {
            const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
            if (step === undefined) return;
            event.preventDefault();
            event.stopPropagation();
            const next = Math.min(Math.max(at + step, 0), order.length - 1);
            keeping = event.shiftKey;
            focusWord(next);
            keeping = false;
            if (event.shiftKey) choose(next, "range");
          });
          return button;
        }),
      );
    }
    const buttons = [...words.querySelectorAll<HTMLElement>(".word")];
    buttons.forEach((button, at) => {
      const timed = current.words[at];
      button.ariaPressed = String(at === word);
      button.classList.toggle("selected", marked.has(at));
      button.classList.toggle("joined", current.joined[at] === true);
      button.classList.toggle("joins", current.joined[at + 1] === true);
      button.classList.toggle("copied", order.indexOf(order[at] ?? -1) !== at);
      button.classList.toggle("timed", Boolean(timed));
      button.classList.toggle("untimed", !timed);
      button.classList.toggle("disputed", timed?.disputed === true);
      button.dataset["timing"] = timed ? "set" : "unset";
      button.title = timed ? "Timing set" : "No timing";
    });
    for (const id of ["#word-start", "#word-end"]) {
      find(id, HTMLButtonElement).disabled = !single();
    }
    find("#word-join", HTMLButtonElement).disabled = marked.size < 2;
    find("#word-delete-copy", HTMLButtonElement).disabled = ![...marked].some(
      (at) => order.indexOf(order[at] ?? -1) !== at,
    );
    find("#word-undo", HTMLButtonElement).disabled =
      edits === 0 && pending === undefined;
    find("#word-redo", HTMLButtonElement).disabled = undone === 0;
    for (const radio of radios) {
      radio.checked = radio.value === (current.segment ?? "reading");
    }
    shown = current;
    draw();
  }

  function focusWord(at: number) {
    words.querySelectorAll<HTMLElement>(".word").item(at)?.focus();
  }

  function select(at: number) {
    word = at;
    pending = undefined;
    const timed = shown?.words[at];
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
    key = "";
    marked = new Set([0]);
    anchor = 0;
    refresh();
    focusWord(0);
  }

  function setEnd() {
    if (!single()) return;
    const current = entry();
    if (!current) return;
    const to = Math.min(now(), span.end);
    const from =
      pending ??
      current.words[word]?.start ??
      current.words.slice(0, groupAt(word)[0]).findLast((item) => item !== null)
        ?.end ??
      span.start;
    const at = word;
    pending = undefined;
    word = Math.min(
      (groupAt(word).at(-1) ?? word) + 1,
      current.order.length - 1,
    );
    marked = new Set(groupAt(word));
    anchor = word;
    edit(() => session()?.setWord(index(), at, from, to));
    refresh();
    focusWord(word);
  }

  function setStart() {
    if (!single()) return;
    pending = Math.min(now(), span.end);
    const timed = entry()?.words[word];
    if (timed) {
      const from = pending;
      edit(() => session()?.setWord(index(), word, from, timed.end));
    }
    refresh();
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
  const timeAt = (event: PointerEvent) =>
    span.start + (event.offsetX / canvas.clientWidth) * length();
  const edgeAt = (time: number): "from" | "to" | undefined => {
    const block = active();
    if (!block) return;
    const reach = (8 / canvas.clientWidth) * length();
    if (Math.abs(time - block.to) <= reach) return "to";
    if (Math.abs(time - block.from) <= reach) return "from";
    return undefined;
  };
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    const time = timeAt(event);
    const edge = edgeAt(time);
    const block = active();
    if (edge && block) {
      drag = { edge, from: block.from, to: block.to };
      return;
    }
    if (pending === undefined) {
      const hit = shown?.words.findIndex(
        (item) => item && time >= item.start && time <= item.end,
      );
      if (hit !== undefined && hit >= 0) focusWord(hit);
    }
    seek(event);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (drag) {
      const next = moved(drag.edge, timeAt(event));
      if (next) drag = { edge: drag.edge, ...next };
      return;
    }
    canvas.style.cursor = edgeAt(timeAt(event)) ? "col-resize" : "pointer";
    if (event.buttons === 1) seek(event);
  });
  canvas.addEventListener("pointerup", () => {
    const done = drag;
    drag = undefined;
    if (done) commit(done);
  });
  canvas.addEventListener("pointercancel", () => {
    drag = undefined;
  });

  find("#word-start", HTMLButtonElement).addEventListener("click", setStart);
  find("#word-end", HTMLButtonElement).addEventListener("click", setEnd);
  find("#word-disputed", HTMLButtonElement).addEventListener("click", dispute);
  find("#word-join", HTMLButtonElement).addEventListener("click", join);
  find("#word-copy", HTMLButtonElement).addEventListener("click", copy);
  find("#word-delete-copy", HTMLButtonElement).addEventListener(
    "click",
    removeCopy,
  );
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
      const command = event.ctrlKey || event.metaKey;
      if (command && ["Delete", "Backspace"].includes(event.code)) {
        event.preventDefault();
        removeCopy();
        return true;
      }
      if (event.ctrlKey || event.metaKey) {
        if (event.code !== "KeyZ") return false;
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return true;
      }
      const side = { ArrowLeft: -0.025, ArrowRight: 0.025 }[event.code];
      if (event.altKey && side !== undefined) {
        event.preventDefault();
        const edge = event.shiftKey ? "to" : "from";
        const block = active();
        const next = block && moved(edge, block[edge] + side);
        if (next) commit(next);
        return true;
      }
      const actions: Record<string, () => void> = {
        BracketLeft: setStart,
        BracketRight: setEnd,
        KeyD: dispute,
        KeyC: copy,
        KeyM: join,
        Delete: remove,
        Backspace: remove,
        Space: togglePlay,
        KeyP: togglePlay,
        Escape: close,
        ArrowLeft: () => {
          nudge(event.shiftKey ? -1 : -0.025);
        },
        ArrowRight: () => {
          nudge(event.shiftKey ? 1 : 0.025);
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
