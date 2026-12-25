// Bản mới của ứng dụng .exe. Địa chỉ kho nằm trong src-tauri/tauri.conf.json.

/** `schema` do scripts/release.mjs ghi thêm: bản nâng cấp database mà bản cài này cần. */
export interface Release { version: string; date: string; schema: string }

/** Nhân viên chỉ thấy bản mới khi database đã đủ cho bản đó, nếu không cài xong sẽ phải chờ quản trị nâng cấp.
    Quản trị thì thấy ngay, vì phải cài trước mới nâng cấp được. */
export const offered = (r: Release | null, admin: boolean, schema: string) => (r && (admin || schema >= r.schema) ? r : null);
