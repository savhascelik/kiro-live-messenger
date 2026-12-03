import { randomBytes } from 'node:crypto';

export function createNonce(): string {
  return randomBytes(32).toString('base64');
}