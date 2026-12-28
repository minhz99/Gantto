// Lưu ảnh chụp ra file: thư mục người dùng chọn trong Cài đặt, chưa chọn thì vào thư mục Gantto trong Tải xuống.
import { DESKTOP } from './backend';
import { freePath, safeName, tauriDisk, type Disk } from './disk';
import { download } from './download';
import { personal, setPersonal } from './personal';

/** Trả về null khi người dùng bấm huỷ. */
export async function pickShots(): Promise<string | null> {
  const dir = __DEMO__ ? 'D:\\Ảnh chụp' : await (await import('@tauri-apps/plugin-dialog')).open({ directory: true, title: 'Thư mục lưu ảnh chụp' });
  if (typeof dir !== 'string') return null;
  setPersonal({ shots: dir });
  return dir;
}

export async function shotsDir(): Promise<string> {
  if (personal().shots) return personal().shots;
  if (!DESKTOP) return 'Tải xuống';
  const path = await import('@tauri-apps/api/path');
  return `${await path.downloadDir()}${path.sep()}Gantto`;
}

/** Thư mục người dùng chọn mà không còn thì báo lỗi, không tự tạo lại ở chỗ khác. Trùng tên thì thêm số, không ghi đè. */
export async function writeShot(disk: Disk, dir: string, own: boolean, name: string, data: Uint8Array): Promise<string> {
  if (!own) await disk.mkdir(dir);
  const path = await freePath(disk, dir.replace(/[\\/]+$/, ''), safeName(name, 'anh-chup.png'));
  await disk.append(path, data);
  return path;
}

/** Trả về đường dẫn file đã lưu. Rỗng là trình duyệt tự tải về, trang web không biết được nằm ở đâu. */
export async function saveShot(blob: Blob, name: string): Promise<string> {
  if (!DESKTOP) { download(blob, name); return ''; }
  return writeShot(await tauriDisk(), await shotsDir(), !!personal().shots, name, new Uint8Array(await blob.arrayBuffer()));
}
