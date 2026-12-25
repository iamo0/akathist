export interface Token {
  text: string;
  startIndex: number;
  endIndex: number;
}

const WORD = /[\p{L}\p{N}](?:[\u00AD\u2010\u2011-]?[\p{L}\p{M}\p{N}])*/gu;

export function tokenize(text: string): Token[] {
  return Array.from(text.matchAll(WORD), (match) => ({
    text: match[0],
    startIndex: match.index,
    endIndex: match.index + match[0].length,
  }));
}
