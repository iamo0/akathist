import { describe, expect, test } from "bun:test";

import { hashFragment, identifyFragments } from "./fragments";

describe("fragments", () => {
  test("ignores stress marks, case, punctuation, and spacing in the hash", () => {
    const plain = hashFragment("радуйся невесто моя");

    expect(hashFragment("  Ра\u0301дуйся,\n Неве\u0300сто —\u00A0моя!")).toBe(
      plain,
    );
    expect(hashFragment("радуйся невесто твоя")).not.toBe(plain);
  });

  test("keeps й and ё distinct from и and е", () => {
    expect(hashFragment("й")).not.toBe(hashFragment("и"));
    expect(hashFragment("ё")).not.toBe(hashFragment("е"));
    expect(hashFragment("и\u0306")).toBe(hashFragment("й"));
    expect(hashFragment("\u0450 \u045D")).toBe(hashFragment("е и"));
  });

  test("ignores soft hyphens", () => {
    expect(hashFragment("Бого\u00ADродице")).toBe(hashFragment("Богородице"));
  });

  test("produces the documented hash for a known text", () => {
    expect(hashFragment("Ра\u0301дуйся, Неве\u0301сто!")).toBe(
      "e78d2e15f4040e25",
    );
  });

  test("numbers identical fragments in document order", () => {
    const fragments = identifyFragments([
      "Аминь.",
      "* * *",
      "Слава",
      "ами\u0301нь",
    ]);

    expect(fragments.map(({ text, occurrence }) => [text, occurrence])).toEqual(
      [
        ["Аминь.", 0],
        ["Слава", 0],
        ["ами\u0301нь", 1],
      ],
    );
  });
});
