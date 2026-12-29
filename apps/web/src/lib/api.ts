export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

declare global {
  interface Window {
    __STUDYOS_TEST_CLOCK__?: string;
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  opts?: RequestInit & { json?: unknown }
): Promise<T> {
  const headers = new Headers(opts?.headers);
  if (opts?.json !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (typeof window !== 'undefined' && window.__STUDYOS_TEST_CLOCK__) {
    headers.set('X-StudyOS-Test-Clock', window.__STUDYOS_TEST_CLOCK__);
  }

  const res = await fetch(url, {
    ...opts,
    headers,
    credentials: 'include',
    body: opts?.json !== undefined ? JSON.stringify(opts.json) : opts?.body,
  });

  if (!res.ok) {
    let payload: { code?: string; message?: string } = {};
    try {
      payload = await res.json();
    } catch {
      // ignore non-json error
    }
    throw new ApiError(
      res.status,
      payload.code || `HTTP_${res.status}`,
      payload.message || res.statusText || 'Request failed',
      payload
    );
  }

  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

/** Owner-scoped offline draft storage; cleared automatically on sign-out. */
export function saveOfflineDraft(userId: string, key: string, value: unknown) {
  try {
    localStorage.setItem(`studyos-draft:${userId}:${key}`, JSON.stringify({ savedAt: Date.now(), value }));
  } catch {
    // ignore
  }
}

export function loadOfflineDraft<T>(userId: string, key: string): { savedAt: number; value: T } | null {
  try {
    const raw = localStorage.getItem(`studyos-draft:${userId}:${key}`);
    return raw ? (JSON.parse(raw) as { savedAt: number; value: T }) : null;
  } catch {
    return null;
  }
}

export function clearUserOfflineData(userId?: string) {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('studyos-draft:') && (!userId || k.startsWith(`studyos-draft:${userId}:`)))) {
        keys.push(k);
      }
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
