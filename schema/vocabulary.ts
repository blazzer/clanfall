import { z } from "zod";

/** A word that means something special in the cat world and may puzzle a young reader. */
export const VocabEntrySchema = z.object({
  term: z.string().min(2).max(30),
  /** Other spellings that should link to the same card (plurals are matched automatically). */
  forms: z.array(z.string().min(2).max(30)).max(6).default([]),
  meaning: z.string().min(10).max(220),
});
export type VocabEntry = z.infer<typeof VocabEntrySchema>;

/** episodes/vocabulary.json: words that are true in every episode. Episode-only words live in intro.glossary. */
export const WorldVocabSchema = z.array(VocabEntrySchema).min(1);
export type WorldVocab = z.infer<typeof WorldVocabSchema>;
