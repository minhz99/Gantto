// Bản cài mới của ứng dụng .exe.
import { unzip } from './zip';

/** Đúng dạng tệp mà bộ cập nhật của Tauri đọc. */
export interface Release { version: string; pub_date: string; platforms: { 'windows-x86_64': { signature: string; url: string } } }
export interface Installer { version: string; exe: Uint8Array; signature: string }

/** a mới hơn b. Phiên bản có dạng 1.2.3. */
export function newer(a: string, b: string): boolean {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > (y[i] ?? 0);
}

/** Lấy file cài và chữ ký từ gói .zip tải ở GitHub. null nếu gói thiếu một trong hai. */
export async function readInstaller(buffer: ArrayBuffer): Promise<Installer | null> {
  const zip = unzip(buffer);
  const name = zip?.names.find(n => /_\d+\.\d+\.\d+_x64-setup\.exe$/.test(n));
  if (!zip || !name) return null;
  const exe = await zip.read(name), signature = await zip.read(`${name}.sig`);
  return exe && signature && { version: /_(\d+\.\d+\.\d+)_x64/.exec(name)![1], exe, signature: new TextDecoder().decode(signature).trim() };
}
