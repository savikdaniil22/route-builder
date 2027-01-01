export class ApiError extends Error {
  status: number | null; retryAfterMs: number | null; outcome: 'rejected' | 'unknown';
  constructor(message: string, opts: {status?: number | null; retryAfterMs?: number | null; outcome?: 'rejected' | 'unknown'} = {}) {
    super(message); this.name = 'ApiError'; this.status = opts.status ?? null; this.retryAfterMs = opts.retryAfterMs ?? null; this.outcome = opts.outcome ?? 'unknown';
  }
}
