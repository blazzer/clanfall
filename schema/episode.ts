import { z } from "zod";

export const MeterKeySchema = z.enum(["food", "unity", "strength", "honor"]);
export type MeterKey = z.infer<typeof MeterKeySchema>;

export const MetersSchema = z.object({
  food: z.number(),
  unity: z.number(),
  strength: z.number(),
  honor: z.number(),
});
export type Meters = z.infer<typeof MetersSchema>;

export type Condition =
  | { meter: MeterKey; op: "<" | "<=" | ">" | ">="; value: number }
  | { relation: string; op: "<" | "<=" | ">" | ">="; value: number }
  | { trust: string; op: "<" | "<=" | ">" | ">="; value: number }
  | { flag: string }
  | { notFlag: string }
  | { alive: string }
  | { dead: string }
  | { turned: string }
  | { notTurned: string }
  | { all: Condition[] }
  | { any: Condition[] };

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({
      meter: MeterKeySchema,
      op: z.enum(["<", "<=", ">", ">="]),
      value: z.number(),
    }),
    z.object({
      relation: z.string().min(1),
      op: z.enum(["<", "<=", ">", ">="]),
      value: z.number(),
    }),
    z.object({
      trust: z.string().min(1),
      op: z.enum(["<", "<=", ">", ">="]),
      value: z.number(),
    }),
    z.object({ flag: z.string().min(1) }),
    z.object({ notFlag: z.string().min(1) }),
    z.object({ alive: z.string().min(1) }),
    z.object({ dead: z.string().min(1) }),
    z.object({ turned: z.string().min(1) }),
    z.object({ notTurned: z.string().min(1) }),
    z.object({ all: z.array(ConditionSchema) }),
    z.object({ any: z.array(ConditionSchema) }),
  ]),
);

const meterDelta = z.number().min(-25).max(25);
const relationDelta = z.number().min(-40).max(40);
const trustDelta = z.number().min(-30).max(30);

export type Effects = {
  meters?: Partial<Record<MeterKey, number>>;
  relations?: Record<string, number>;
  trust?: Record<string, number>;
  setFlags?: string[];
  clearFlags?: string[];
  kill?: string[];
  delayed?: { inTurns: number; text: string; effects: Omit<Effects, "delayed"> };
};

const EffectsBaseFields = {
  meters: z.record(MeterKeySchema, meterDelta).optional(),
  relations: z.record(z.string(), relationDelta).optional(),
  trust: z.record(z.string(), trustDelta).optional(),
  setFlags: z.array(z.string()).optional(),
  clearFlags: z.array(z.string()).optional(),
  kill: z.array(z.string()).optional(),
};

export const EffectsWithoutDelayedSchema = z.object(EffectsBaseFields);

export const EffectsSchema: z.ZodType<Effects> = z.lazy(() =>
  z.object({
    ...EffectsBaseFields,
    delayed: z
      .object({
        inTurns: z.number().int().positive(),
        text: z.string().min(1),
        effects: EffectsWithoutDelayedSchema,
      })
      .optional(),
  }),
);

export const ChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  effects: EffectsSchema,
  historical: z.boolean().optional(),
  after: z.string().optional(),
  obvious: z.boolean().optional(),
  why: z.string().optional(),
  /** Plain-words version of the label for the Explain panel. Must not reveal effects. */
  plain: z.string().min(1).max(120).optional(),
});
export type Choice = z.infer<typeof ChoiceSchema>;

export const SpeakerSchema = z.enum([
  "deputy",
  "healer",
  "scout",
  "elder",
  "envoy",
  "warrior",
  "kit",
]);

export const CardSchema = z.object({
  id: z.string().min(1),
  speaker: SpeakerSchema,
  speakerFaction: z.string().optional(),
  speakerLeader: z.string().optional(),
  speakerCompanion: z.string().optional(),
  text: z.string().min(1),
  lesson: z.string().optional(),
  /** The same situation retold in plain words for an 8-year-old, for the Explain panel. No new facts. */
  plain: z.string().min(1).max(320).optional(),
  choices: z.array(ChoiceSchema).min(2).max(3),
});
export type Card = z.infer<typeof CardSchema>;

export const BeatSchema = CardSchema.extend({
  turn: z.number().int().positive(),
  /**
   * Optional: this version of the beat plays only when these hold. Several beats may share a turn;
   * the first eligible one in file order plays, so the last one for a turn must be unconditional.
   */
  conditions: z.array(ConditionSchema).optional(),
});
export type Beat = z.infer<typeof BeatSchema>;

export const PoolCardSchema = CardSchema.extend({
  weight: z.number().positive(),
  conditions: z.array(ConditionSchema).optional(),
  once: z.boolean().optional(),
});
export type PoolCard = z.infer<typeof PoolCardSchema>;

export const EndingSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  text: z.string().min(1),
  bonus: z.number(),
  conditions: z.array(ConditionSchema).optional(),
  /** @deprecated Prefer collapseMeter; kept for one-ending legacy fixtures during migration. */
  collapse: z.boolean().optional(),
  collapseMeter: MeterKeySchema.optional(),
  leaderFalls: z.boolean().optional(),
});
export type Ending = z.infer<typeof EndingSchema>;

export const CompanionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.enum(["deputy", "friend", "healer", "sibling", "envoy"]),
  historicalFate: z.enum(["survived", "died"]),
  memorial: z.string().min(1),
  blurb: z.string().min(1).optional(),
  /** Longer in-world background shown in the profile popup (1-3 short sentences). */
  background: z.string().min(1).optional(),
  canTurn: z.boolean().optional(),
  trust: z.number().min(0).max(100).optional(),
  turnsWhen: ConditionSchema.optional(),
  onTurn: EffectsWithoutDelayedSchema.omit({ kill: true }).optional(),
  turnLine: z.string().min(1).optional(),
  historicallyTurned: z.boolean().optional(),
  /** What this companion cares about and why they could turn (in-world). Required when canTurn. */
  motive: z.string().min(1).max(200).optional(),
  onDeath: EffectsWithoutDelayedSchema.omit({ kill: true }),
});
export type Companion = z.infer<typeof CompanionSchema>;

export const SimStatsSchema = z.object({
  randomSurvivalRate: z.number(),
  historySurvivalRate: z.number(),
  historyScore: z.number(),
  bestScore: z.number(),
  bestBeatsHistoryBy: z.number(),
  bestDiffersFromHistory: z.boolean(),
  medianLength: z.number(),
  endingReachCounts: z.record(z.string(), z.number()),
  companionDeathReachable: z.record(z.string(), z.boolean()).optional(),
  historicalCompanionDeathRates: z.record(z.string(), z.number()).optional(),
  companionSurvivalReachable: z.record(z.string(), z.boolean()).optional(),
  companionTurnReachable: z.record(z.string(), z.boolean()).optional(),
  historicalTurnRates: z.record(z.string(), z.number()).optional(),
});
export type SimStats = z.infer<typeof SimStatsSchema>;

export const EpisodeSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1),
  turns: z.number().int().min(8).max(14),
  factions: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        startRelation: z.number().optional(),
        leader: z
          .object({
            name: z.string().min(1),
            look: z.string().min(1).optional(),
            blurb: z.string().min(1).optional(),
            background: z.string().min(1).optional(),
            /** Optional id for portrait keying; defaults to faction id. */
            id: z.string().min(1).optional(),
            role: z.string().min(1).optional(),
          })
          .optional(),
      }),
    )
    .min(1),
  intro: z
    .object({
      trueStoryFrom: z.string().min(1),
      premise: z.string().min(1),
      goal: z.string().min(1),
      /** One line shown under the title on the episode list. */
      tagline: z.string().min(1).max(100).optional(),
      yourClan: z.object({
        blurb: z.string().min(1),
        background: z.string().min(1).optional(),
      }),
      /** Who the player is: shown when the player clicks or hovers the avatar. */
      you: z.string().min(1).optional(),
      rivals: z.array(
        z.object({
          factionId: z.string().min(1),
          blurb: z.string().min(1),
        }),
      ),
      map: z.string().min(1).optional(),
      /** Story words a kid may not know (a crown, a council stone), explained in the world's own terms. */
      glossary: z
        .array(z.object({ term: z.string().min(1).max(30), meaning: z.string().min(1).max(220) }))
        .optional(),
    })
    .optional(),
  startMeters: MetersSchema,
  companions: z.array(CompanionSchema).min(2).max(4).optional(),
  beats: z.array(BeatSchema).min(1),
  pool: z.array(PoolCardSchema),
  endings: z.array(EndingSchema).min(1),
  tutorial: z.boolean().optional(),
  reveal: z.object({
    mode: z.enum(["history", "story"]).optional(),
    realEvent: z.string().min(1),
    when: z.string().min(1),
    where: z.string().min(1),
    factionMap: z.record(z.string(), z.string()),
    companionMap: z.record(z.string(), z.string()).optional(),
    whatHappened: z.string().min(1),
    whatTheyCouldntKnow: z.string().min(1),
    beatNotes: z.record(z.string(), z.string()),
    sources: z.array(
      z.object({
        title: z.string().min(1),
        url: z.string().url(),
      }),
    ),
  }),
  review: z.object({
    status: z.enum(["draft", "approved"]),
    reviewer: z.string().optional(),
    date: z.string().optional(),
    notes: z.string().optional(),
    clues: z
      .array(
        z.object({
          id: z.string().min(1),
          cardId: z.string().min(1),
          text: z.string().min(1),
        }),
      )
      .optional(),
  }),
  computed: z
    .object({
      historyScore: z.number(),
      stats: SimStatsSchema,
      validatorVersion: z.string(),
    })
    .optional(),
});
export type Episode = z.infer<typeof EpisodeSchema>;
