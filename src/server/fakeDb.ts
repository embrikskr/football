/**
 * A tiny in-memory stand-in for the supabase-js query builder, covering only
 * what handler.ts uses. Rows are deep-copied in and out, like a real database.
 */
type Row = Record<string, unknown>;
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const KEYS: Record<string, string> = { leagues: "id", memberships: "user_id", matches: "id", match_orders: "id", invites: "code", parked: "club_id" };

export function fakeDb(users: Record<string, string> = {}) {
  const tables: Record<"leagues" | "memberships" | "matches" | "match_orders" | "invites" | "parked", Row[]> = { leagues: [], memberships: [], matches: [], match_orders: [], invites: [], parked: [] };
  let serial = 0;
  let clock = 0;

  class Query implements PromiseLike<{ data: unknown; error: { message: string } | null }> {
    private filters: ((r: Row) => boolean)[] = [];
    private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
    private payload: Row[] | Row = [];
    private ignoreDup = false;
    private sort?: { col: string; asc: boolean };
    private max?: number;
    private one: "" | "single" | "maybe" = "";
    private returning = false;
    constructor(private table: string) {}
    select() {
      if (this.op !== "select") this.returning = true;
      return this;
    }
    eq(col: string, v: unknown) {
      this.filters.push((r) => r[col] === v);
      return this;
    }
    in(col: string, vs: unknown[]) {
      this.filters.push((r) => vs.includes(r[col]));
      return this;
    }
    order(col: string, o: { ascending: boolean }) {
      this.sort = { col, asc: o.ascending };
      return this;
    }
    limit(n: number) {
      this.max = n;
      return this;
    }
    single() {
      this.one = "single";
      return this;
    }
    maybeSingle() {
      this.one = "maybe";
      return this;
    }
    insert(rows: Row | Row[]) {
      this.op = "insert";
      this.payload = Array.isArray(rows) ? rows : [rows];
      return this;
    }
    upsert(rows: Row | Row[], o: { ignoreDuplicates?: boolean } = {}) {
      this.op = "upsert";
      this.payload = Array.isArray(rows) ? rows : [rows];
      this.ignoreDup = !!o.ignoreDuplicates;
      return this;
    }
    delete() {
      this.op = "delete";
      return this;
    }
    update(patch: Row) {
      this.op = "update";
      this.payload = patch;
      return this;
    }
    private run(): { data: unknown; error: { message: string } | null } {
      const t = tables[this.table as keyof typeof tables];
      const key = KEYS[this.table]!;
      const match = (r: Row) => this.filters.every((f) => f(r));
      if (this.op === "insert" || this.op === "upsert") {
        for (const raw of this.payload as Row[]) {
          const defaults: Row = this.table === "leagues" ? { version: 0, finished: false } : this.table === "matches" ? { done: false, ai: {} } : {};
          const r: Row = { ...defaults, created_at: ++clock, ...copy(raw) };
          if (this.table === "match_orders") r.id = ++serial;
          const existing = t.findIndex((x) => x[key] === r[key]);
          if (existing >= 0) {
            if (this.op === "insert") return { data: null, error: { message: "duplicate key" } };
            if (!this.ignoreDup) t[existing] = { ...t[existing], ...r };
          } else t.push(r);
        }
        return { data: null, error: null };
      }
      if (this.op === "delete") {
        const keep = t.filter((r) => !match(r));
        t.splice(0, t.length, ...keep);
        return { data: null, error: null };
      }
      if (this.op === "update") {
        const hit = t.filter(match);
        for (const r of hit) Object.assign(r, copy(this.payload as Row));
        return { data: this.returning ? copy(hit) : null, error: null };
      }
      let rows = t.filter(match);
      if (this.sort) {
        const { col, asc } = this.sort;
        rows = [...rows].sort((a, b) => ((a[col] as number) - (b[col] as number)) * (asc ? 1 : -1));
      }
      if (this.max !== undefined) rows = rows.slice(0, this.max);
      if (this.one === "single") return rows.length === 1 ? { data: copy(rows[0]), error: null } : { data: null, error: { message: "not one row" } };
      if (this.one === "maybe") return { data: rows[0] ? copy(rows[0]) : null, error: null };
      return { data: copy(rows), error: null };
    }
    then<A, B>(ok?: ((v: { data: unknown; error: { message: string } | null }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
      return Promise.resolve(this.run()).then(ok, bad);
    }
  }

  return {
    tables,
    from: (table: string) => new Query(table),
    auth: {
      getUser: async (token: string) => (users[token] ? { data: { user: { id: users[token], email: `${token}@example.com` } }, error: null } : { data: { user: null }, error: { message: "bad token" } }),
    },
  };
}
