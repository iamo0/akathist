export function readBlocks(root: Element): string[] {
  const inline = new Set(
    "a b em font i mark small span strong sub sup u wbr".split(" "),
  );
  const skipped = new Set(["script", "style", "template"]);
  const blocks: string[] = [];
  let text = "";

  const flush = () => {
    if (/[\p{L}\p{N}]/u.test(text)) blocks.push(text);
    text = "";
  };
  const walk = (parent: Node) => {
    for (const node of parent.childNodes) {
      if (node instanceof Text) text += node.data;
      if (!(node instanceof Element) || skipped.has(node.localName)) continue;
      if (inline.has(node.localName)) {
        walk(node);
      } else {
        flush();
        walk(node);
        flush();
      }
    }
  };

  walk(root);
  flush();
  return blocks;
}
