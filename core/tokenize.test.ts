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
    expect(words("Слава Отцу\u00A0и\nСыну")).toEqual([
      "Слава",
      "Отцу",
      "и",
      "Сыну",
    ]);
  });

  test("excludes surrounding punctuation from words", () => {
    expect(words("«Радуйся, (Невесто)!»")).toEqual(["Радуйся", "Невесто"]);
  });

  test("keeps combining acute and grave accents inside a word", () => {
    expect(words("Го\u0301споди моя\u0300")).toEqual([
      "Го\u0301споди",
      "моя\u0300",
    ]);
  });

  test("keeps й and ё unchanged, precomposed or decomposed", () => {
    const text = "мой ё мои\u0306 е\u0308";

    expect(words(text)).toEqual(["мой", "ё", "мои\u0306", "е\u0308"]);
  });

  test("treats і and ѣ as letters", () => {
    expect(words("мі\u0301ръ вѣ\u0301ра")).toEqual([
      "мі\u0301ръ",
      "вѣ\u0301ра",
    ]);
  });

  test("keeps a soft hyphen inside a word", () => {
    expect(words("Бого\u00ADродице")).toEqual(["Бого\u00ADродице"]);
  });

  test("keeps a hyphenated word as one token", () => {
    expect(words("по-русски кто\u2010то")).toEqual([
      "по-русски",
      "кто\u2010то",
    ]);
  });

  test("does not treat a spaced dash as a word", () => {
    expect(words("Бог - любы — есть")).toEqual(["Бог", "любы", "есть"]);
  });

  test("reports offsets that slice back to the token text", () => {
    const text = "  Ра\u0301дуйся, по-русски!";
    const tokens = tokenize(text);

    expect(tokens).toHaveLength(2);
    for (const token of tokens) {
      expect(text.slice(token.startIndex, token.endIndex)).toBe(token.text);
    }
  });
});
