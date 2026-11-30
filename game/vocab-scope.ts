/** Story text only. Keywords inside choice cards stay plain so a tap chooses the card. */
export const VOCAB_SCOPE = ".vscope, .card-panel .text, .card-panel .lesson";

/** Skip anything already interactive, plus choice buttons (taps must pick the choice). */
export const VOCAB_SKIP = ".vocab, [data-profile], canvas, kbd, .glossary strong, .speaker, .rel-bar, .choices";
