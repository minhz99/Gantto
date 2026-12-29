// IndexedDB tối thiểu cho bộ thử: đủ những gì src/offline.ts dùng, dữ liệu còn lại khi phần mềm bị tắt ngang.
export function fakeIndexedDB() {
  const kept = new Map<string, unknown>(), copy = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  const store = {
    get: (k: string) => ({ result: copy(kept.get(k)) }),
    put: (v: unknown, k: string) => { kept.set(k, copy(v)); return { result: k }; },
    delete: (k: string) => { kept.delete(k); return { result: undefined }; },
  };
  const db = {
    createObjectStore() {}, close() {},
    transaction() {
      const t: { objectStore(): typeof store; oncomplete?: () => void } = { objectStore: () => store };
      setTimeout(() => t.oncomplete?.(), 0);
      return t;
    },
  };
  return { open() { const r: { result: typeof db; onupgradeneeded?: () => void; onsuccess?: () => void } = { result: db }; setTimeout(() => { r.onupgradeneeded?.(); r.onsuccess?.(); }, 0); return r; } };
}
