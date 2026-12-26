#!/usr/bin/env bash
# Chạy trên GitHub Actions: đưa bộ cài vừa dựng lên nhánh phat-hanh rồi tạo Release cùng phiên bản.
# scripts/github-release.sh <thư mục do scripts/release.mjs chuẩn bị>
# Phiên bản đã phát hành thì giữ nguyên, để một số phiên bản luôn là đúng một bộ cài.
set -euo pipefail
new=$(cd "$1" && pwd)
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
version_of() { node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).version'; }

version=$(version_of < "$new/latest.json")
[ "$version" = "$(version_of < src-tauri/tauri.conf.json)" ] || { echo "::error::Bộ cài không cùng phiên bản với mã nguồn."; exit 1; }
if gh release view "v$version" --json tagName >/dev/null 2>&1; then echo "Bản $version đã phát hành, không ghi đè."; exit 0; fi

git fetch -q origin '+refs/heads/phat-hanh*:refs/remotes/origin/phat-hanh*'
old=$(git show origin/phat-hanh:latest.json 2>/dev/null | version_of || true)
if [ "$old" = "$version" ]; then
  # Đã có bản cùng số, dựng từ lần trước hoặc bằng scripts/local-release.mjs. Dùng lại đúng file đó.
  git archive origin/phat-hanh | tar x -C "$tmp"
else
  cp "$new"/* "$tmp/"
fi

files=()
for pair in gantto:windows-x86_64 gantto-admin:admin; do
  name="${pair%%:*}_${version}_x64-setup.exe"
  node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).platforms[process.argv[2]].signature' "$tmp/latest.json" "${pair#*:}" > "$tmp/$name.sig"
  node scripts/check-signature.mjs "$tmp/$name"
  rm "$tmp/$name.sig"
  (cd "$tmp" && sha256sum "$name" > "$name.sha256")
  files+=("$tmp/$name" "$tmp/$name.sha256")
done

if [ "$old" != "$version" ]; then
  export GIT_INDEX_FILE="$tmp.index"
  git --work-tree="$tmp" add -A -f .
  commit=$(git -c user.name=github-actions -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit-tree "$(git write-tree)" -m "Bộ cài $version")
  unset GIT_INDEX_FILE
  rm -f "$tmp.index"
  git push -qf origin "$commit:refs/heads/phat-hanh"
fi

target=$(git log -1 --format=%H -G'"version":' -- src-tauri/tauri.conf.json)
gh release create "v$version" "${files[@]}" "$tmp/latest.json" \
  --target "$target" --title "Gantto $version" --notes-file "$tmp/README.md" --latest
