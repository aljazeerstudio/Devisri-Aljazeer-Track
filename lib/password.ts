import 'server-only';
import { randomInt } from 'node:crypto';
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export const tempPassword = () => Array.from({ length: 12 }, () => CHARS[randomInt(CHARS.length)]).join('') + randomInt(10);
export const weak = (p: string) => p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p);
