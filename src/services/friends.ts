import { DAILY_SCALE } from '../game/data';
import type { Era } from '../game/types';

export const FRIEND_LIMIT = 50;
export const TOP = 50;

/** What helping brings each side, by the age of their own city. */
export const helpReward = (era: Era) => ({ coins: 30 * DAILY_SCALE[era], supplies: 20 * DAILY_SCALE[era] });

/** `name` is null for guests. `fresh` marks someone who added the player since they last looked. */
export interface Friend { id: string; name: string | null; era: Era; score: number; helped: boolean; fresh: boolean }
export interface FriendsReply { friends: Friend[] }
export interface HelpReply { rev: number; now: number; reward: { coins: number; supplies: number } }
export interface RankingReply { on: boolean; rank: number | null; top: { name: string; era: Era; score: number; me: boolean }[] }

/** What friends did since the last visit. */
export interface Helped { names: (string | null)[]; coins: number; supplies: number }
/** Reasons to open the list: people who are new in it, and cities that can be helped today. */
export interface FriendNews { helped: Helped | null; waiting: number }
