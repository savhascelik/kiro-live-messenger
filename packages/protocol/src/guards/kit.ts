import { HANDLE_PATTERN } from '../limits';

declare const TextEncoder: new () => { encode(input: string): { length: number } };

export type Guard<T> = (value: unknown) => value is T;
export type Rec = Record<string, unknown>;

export function isObject(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
export function isStr(v: unknown, min = 0, max = 1000): v is string {
  return typeof v === 'string' && v.length >= min && v.length <= max;
}
export function isInt(v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}
export function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
export function isBool(v: unknown): v is boolean {
  return typeof v === 'boolean';
}
export function isOneOf<T extends string>(v: unknown, list: readonly T[]): v is T {
  return typeof v === 'string' && (list as readonly string[]).includes(v);
}
export function isArrayOf<T>(v: unknown, guard: Guard<T>, max: number): v is T[] {
  return Array.isArray(v) && v.length <= max && v.every((item) => guard(item));
}
export function isHandle(v: unknown): v is string {
  return typeof v === 'string' && HANDLE_PATTERN.test(v);
}
export function isMsgId(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(v);
}
export function isBase64Url(v: unknown, length: number): v is string {
  return typeof v === 'string' && v.length === length && /^[A-Za-z0-9_-]+$/.test(v);
}
export function utf8Bytes(raw: string): number {
  return new TextEncoder().encode(raw).length;
}