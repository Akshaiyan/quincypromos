// Browser side of the beta sign-up, shared by the form in the hero and the one at the bottom.
// Whichever form you use, both show that you're on the list.

export type Member = {
  id?: string; // missing when the email was already on the list (we don't hand out ids by email)
  invited: boolean;
  answered: boolean;
  emailed: boolean;
  existing: boolean;
  restored: boolean; // shown because this device signed up earlier, not just now
  form: string; // which form was used: hero, bottom or restored
  email?: string; // the address they just used, shown back so typos get spotted
};

const KEY = 'quincy-member';
const SRC = 'quincy-source';
const local = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
const session = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
};

// ---------- where this visit came from (the first link in this visit wins) ----------
function captureSource() {
  if (session.get(SRC)) return;
  const q = new URLSearchParams(location.search);
  let src = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']
    .map((k) => q.get(k)?.trim())
    .filter(Boolean)
    .join(' / ');
  if (!src && q.get('ref')) src = `ref / ${q.get('ref')}`;
  if (!src && document.referrer) {
    try {
      const host = new URL(document.referrer).hostname;
      if (host && host !== location.hostname) src = `referrer / ${host}`;
    } catch { /* not a URL */ }
  }
  session.set(SRC, (src || 'direct').slice(0, 120));
}
captureSource();
export const source = () => session.get(SRC) ?? 'direct';

// ---------- one member state for the whole page ----------
let current: Member | null = null;
const listeners: ((m: Member) => void)[] = [];
const announce = (m: Member) => {
  current = m;
  listeners.forEach((fn) => fn(m));
};
// Calls fn now if someone's already on the list, and again whenever that changes
export function onMember(fn: (m: Member) => void) {
  listeners.push(fn);
  if (current) fn(current);
}
export const member = () => current;

export type JoinOutcome = { ok: true } | { ok: false; error: string; field?: string };

export async function join(email: string, updates: boolean, form: string, trap = ''): Promise<JoinOutcome> {
  try {
    const res = await fetch('/api/join', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, updates, form, source: source(), website: trap }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: out.error ?? 'That didn’t go through. Try again in a minute.', field: out.field };
    if (!out.existing && out.id) local.set(KEY, out.id);
    announce({
      id: out.existing ? undefined : out.id,
      invited: Boolean(out.invited),
      answered: Boolean(out.answered),
      emailed: Boolean(out.emailed),
      existing: Boolean(out.existing),
      restored: false,
      form,
      email,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: 'You look offline. Check your connection and try again.' };
  }
}

export async function answerFirstJob(job: string) {
  const id = current?.id;
  if (!id) return false;
  try {
    const res = await fetch('/api/first-job', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, job }),
    });
    if (res.ok && current) current = { ...current, answered: true };
    return res.ok;
  } catch {
    return false;
  }
}

// The phone's own share sheet; on a computer, copy the link instead
export async function shareQuincy(): Promise<'shared' | 'copied' | 'failed'> {
  const url = `${location.origin}/?ref=share`;
  const text = 'Quincy does the calls, bookings and emails you keep putting off. It’s in private beta:';
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Quincy', text, url });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'failed';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

// Someone who signed up on this device before sees that they're on the list
const saved = local.get(KEY);
if (saved) {
  fetch(`/api/me?id=${encodeURIComponent(saved)}`)
    .then((r) => {
      if (r.status === 404) local.del(KEY);
      return r.ok ? r.json() : null;
    })
    .then((st) => {
      if (st && !current) {
        announce({ id: saved, invited: Boolean(st.invited), answered: Boolean(st.answered), emailed: false, existing: false, restored: true, form: 'restored' });
      }
    })
    .catch(() => undefined);
}
