/** 16×16 masks: 0 empty, 1 outline, 2 fill, 3 accent, 4 eye, 5 belly */

export type Mask = number[][];

function parse(rows: string[]): Mask {
  return rows.map((r) =>
    r.split("").map((c) => {
      if (c === ".") return 0;
      if (c === "#") return 1;
      if (c === "o") return 2;
      if (c === "+") return 3;
      if (c === "*") return 4;
      if (c === "~") return 5;
      return 0;
    }),
  );
}

export const CAT_HEAD = parse([
  "................",
  "..#..........#..",
  ".#o#........#o#.",
  ".#oo########oo#.",
  ".#oooooooooooo#.",
  ".#oo*ooooo*ooo#.",
  ".#oooooooooooo#.",
  ".#oooo++oooooo#.",
  ".#oooooooooooo#.",
  ".#ooo~~~~~~ooo#.",
  "..#oooooooooo#..",
  "...##########...",
  "................",
  "................",
  "................",
  "................",
]);

export const DOG_HEAD = parse([
  "................",
  ".##..........##.",
  "#oo#........#oo#",
  "#ooo########ooo#",
  "#oooooooooooooo#",
  "#ooo*ooooo*oooo#",
  "#oooooooooooooo#",
  "#oooo++++oooooo#",
  "#oooooooooooooo#",
  "#oooo~~~~~~oooo#",
  ".#oooooooooooo#.",
  "..############..",
  "................",
  "................",
  "................",
  "................",
]);

export const BODY = parse([
  "................",
  "................",
  "................",
  "....########....",
  "...#oooooooo#...",
  "...#oo~~~~oo#...",
  "...#oooooooo#...",
  "...#oooooooo#...",
  "....#oooooo#....",
  ".....#oooo#.....",
  "......####......",
  "................",
  "................",
  "................",
  "................",
  "................",
]);

export const TAIL_CAT = parse([
  "................",
  ".............#..",
  "............#o#.",
  "...........#oo#.",
  "..........#oo#..",
  ".........#oo#...",
  "........#oo#....",
  ".......#oo#.....",
  "......#oo#......",
  ".....#oo#.......",
  "....####........",
  "................",
  "................",
  "................",
  "................",
  "................",
]);

export const TAIL_DOG = parse([
  "................",
  "................",
  "..........####..",
  ".........#oooo#.",
  "........#oooooo#",
  ".......#oooooo#.",
  "......#oooooo#..",
  ".....#oooo#.....",
  "....####........",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
]);

export type Role =
  | "deputy"
  | "healer"
  | "scout"
  | "elder"
  | "envoy"
  | "warrior"
  | "kit";

export const ROLE_MARK: Record<Role, { ear?: boolean; scar?: boolean; herb?: boolean }> = {
  deputy: {},
  healer: { herb: true },
  scout: {},
  elder: {},
  envoy: {},
  warrior: { scar: true },
  kit: {},
};
