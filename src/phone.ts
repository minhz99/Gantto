// Bản web trên điện thoại, cầm dọc hay xoay ngang. Gantto trên Windows không bao giờ vào chế độ này, kể cả khi thu hẹp cửa sổ.
import { useSyncExternalStore } from 'react';

const query = __WEB__ ? matchMedia('(max-width: 720px), (max-height: 500px) and (pointer: coarse)') : null;
const watch = (f: () => void) => { query?.addEventListener('change', f); return () => query?.removeEventListener('change', f); };
export const usePhone = () => useSyncExternalStore(watch, () => query?.matches ?? false);
