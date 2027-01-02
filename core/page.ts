export function readBlocks(
  root: Element,
  selectors: string[] = [],
  pieces: { node: Text; start: number }[][] = [],
): string[] {
  const inline = new Set(
    "a b em font i mark small span strong sub sup u wbr".split(" "),
  );
  const skipped = new Set(["script", "style", "template"]);
  const blocks: string[] = [];
  let text = "";
  let selector = "";
  let parts: { node: Text; start: number }[] = [];

  const flush = () => {
    if (/[\p{L}\p{N}]/u.test(text)) {
      blocks.push(text);
      selectors.push(selector);
      pieces.push(parts);
    }
    text = "";
    parts = [];
  };
  const walk = (parent: Node, name: string) => {
    for (const node of parent.childNodes) {
      if (node instanceof Text) {
        parts.push({ node, start: text.length });
        text += node.data;
        selector = name;
      }
      if (!(node instanceof Element) || skipped.has(node.localName)) continue;
      if (inline.has(node.localName)) {
        walk(node, name);
      } else {
        flush();
        const own = [node.localName, ...node.classList].join(".");
        walk(node, node.localName === "br" ? name : own);
        flush();
      }
    }
  };

  walk(root, root.localName);
  flush();
  return blocks;
}
