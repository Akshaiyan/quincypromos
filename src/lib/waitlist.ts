// The Quincy beta list: people leave their name and email, and we email them when their spot opens.
// Older sign-ups may have a WhatsApp number instead of an email; both are kept.
//
// Storage: Postgres when DATABASE_URL is set (use this on Railway), otherwise a JSON file in
// DATA_DIR (default ./data). The file is fine on your laptop but is wiped on every Railway
// deploy unless DATA_DIR points at a Railway volume.

import { randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const FOUNDING_MEMBERS = 50;

export type Member = {
  id: string; // secret, used to look up your own status
  code: string; // short public code, unused for now
  name: string | null;
  email: string | null;
  phone: string | null; // older sign-ups only
  device: string | null;
  firstJob: string | null;
  referredBy: string | null;
  ticketsUsed: number;
  priority: number;
  consent: boolean;
  createdAt: string;
  invitedAt: string | null;
};

export type Status = {
  id: string;
  memberNo: number; // 1 for the first person ever to join
  founding: boolean;
  total: number;
  createdAt: string;
  invited: boolean;
};

export type JoinInput = {
  email: string;
  name: string;
  consent: boolean;
};

export class JoinError extends Error {
  constructor(public field: string, message: string) {
    super(message);
  }
}

// ---------- validation ----------

export function cleanName(raw: unknown): string | null {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || null;
}

export function cleanEmail(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) {
    throw new JoinError('email', 'That doesn’t look like an email address. Check it and try again.');
  }
  return s;
}

const newId = () => randomBytes(18).toString('base64url');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

// ---------- storage ----------

interface Store {
  all(): Promise<Member[]>; // not-yet-invited first is not guaranteed; callers sort
  byEmail(email: string): Promise<Member | null>;
  byId(id: string): Promise<Member | null>;
  byCode(code: string): Promise<Member | null>;
  insert(m: Member): Promise<void>;
  update(m: Member): Promise<void>;
  // Runs fn with no other change to the queue happening at the same time
  exclusive<T>(fn: () => Promise<T>): Promise<T>;
}

class FileStore implements Store {
  private file: string;
  private members: Member[] | null = null;
  private chain: Promise<unknown> = Promise.resolve();

  constructor(dir: string) {
    this.file = path.join(dir, 'waitlist.json');
  }
  private async load() {
    if (this.members) return this.members;
    try {
      this.members = JSON.parse(await fs.readFile(this.file, 'utf8')) as Member[];
    } catch {
      this.members = [];
    }
    return this.members;
  }
  private async save() {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(this.members, null, 2));
    await fs.rename(tmp, this.file);
  }
  async all() { return [...(await this.load())]; }
  async byEmail(email: string) { return (await this.load()).find((m) => m.email === email) ?? null; }
  async byId(id: string) { return (await this.load()).find((m) => m.id === id) ?? null; }
  async byCode(code: string) { return (await this.load()).find((m) => m.code === code) ?? null; }
  async insert(m: Member) { (await this.load()).push(m); await this.save(); }
  async update(m: Member) {
    const list = await this.load();
    const i = list.findIndex((x) => x.id === m.id);
    if (i >= 0) list[i] = m;
    await this.save();
  }
  exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }
}

class PgStore implements Store {
  private pool: import('pg').Pool | null = null;
  private ready: Promise<void> | null = null;

  constructor(private url: string) {}

  private async db() {
    if (!this.pool) {
      const { default: pg } = await import('pg');
      this.pool = new pg.Pool({
        connectionString: this.url,
        ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
        max: 5,
      });
    }
    if (!this.ready) {
      this.ready = this.pool
        .query(`CREATE TABLE IF NOT EXISTS members (
          id text PRIMARY KEY,
          code text UNIQUE NOT NULL,
          name text,
          email text UNIQUE,
          phone text UNIQUE,
          device text,
          first_job text,
          referred_by text,
          tickets_used integer NOT NULL DEFAULT 0,
          priority double precision NOT NULL,
          consent boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          invited_at timestamptz
        )`)
        .then(() => this.pool!.query('ALTER TABLE members ALTER COLUMN name DROP NOT NULL'))
        .then(() => this.pool!.query('ALTER TABLE members ADD COLUMN IF NOT EXISTS email text'))
        .then(() => this.pool!.query('ALTER TABLE members ALTER COLUMN phone DROP NOT NULL'))
        .then(() => this.pool!.query('CREATE UNIQUE INDEX IF NOT EXISTS members_email_key ON members (email)'))
        .then(() => undefined);
    }
    await this.ready;
    return this.pool;
  }
  private row(r: Record<string, unknown>): Member {
    return {
      id: r.id as string,
      code: r.code as string,
      name: (r.name as string) ?? null,
      email: (r.email as string) ?? null,
      phone: (r.phone as string) ?? null,
      device: (r.device as string) ?? null,
      firstJob: (r.first_job as string) ?? null,
      referredBy: (r.referred_by as string) ?? null,
      ticketsUsed: Number(r.tickets_used),
      priority: Number(r.priority),
      consent: Boolean(r.consent),
      createdAt: new Date(r.created_at as string).toISOString(),
      invitedAt: r.invited_at ? new Date(r.invited_at as string).toISOString() : null,
    };
  }
  private async one(sql: string, v: unknown[]) {
    const { rows } = await (await this.db()).query(sql, v);
    return rows[0] ? this.row(rows[0]) : null;
  }
  async all() {
    const { rows } = await (await this.db()).query('SELECT * FROM members');
    return rows.map((r) => this.row(r));
  }
  byEmail(email: string) { return this.one('SELECT * FROM members WHERE email = $1', [email]); }
  byId(id: string) { return this.one('SELECT * FROM members WHERE id = $1', [id]); }
  byCode(code: string) { return this.one('SELECT * FROM members WHERE code = $1', [code]); }
  async insert(m: Member) {
    await (await this.db()).query(
      `INSERT INTO members (id, code, name, email, phone, device, first_job, referred_by, tickets_used, priority, consent, created_at, invited_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [m.id, m.code, m.name, m.email, m.phone, m.device, m.firstJob, m.referredBy, m.ticketsUsed, m.priority, m.consent, m.createdAt, m.invitedAt],
    );
  }
  async update(m: Member) {
    await (await this.db()).query(
      'UPDATE members SET tickets_used = $2, priority = $3, invited_at = $4 WHERE id = $1',
      [m.id, m.ticketsUsed, m.priority, m.invitedAt],
    );
  }
  async exclusive<T>(fn: () => Promise<T>): Promise<T> {
    // One process serves the site, so an in-process queue is enough to keep the maths consistent.
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }
  private chain: Promise<unknown> = Promise.resolve();
}

let store: Store | null = null;
export function getStore(): Store {
  if (!store) {
    store = process.env.DATABASE_URL
      ? new PgStore(process.env.DATABASE_URL)
      : new FileStore(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
  }
  return store;
}
export const storageKind = () => (process.env.DATABASE_URL ? 'postgres' : 'file');

// ---------- members ----------

const byJoinOrder = (list: Member[]) =>
  [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.priority - b.priority);

function statusOf(m: Member, list: Member[]): Status {
  const memberNo = byJoinOrder(list).findIndex((x) => x.id === m.id) + 1;
  return {
    id: m.id,
    memberNo,
    founding: memberNo <= FOUNDING_MEMBERS,
    total: list.length,
    createdAt: m.createdAt,
    invited: Boolean(m.invitedAt),
  };
}

export type JoinResult =
  | (Status & { existing: false })
  // That email is already on the list. Without checking it's really them, we only say so.
  | { existing: true; founding: boolean; invited: boolean };

export async function join(input: JoinInput): Promise<JoinResult> {
  const name = cleanName(input.name);
  if (!name) throw new JoinError('name', 'Add your name so we know who to email.');
  const email = cleanEmail(input.email);
  if (!input.consent) throw new JoinError('consent', 'Tick the box so we can email you about the beta.');

  const s = getStore();
  return s.exclusive(async () => {
    const existing = await s.byEmail(email);
    if (existing) {
      const st = statusOf(existing, await s.all());
      return { existing: true, founding: st.founding, invited: st.invited };
    }
    const list = await s.all();
    const maxPriority = list.reduce((mx, m) => Math.max(mx, m.priority), 0);
    let code = newCode();
    while (list.some((m) => m.code === code)) code = newCode();
    const member: Member = {
      id: newId(),
      code,
      name,
      email,
      phone: null,
      device: null,
      firstJob: null,
      referredBy: null,
      ticketsUsed: 0,
      priority: Math.floor(maxPriority) + 1,
      consent: true,
      createdAt: new Date().toISOString(),
      invitedAt: null,
    };
    await s.insert(member);
    const status = statusOf(member, [...list, member]);
    notifyQuincy(member, status).catch(() => undefined);
    return { ...status, existing: false as const };
  });
}

export async function statusFor(id: string): Promise<Status | null> {
  const s = getStore();
  const m = await s.byId(id);
  return m ? statusOf(m, await s.all()) : null;
}

export async function exportCsv() {
  const list = byJoinOrder(await getStore().all());
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['member_no', 'name', 'email', 'phone', 'joined', 'invited'];
  const lines = list.map((m, i) =>
    [i + 1, m.name, m.email, m.phone, m.createdAt, m.invitedAt].map(esc).join(','),
  );
  return [head.join(','), ...lines].join('\n');
}

// Optional: tell Quincy about each new sign-up.
async function notifyQuincy(m: Member, st: Status) {
  const url = process.env.QUINCY_WEBHOOK_URL;
  if (!url) return;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(process.env.QUINCY_WEBHOOK_SECRET ? { authorization: `Bearer ${process.env.QUINCY_WEBHOOK_SECRET}` } : {}),
      },
      body: JSON.stringify({
        event: 'waitlist.joined',
        // They've agreed to be emailed about the beta; nobody has asked to be called
        callRequested: false,
        email: m.email,
        name: m.name,
        memberNo: st.memberNo,
        founding: st.founding,
        joinedAt: m.createdAt,
      }),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(t);
  }
}
