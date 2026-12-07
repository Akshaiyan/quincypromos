// The Quincy beta waitlist: who's in the queue, their place in it, and their golden tickets.
//
// Storage: Postgres when DATABASE_URL is set (use this on Railway), otherwise a JSON file in
// DATA_DIR (default ./data). The file is fine on your laptop but is wiped on every Railway
// deploy unless DATA_DIR points at a Railway volume.
//
// Queue maths: everyone has a `priority` number; lower is nearer the front. Your place is how
// many people who haven't been invited yet have a lower number, plus one. A golden ticket moves
// both people 25% closer to the front, like Monzo's waitlist.

import { randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const TICKETS_PER_MEMBER = 3;

export type Member = {
  id: string; // secret, used to look up your own status
  code: string; // public, used in your golden ticket link
  name: string;
  phone: string;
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
  code: string;
  name: string;
  position: number; // 0 once invited
  total: number;
  ticketsLeft: number;
  createdAt: string;
  invited: boolean;
};

export type JoinInput = {
  name: string;
  phone: string;
  device?: string | null;
  firstJob?: string | null;
  ticket?: string | null;
  consent: boolean;
};

export class JoinError extends Error {
  constructor(public field: string, message: string) {
    super(message);
  }
}

// ---------- validation ----------

export function cleanName(raw: unknown): string {
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) throw new JoinError('name', 'Tell Quincy what to call you.');
  return name;
}

// Accepts UK numbers written the usual ways (07700 900123, +44 7700 900123, 0044…) and any
// international number that starts with +. Returns +<digits>.
export function cleanPhone(raw: unknown): string {
  let s = String(raw ?? '').replace(/[\s().-]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  else if (s.startsWith('0')) s = `+44${s.slice(1)}`;
  else if (/^\d/.test(s)) s = `+${s}`;
  if (!/^\+\d{8,15}$/.test(s)) throw new JoinError('phone', 'That doesn’t look like a WhatsApp number. Try it with the country code, like +44 7700 900123.');
  return s;
}

const DEVICES = new Set(['iphone', 'android', 'other']);

const newId = () => randomBytes(18).toString('base64url');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

// ---------- storage ----------

interface Store {
  all(): Promise<Member[]>; // not-yet-invited first is not guaranteed; callers sort
  byPhone(phone: string): Promise<Member | null>;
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
  async byPhone(phone: string) { return (await this.load()).find((m) => m.phone === phone) ?? null; }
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
          name text NOT NULL,
          phone text UNIQUE NOT NULL,
          device text,
          first_job text,
          referred_by text,
          tickets_used integer NOT NULL DEFAULT 0,
          priority double precision NOT NULL,
          consent boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          invited_at timestamptz
        )`)
        .then(() => undefined);
    }
    await this.ready;
    return this.pool;
  }
  private row(r: Record<string, unknown>): Member {
    return {
      id: r.id as string,
      code: r.code as string,
      name: r.name as string,
      phone: r.phone as string,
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
  byPhone(phone: string) { return this.one('SELECT * FROM members WHERE phone = $1', [phone]); }
  byId(id: string) { return this.one('SELECT * FROM members WHERE id = $1', [id]); }
  byCode(code: string) { return this.one('SELECT * FROM members WHERE code = $1', [code]); }
  async insert(m: Member) {
    await (await this.db()).query(
      `INSERT INTO members (id, code, name, phone, device, first_job, referred_by, tickets_used, priority, consent, created_at, invited_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [m.id, m.code, m.name, m.phone, m.device, m.firstJob, m.referredBy, m.ticketsUsed, m.priority, m.consent, m.createdAt, m.invitedAt],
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

// ---------- queue ----------

const waiting = (list: Member[]) => list.filter((m) => !m.invitedAt).sort((a, b) => a.priority - b.priority);

function statusOf(m: Member, list: Member[]): Status {
  const queue = waiting(list);
  const position = m.invitedAt ? 0 : queue.findIndex((x) => x.id === m.id) + 1;
  return {
    id: m.id,
    code: m.code,
    name: m.name,
    position,
    total: queue.length,
    ticketsLeft: Math.max(0, TICKETS_PER_MEMBER - m.ticketsUsed),
    createdAt: m.createdAt,
    invited: Boolean(m.invitedAt),
  };
}

// Move someone 25% closer to the front: from place p to place floor(0.75p), slotting in just
// ahead of whoever is there now.
function moveCloser(m: Member, list: Member[]) {
  const queue = waiting(list);
  const p = queue.findIndex((x) => x.id === m.id) + 1;
  if (p <= 1) return;
  const target = Math.max(1, Math.floor(p * 0.75));
  if (target >= p) return;
  const at = queue[target - 1].priority;
  const before = target >= 2 ? queue[target - 2].priority : at - 2;
  m.priority = (before + at) / 2;
}

export type JoinResult =
  | (Status & { existing: false; boosted: boolean })
  // Someone typed a number that's already in the queue. Without checking it's really them,
  // we only say where that number is, never the name, card or golden ticket.
  | { existing: true; position: number; total: number; invited: boolean };

export async function join(input: JoinInput): Promise<JoinResult> {
  const name = cleanName(input.name);
  const phone = cleanPhone(input.phone);
  if (!input.consent) throw new JoinError('consent', 'Quincy needs your OK to message you on WhatsApp.');
  const device = input.device && DEVICES.has(input.device) ? input.device : null;
  const firstJob = input.firstJob ? String(input.firstJob).replace(/\s+/g, ' ').trim().slice(0, 200) || null : null;
  const ticket = input.ticket ? String(input.ticket).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) : null;

  const s = getStore();
  return s.exclusive(async () => {
    const existing = await s.byPhone(phone);
    if (existing) {
      const st = statusOf(existing, await s.all());
      return { existing: true, position: st.position, total: st.total, invited: st.invited };
    }

    const list = await s.all();
    const maxPriority = list.reduce((mx, m) => Math.max(mx, m.priority), 0);
    let code = newCode();
    while (list.some((m) => m.code === code)) code = newCode();

    const member: Member = {
      id: newId(),
      code,
      name,
      phone,
      device,
      firstJob,
      referredBy: null,
      ticketsUsed: 0,
      priority: Math.floor(maxPriority) + 1,
      consent: true,
      createdAt: new Date().toISOString(),
      invitedAt: null,
    };

    let boosted = false;
    const referrer = ticket ? list.find((m) => m.code === ticket) ?? null : null;
    if (referrer && referrer.phone !== phone && referrer.ticketsUsed < TICKETS_PER_MEMBER) {
      member.referredBy = referrer.code;
      const withNew = [...list, member];
      moveCloser(member, withNew);
      if (!referrer.invitedAt) moveCloser(referrer, withNew);
      referrer.ticketsUsed += 1;
      boosted = true;
    }

    await s.insert(member);
    if (boosted && referrer) await s.update(referrer);
    const status = statusOf(member, [...list, member]);
    notifyQuincy(member, status).catch(() => undefined);
    return { ...status, existing: false as const, boosted };
  });
}

export async function statusFor(id: string): Promise<Status | null> {
  const s = getStore();
  const m = await s.byId(id);
  return m ? statusOf(m, await s.all()) : null;
}

export async function ticketInfo(code: string) {
  const clean = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const m = clean ? await getStore().byCode(clean) : null;
  if (!m) return { valid: false as const };
  const left = Math.max(0, TICKETS_PER_MEMBER - m.ticketsUsed);
  return { valid: left > 0, name: m.name.split(' ')[0], left };
}

export async function exportCsv() {
  const list = await getStore().all();
  const queue = waiting(list);
  const rows = [...queue, ...list.filter((m) => m.invitedAt)];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['position', 'name', 'phone', 'device', 'first_job', 'referred_by', 'golden_ticket', 'tickets_used', 'joined', 'invited'];
  const lines = rows.map((m) =>
    [m.invitedAt ? '' : queue.indexOf(m) + 1, m.name, m.phone, m.device, m.firstJob, m.referredBy, m.code, m.ticketsUsed, m.createdAt, m.invitedAt]
      .map(esc)
      .join(','),
  );
  return [head.join(','), ...lines].join('\n');
}

// Optional: tell Quincy about each new sign-up so it can message them on WhatsApp straight away.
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
        name: m.name,
        phone: m.phone,
        device: m.device,
        firstJob: m.firstJob,
        position: st.position,
        total: st.total,
        referredBy: m.referredBy,
        joinedAt: m.createdAt,
      }),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(t);
  }
}
