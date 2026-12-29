// Một công ty thử: Supabase riêng, dữ liệu mẫu, một quản trị, hai quản lý dự án, ba nhân viên.
import { makeSeed } from '../src/seed';
import { today } from '../src/logic';
import type { Db } from '../src/types';
import { Player, type Net } from './player';
import { quote, startStack, type Stack } from './stack';

export const TABLES = ['people', 'projects', 'assignments', 'duties', 'trips', 'groups', 'settings', 'customers'] as const;
export const STAFF = [['quantri', 'admin', ''], ['ql1', 'dieuphoi', ''], ['ql2', 'dieuphoi', ''], ['nv1', 'nhanvien', 'kt1'], ['nv2', 'nhanvien', 'kt2'], ['nv3', 'nhanvien', 'kt3']] as const;
export type Who = (typeof STAFF)[number][0];
export const mail = (who: Who) => `${who}@vi-du.test`;

export class World {
  players: Player[] = [];
  /** Lịch sử sau số này là của bài đang chạy, bắt đầu bằng dữ liệu mẫu. */
  since = 0;
  readonly stack: Stack; readonly ids: Record<Who, string>;
  private constructor(stack: Stack, ids: Record<Who, string>) { this.stack = stack; this.ids = ids; }
  static async start(seed: Db | null = makeSeed(today())) {
    const stack = await startStack();
    try {
      if (seed) await fill(stack, seed);
      const ids = {} as Record<Who, string>;
      for (const [who, role, person] of STAFF) ids[who] = await stack.account({ email: mail(who), name: who, role, person });
      return new World(stack, ids);
    } catch (e) { await stack.stop(); throw e; }
  }
  /** Mở phần mềm trên một máy mới và đăng nhập. */
  async join(who: Who, o: { rnd?: () => number; net?: Partial<Net>; name?: string; mode?: 'app' | 'admin' } = {}) {
    const p = new Player(this.stack, mail(who), { name: o.name ?? who, mode: o.mode ?? 'app', ...(o.rnd ? { rnd: o.rnd } : {}) });
    this.players.push(p);
    await p.open();
    await p.login();
    Object.assign(p.net, o.net);
    return p;
  }
  async phone(owner: Player, { blocked = false } = {}) {
    const p = new Player(this.stack, owner.email, { name: `điện thoại của ${owner.name}`, mode: 'web' });
    if (blocked) p.idb = null;
    this.players.push(p);
    await p.open();
    await p.pair(owner);
    return p;
  }
  /** Tắt mọi máy. Database và tài khoản giữ nguyên. */
  leave() { for (const p of this.players) p.kill(); this.players = []; }
  /** Dữ liệu trên máy chủ, không qua phân quyền. */
  async data(): Promise<Db> {
    const [r] = await this.stack.sql<Record<string, unknown>>(`select ${TABLES.map(t => `(select coalesce(json_agg(x), '[]') from public.${t} x) as ${t}`).join(', ')}`);
    return { version: 2, ...r } as unknown as Db;
  }
  /** Đưa database về dữ liệu mẫu, giữ tài khoản. */
  async reset(seed: Db = makeSeed(today())) {
    this.leave();
    await this.stack.exec([...TABLES].reverse().map(t => `delete from public.${t} where true;`).join('\n') + '\nupdate public.accounts set active = true where true; delete from private.admin_machine where true;');
    this.since = (await this.stack.sql<{ n: number }>('select max(seq)::int as n from private.log'))[0].n;
    await fill(this.stack, seed);
  }
  async stop() { this.leave(); await this.stack.stop(); }
}
const fill = (stack: Stack, db: Db) => stack.exec([`delete from public.settings where true;`, ...TABLES.map(t => `insert into public.${t} select r.* from jsonb_array_elements(${quote(db[t])}) x, jsonb_populate_record(null::public.${t}, x) r;`)].join('\n'));
