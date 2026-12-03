export interface UserRecord {
  handle: string;
  publicKey: string;
  createdAt: number;
  searchable: boolean;
  allowNudges: boolean;
  contacts: string[];
  requestsIn: string[];
  blocked: string[];
}

export interface Store {
  byHandle(handle: string): UserRecord | undefined;
  byKey(publicKey: string): UserRecord | undefined;
  create(record: UserRecord): void;
  /** Applies fn to the stored record and schedules persistence. */
  update(handle: string, fn: (record: UserRecord) => void): void;
  searchable(prefix: string, limit: number): UserRecord[];
  flush(): Promise<void>;
}

export function isUserRecord(v: unknown): v is UserRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  const strings = (x: unknown) => Array.isArray(x) && x.every((s) => typeof s === 'string');
  return (
    typeof r['handle'] === 'string' &&
    typeof r['publicKey'] === 'string' &&
    typeof r['createdAt'] === 'number' &&
    typeof r['searchable'] === 'boolean' &&
    typeof r['allowNudges'] === 'boolean' &&
    strings(r['contacts']) &&
    strings(r['requestsIn']) &&
    strings(r['blocked'])
  );
}