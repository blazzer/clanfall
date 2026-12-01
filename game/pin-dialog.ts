import { PIN_LENGTH } from "./pin";

export type PinAsk = {
  title: string;
  hint?: string;
  /** Show a "Skip for now" button; resolves "skip". */
  skip?: boolean;
  skipLabel?: string;
  /** Called with the entered PIN; return an error message to keep the dialog open, or null to accept. */
  check?: (pin: string) => string | null;
};

/** A small on-screen keypad (also takes the keyboard). Resolves with the PIN, "skip", or null when cancelled. */
export function askPin(opts: PinAsk): Promise<string | "skip" | null> {
  return new Promise((resolve) => {
    let value = "";
    const el = document.createElement("div");
    el.className = "modal-back";
    el.innerHTML = `<div class="modal pin-modal" role="dialog" aria-label="${opts.title}">
      <h2>${opts.title}</h2>
      ${opts.hint ? `<p class="hint">${opts.hint}</p>` : ""}
      <div class="pin-dots" aria-live="polite"></div>
      <p class="pin-err" role="alert"></p>
      <div class="pin-pad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
          .map((d) => `<button data-d="${d}">${d}</button>`)
          .join("")}
        <button class="secondary" data-back="1">⌫</button>
        <button data-d="0">0</button>
        <button data-ok="1">OK</button>
      </div>
      <div class="actions">
        ${opts.skip ? `<button class="secondary" data-skip="1">${opts.skipLabel ?? "Skip for now"}</button>` : ""}
        <button class="secondary" data-cancel="1">Cancel</button>
      </div>
    </div>`;
    const dots = el.querySelector<HTMLElement>(".pin-dots")!;
    const err = el.querySelector<HTMLElement>(".pin-err")!;
    const paint = () => {
      dots.textContent = Array.from({ length: PIN_LENGTH }, (_, i) => (i < value.length ? "●" : "○")).join(" ");
    };
    const done = (r: string | "skip" | null) => {
      window.removeEventListener("keydown", onKey, true);
      el.remove();
      resolve(r);
    };
    const submit = () => {
      if (value.length !== PIN_LENGTH) {
        err.textContent = `Enter ${PIN_LENGTH} digits.`;
        return;
      }
      const bad = opts.check?.(value) ?? null;
      if (bad) {
        err.textContent = bad;
        value = "";
        paint();
        return;
      }
      done(value);
    };
    const press = (d: string) => {
      if (value.length < PIN_LENGTH) value += d;
      err.textContent = "";
      paint();
      if (value.length === PIN_LENGTH) submit();
    };
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") {
        value = value.slice(0, -1);
        paint();
      } else if (e.key === "Enter") submit();
      else if (e.key === "Escape") done(null);
      else return;
      e.stopPropagation();
      e.preventDefault();
    };
    el.querySelectorAll<HTMLButtonElement>("[data-d]").forEach((b) => (b.onclick = () => press(b.dataset.d!)));
    el.querySelector<HTMLButtonElement>("[data-back]")!.onclick = () => {
      value = value.slice(0, -1);
      paint();
    };
    el.querySelector<HTMLButtonElement>("[data-ok]")!.onclick = submit;
    el.querySelector<HTMLButtonElement>("[data-cancel]")!.onclick = () => done(null);
    const skip = el.querySelector<HTMLButtonElement>("[data-skip]");
    if (skip) skip.onclick = () => done("skip");
    window.addEventListener("keydown", onKey, true);
    paint();
    document.body.appendChild(el);
  });
}
