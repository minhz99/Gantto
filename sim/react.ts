// Thay cho React trong bộ thử: không vẽ gì, chỉ cho đọc trạng thái và nghe khi trạng thái đổi.
const nothing = () => {};
export function useSyncExternalStore<T>(listen: (f: () => void) => unknown, get: () => T): T {
  const hook = (globalThis as { onStore?: (listen: (f: () => void) => unknown, get: () => unknown) => void }).onStore;
  hook?.(listen, get);
  return get();
}
export const useEffect = nothing, useState = nothing, useRef = nothing, useMemo = nothing, useCallback = nothing;
