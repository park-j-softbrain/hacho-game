// What stands for a table: the round friends. Key 5 on /screen3d changes them to the small AI concierges, key 2 back; only
// the one in use is built. (tokens/ has four more designs that weren't chosen: seen on /lab3d only.)
import type { TokenMaker } from "./tokens";
import { createBuddies } from "./tokens/buddy";
import { createRobots } from "./tokens/robot";

export const SKINS = { buddy: createBuddies, robot: createRobots } satisfies Record<string, TokenMaker>;
export type Skin = keyof typeof SKINS;
export const SKIN_KEYS: Record<string, [Skin, string]> = { 2: ["buddy", "キャラクター"], 5: ["robot", "AIコンシェルジュ"] };
