// When things happen in the 3D reveal, in seconds. Shared by the picture (world.ts) and the words and sounds (Screen3D.tsx).

// From the moment answering closes: the balls take off one after another. Then the scene waits for 正解発表.
export const LAUNCH = 1.1;
export const FLY = 1.5;
export const flyGap = (n: number) => Math.min(0.25, 3 / Math.max(1, n)); // so that they all land in about the same time, few tables or many
export const DOWN = 1.1; // and back down to the ice when the question is over (each up to .32 later)
export const LANDED = LAUNCH + 3 + FLY; // the last one is down by now
export const SKIM = LANDED + 0.3; // full: the camera flies past the answers

// From 正解発表: the needle searches, the lights go out, the answer lands, the closest table turns gold.
export const CUTS = {
  full: { needle: 0.3, dark: 3.4, boom: 4.8, win: 7, back: 11.7, end: 13.3 },
  short: { needle: 0.2, dark: 2.2, boom: 3, win: 4.6, back: 9.3, end: 10.8 },
};
// win – back: the camera stays with the closest table for its routine (ROUTINE)
export const ROUTINE = { flip: 0.3, spin: 1.35, twirl: 4.65, end: 5.6 }; // seconds after it turns gold; toykit.ts acts it out, moves3d.ts has its sounds
// a free question, from 正解発表: a drumroll, the answer (some dance, the snow comes down on the others), and the camera back
export const FREE = { done: 2, back: 8 };
// 途中経過, from its start: the friends go up in a puff of snow, nameless ones drop in worst first (at GapChart's and gap_show.mp3's
// times), and once the band is lit they feel it
export const GAPS = { drop: 1.2, over: 1.4, fall: 0.45, feel: 3.3 };
export type Cut = keyof typeof CUTS;
// The ending: a title, each table for a while, then 「Merry Christmas」 for as long as it is left on
export const ENDING = { head: 5, all: 54, tail: 4 };
export const endingStep = (n: number) => Math.min(3.4, Math.max(1.8, ENDING.all / Math.max(1, n)));

// The 特別賞 on /screen3d: from the press, the camera takes off after a star, over the forest and a saddle in the
// mountains, down a pass and out before the castle, and the title's show begins. (sfx r3_journey is made on these.)
export const TAKEOFF = 1.25, SADDLE = 4.1, REVEAL = 6.9, CASTLE_LEAD = 9;
// The 特別賞 with several tables equally close (three/duel.ts), from the start of its drumroll: they are down on the stage,
// the bell, and from there they fight without a break; rush, how long they take to be at each other.
// From the end of the drumroll: boom, the last blow; end, the winner's show begins. (sfx r3_blow is made on these; r3_scuffle is `bout` seconds of the fight, one after another.)
export const DUEL = { land: 1.65, bell: 2.6, rush: 0.3, bout: 1.45, boom: 1.5, end: 3.2 };
export const LAST_CARD = 2; // seconds 「最終問題」 stands in the dial before the countdown is shown there

// The lobby: a table has sent its team name. Its friend leaps from the table to the middle of the room and stands there on
// a board with the name; r3_name (scripts/sfx/make-reveal3d.mjs) is made on UP.
export const CALL = { up: 0.6, stay: 2.1, brief: 0.9, back: 0.55 }; // seconds; brief: when others are waiting for their turn
export const CALL_LOOKS = 5; // ways to arrive, in turn: each with its own path and trick, board colour and sparks

// The 賞品 (three/gift.ts), from the press: the present lands on its stand, opens, and what it is can be read.
// more: what comes with it (「A＋B」) follows out of the box.
export const GIFT = { land: 0.75, open: 1.75, words: 2.35, more: 4 };
