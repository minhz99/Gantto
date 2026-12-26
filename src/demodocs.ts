// Hồ sơ giả cho bản xem thử theo tài khoản: đi đủ các bước nộp và tải mà không đụng tới file nào.
import type { User } from './access';
import { backend } from './store';
import { baseName } from './disk';
import type { Engine } from './docs';
import type { Doc, Job, Live, Shown } from './transfer';

export function demoDocs(user: User): Engine {
  let shown: Shown = { docs: null, error: '', jobs: [], live: {}, hubError: '', lost: false };
  const listeners = new Set<() => void>();
  const set = (next: Partial<Shown>) => { shown = { ...shown, ...next }; listeners.forEach(f => f()); };
  const live = (id: string, next: Live) => set({ live: { ...shown.live, [id]: next } });
  const refresh = async () => set({ docs: await (await backend).docs() });
  const play = async (id: string, state: Live['state'], total: number) => {
    for (let i = 0; i <= 20; i++) { live(id, { state, total, done: total * i / 20, error: '' }); await new Promise(r => setTimeout(r, 120)); }
  };
  const drop = async (id: string) => { await (await backend).dropFile(id); await refresh(); };
  void refresh();
  return {
    get: () => shown, subscribe: f => { listeners.add(f); return () => { listeners.delete(f); }; }, refresh, drop, now: () => {}, clearHubError: () => {}, busy: () => false,
    async submit(project, company, from, folder) {
      const name = baseName(from) + (folder ? '.zip' : ''), size = 86_400_000;
      const id = await (await backend).offerFile(project, name, size), job: Job = { id, op: 'gui', project, company, name, size, local: '', saved: '' };
      set({ jobs: [...shown.jobs, job] });
      if (folder) await play(id, 'nen', size);
      await play(id, 'chay', size);
      await (await backend).fileDone('', id, `D:\\Hồ sơ\\${company}\\${name}`);
      set({ jobs: shown.jobs.filter(j => j.id !== id) });
      await refresh();
    },
    async fetchDoc(d: Doc, company) {
      set({ jobs: [...shown.jobs.filter(j => j.id !== d.id), { id: d.id, op: 'tai', project: d.project, company, name: d.name, size: d.size, local: '', saved: '' }] });
      await play(d.id, 'chay', d.size);
      set({ jobs: shown.jobs.map(j => (j.id === d.id ? { ...j, saved: d.name } : j)) });
    },
    cancel: async j => { set({ jobs: shown.jobs.filter(x => x.id !== j.id) }); if (j.op === 'gui') await drop(j.id); },
    async attach(project, company, from, folder) {
      await (await backend).linkFile(user.id, project, baseName(from) + (folder ? '.zip' : ''), 12_300_000, `D:\\Hồ sơ\\${company}`);
      await refresh();
    },
  };
}
