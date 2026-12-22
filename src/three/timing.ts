// When things happen in the 3D reveal, in seconds. Shared by the picture (world.ts) and the words and sounds (Screen3D.tsx).

// From the moment answering closes: the balls take off one after another. Then the scene waits for 正解発表.
export const LAUNCH = 1.1;
export const FLY = 1.5;
export const flyGap = (n: number) => Math.min(0.25, 3 / Math.max(1, n)); // so that they all land in about the same time, few tables or many
export const LANDED = LAUNCH + 3 + FLY; // the last one is down by now
export const SKIM = LANDED + 0.3; // full: the camera flies past the answers

// From 正解発表: the needle searches, the lights go out, the answer lands, the closest table turns gold.
export const CUTS = {
  full: { needle: 0.3, dark: 3.4, boom: 4.8, win: 7, back: 9.4, end: 11 },
  short: { needle: 0.2, dark: 2.2, boom: 3, win: 4.6, back: 6.5, end: 8 },
};
export type Cut = keyof typeof CUTS;

// The 特別賞 on /screen3d: from the press, the camera takes off after a star, over the forest and a saddle in the
// mountains, down a pass and out before the castle, and the title's show begins. (sfx r3_journey is made on these.)
export const TAKEOFF = 1.25, SADDLE = 4.1, REVEAL = 6.9, CASTLE_LEAD = 9;
