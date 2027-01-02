import type { Timings } from "../core/timings";
import { follow, type FollowEvent, showsJump, startFollowing } from "./follow";
import { createLookup } from "./lookup";
import { mapPage } from "./ranges";

interface Options {
  text: Element;
  audio: HTMLAudioElement;
  timings: Timings;
  jump: HTMLButtonElement;
}

export function mountPlayer({ text, audio, timings, jump }: Options) {
  const page = mapPage(text);
  const lookup = createLookup(page.fragments, timings);
  const supported = "highlights" in CSS;
  const stop = new AbortController();
  const { signal } = stop;
  let state = startFollowing;
  let line: Range | undefined;
  let fallback: Element | null = null;
  let shown = "";
  let expected = window.scrollY;
  let frame = 0;

  const visible = () => {
    if (!line) return true;
    const box = line.getBoundingClientRect();
    return box.bottom > 0 && box.top < window.innerHeight * 0.8;
  };
  const dispatch = (event: FollowEvent) => {
    state = follow(state, event);
    jump.hidden = !showsJump(state);
  };
  const scroll = () => {
    if (!line) return;
    const { top } = line.getBoundingClientRect();
    window.scrollBy({
      top: top - window.innerHeight / 3,
      behavior: "instant",
    });
    expected = window.scrollY;
  };

  const paint = (words: Range[], lines: Range[]) => {
    if (supported) {
      CSS.highlights.set("word", new Highlight(...words));
      CSS.highlights.set("line", new Highlight(...lines));
      return;
    }
    fallback?.classList.remove("playing");
    fallback = line?.startContainer.parentElement ?? null;
    fallback?.classList.add("playing");
  };

  const update = () => {
    const active = lookup(audio.currentTime);
    const key = JSON.stringify(active);
    if (key === shown) return;
    shown = key;
    const previous = line;
    line = active ? page.lines[active.fragment] : undefined;
    const words = active?.words ?? [];
    const block = words.length
      ? page.join(active?.fragment ?? 0, words[0] ?? 0, words.at(-1) ?? 0)
      : undefined;
    paint(block ? [block] : [], line && active?.words === null ? [line] : []);
    if (document.hidden) return;
    if (line && line !== previous && state.following) scroll();
    dispatch({ type: "visibility", visible: visible() });
  };

  const tick = () => {
    update();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  audio.addEventListener("seeked", update, { signal });
  audio.addEventListener("timeupdate", update, { signal });
  window.addEventListener(
    "scroll",
    () => {
      if (Math.abs(window.scrollY - expected) > 2) {
        dispatch({ type: "scrolled" });
      }
      dispatch({ type: "visibility", visible: visible() });
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) return;
      shown = "";
      const following = state.following;
      state = { ...state, following: false };
      update();
      state = { ...state, following };
      dispatch({ type: "returned", visible: visible() });
    },
    { signal },
  );
  jump.addEventListener(
    "click",
    () => {
      scroll();
      dispatch({ type: "jumped" });
    },
    { signal },
  );
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: document.title,
    });
  }

  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
  };
}
