import { type Token, tokenize } from "./tokenize";

export interface Fragment {
  text: string;
  tokens: Token[];
  hash: string;
  occurrence: number;
}

const OFFSET_BASIS = 0xcbf29ce484222325n;
const PRIME = 0x100000001b3n;

function normalize(token: string): string {
  return token
    .replaceAll(/[\u0300\u0301\u00AD]/g, "")
    .normalize("NFC")
    .replaceAll("\u0450", "е")
    .replaceAll("\u045D", "и")
    .toLowerCase();
}

function hashTokens(tokens: Token[]): string {
  const source = tokens.map((token) => normalize(token.text)).join(" ");
  let hash = OFFSET_BASIS;
  for (const byte of new TextEncoder().encode(source)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * PRIME);
  }
  return hash.toString(16).padStart(16, "0");
}

export function hashFragment(text: string): string {
  return hashTokens(tokenize(text));
}

export function identifyFragments(texts: string[]): Fragment[] {
  const seen = new Map<string, number>();
  return texts.flatMap((text) => {
    const tokens = tokenize(text);
    if (tokens.length === 0) return [];
    const hash = hashTokens(tokens);
    const occurrence = seen.get(hash) ?? 0;
    seen.set(hash, occurrence + 1);
    return [{ text, tokens, hash, occurrence }];
  });
}
