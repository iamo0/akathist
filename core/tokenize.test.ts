import { describe, expect, test } from "bun:test";

import { tokenize } from "./tokenize";

const words = (text: string) => tokenize(text).map((token) => token.text);

describe("tokenize", () => {
  test("returns no tokens for an empty string", () => {
    expect(tokenize("")).toEqual([]);
  });

  test("returns no tokens for whitespace and punctuation only", () => {
    expect(tokenize(" \n\t«—», … !?")).toEqual([]);
  });

  test("splits words on spaces, non-breaking spaces and line breaks", () => {
    expect(words("Возбра́нный воево́до\u00A0и҆\nгдⷭ҇и")).toEqual([
      "Возбра́нный",
      "воево́до",
      "и҆",
      "гдⷭ҇и",
    ]);
  });

  test("excludes surrounding punctuation from words", () => {
    expect(words("«і҆и҃се, (поми́лꙋй мѧ̀)!»")).toEqual([
      "і҆и҃се",
      "поми́лꙋй",
      "мѧ̀",
    ]);
  });

  test("keeps combining acute and grave accents inside a word", () => {
    expect(words("вѣ́чныѧ мѧ̀")).toEqual(["вѣ́чныѧ", "мѧ̀"]);
  });

  test("keeps source й and synthetic ё forms unchanged", () => {
    const text = "мо́й мои\u0306 ё е\u0308";

    expect(words(text)).toEqual(["мо́й", "мои\u0306", "ё", "е\u0308"]);
  });

  test("treats і and ѣ as letters", () => {
    expect(words("і҆и҃се вѣ́чныѧ")).toEqual(["і҆и҃се", "вѣ́чныѧ"]);
  });

  test("keeps a synthetic soft hyphen inside a source word", () => {
    expect(words("поми\u00ADлꙋй")).toEqual(["поми\u00ADлꙋй"]);
  });

  test("keeps synthetic hyphenated examples as one token", () => {
    expect(words("по-русски кто\u2010то")).toEqual([
      "по-русски",
      "кто\u2010то",
    ]);
  });

  test("does not treat a spaced dash as a word", () => {
    expect(words("і҆и҃се - поми́лꙋй — мѧ̀")).toEqual(["і҆и҃се", "поми́лꙋй", "мѧ̀"]);
  });

  test("reports offsets that slice back to the token text", () => {
    const text = "  і҆и҃се, поми́лꙋй мѧ̀.";
    const tokens = tokenize(text);

    expect(tokens).toHaveLength(3);
    for (const token of tokens) {
      expect(text.slice(token.startIndex, token.endIndex)).toBe(token.text);
    }
  });
});
