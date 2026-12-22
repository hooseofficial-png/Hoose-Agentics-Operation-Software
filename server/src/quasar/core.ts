// โค้ดที่หน้าเว็บกับ server ใช้ร่วมกัน (public/quasar/data.js): กติกาและ Prompt มีที่เดียว
import * as D from '../../../public/quasar/data.js';
export type Code = { id: string; name: string; about: string; side: 'server' | 'page'; code: string; runs: number; err: string | null };
export type Agent = { id: string; name: string; kind: 'agent' | 'mod'; person: string; role: string; rules: string; skills: string[]; policy: Record<string, boolean>; keys: any[]; sets: string[]; brief: any; at: number; ver?: number; running?: string | null; active?: boolean; uses?: number; level?: number; codes?: Code[]; train: { lessons: string[]; runs: any[]; exam: any[]; mine: string }; [k: string]: any };
const X = D as any;
export const norm: (a: any) => Agent = (a) => X.norm(a);
export const buildPrompt: (a: Agent, lessons?: string[]) => string = X.buildPrompt;
export const { chunk, rowChunks, rowExam, mineQ, meta, clean, hide, str, SCOPES, WORK, SKILLS, MODSK, SITS, PEOPLE, GROUPS, HATS, OUTFITS, TOOLS, EXTRAS, AXES, COLORS, SETMAX } = X;
