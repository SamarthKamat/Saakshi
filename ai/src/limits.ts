// A public page can call this service, so every caller gets a small allowance and the whole
// service gets a daily cap. Both live in memory: a restart resets them, which is fine for a demo.

export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private readonly max: number, private readonly windowMs: number) {}

  /** true if `key` may make another request now */
  take(key: string, now = Date.now()): boolean {
    const since = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.prune(since);
    return true;
  }

  private prune(since: number) {
    for (const [k, list] of this.hits) if (!list.some((t) => t > since)) this.hits.delete(k);
  }
}

export class DailyBudget {
  private day = '';
  private used = 0;
  constructor(private readonly limit: number) {}

  take(now = new Date()): boolean {
    this.roll(now);
    if (this.used >= this.limit) return false;
    this.used++;
    return true;
  }

  remaining(now = new Date()): number {
    this.roll(now);
    return Math.max(0, this.limit - this.used);
  }

  private roll(now: Date) {
    const d = now.toISOString().slice(0, 10);
    if (d !== this.day) { this.day = d; this.used = 0; }
  }
}
