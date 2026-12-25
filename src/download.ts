/** Đưa một file cho người dùng lưu về máy. */
export function download(content: BlobPart, name: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }));
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
