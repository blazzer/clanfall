import type { Segment } from "./vocab";
import { VOCAB_SKIP } from "./vocab-scope";

export { VOCAB_SCOPE, VOCAB_SKIP } from "./vocab-scope";

/** Wrap matches inside the given scopes with underlined, clickable spans. Skips anything already interactive. */
export function applyVocab(root: ParentNode, scopeSelector: string, match: (t: string, seen?: Set<string>) => Segment[]): void {
  const SKIP = VOCAB_SKIP;
  root.querySelectorAll<HTMLElement>(scopeSelector).forEach((scope) => {
    const seen = new Set<string>();
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = (n as Text).parentElement;
      if (el && !el.closest(SKIP) && (n as Text).data.trim()) nodes.push(n as Text);
    }
    for (const node of nodes) {
      // Hint lines name meters ("Prey", "Borders"): those are not the cat-world words, so only link people and clans there.
      const hint = node.parentElement?.closest(".hints, .why");
      const segs = match(node.data, seen).map((s) => (hint && s.key?.startsWith("term:world:") ? { text: s.text } : s));
      if (segs.length === 1 && !segs[0]!.key) continue;
      const frag = document.createDocumentFragment();
      for (const s of segs) {
        if (!s.key) {
          frag.append(s.text);
          continue;
        }
        const span = document.createElement("span");
        span.className = "vocab";
        span.dataset.profile = s.key;
        span.textContent = s.text;
        frag.append(span);
      }
      node.replaceWith(frag);
    }
  });
}
