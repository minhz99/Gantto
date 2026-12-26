#!/usr/bin/env bash
# Đưa bản đã phát hành sang kho setup-qlda, nơi các máy từ 0.21.0 trở về trước còn hỏi bản mới. Từ bản kế tiếp, ứng dụng hỏi thẳng repo này.
# Chỉ cần chạy cho bản đầu tiên sau 0.21.0: máy cũ lên bản đó rồi tự đi tiếp. Link trong lời mời cũ cũng trỏ tới kho này nên không xoá kho.
# scripts/publish.sh <phiên bản> <thư mục đã clone setup-qlda>
set -euo pipefail
version=$1 public=$(cd "$2" && pwd)
cd "$(dirname "$0")/.."
name="gantto_${version}_x64-setup.exe" fixed=qlda.exe
new=$(mktemp -d)
trap 'rm -rf "$new"' EXIT

git fetch -q origin +phat-hanh:refs/remotes/origin/phat-hanh
git archive origin/phat-hanh | tar x -C "$new"
node -e '
  const [file, version, sig] = process.argv.slice(1), latest = JSON.parse(require("fs").readFileSync(file, "utf8"));
  if (latest.version !== version) throw new Error(`Nhánh phat-hanh đang có bản ${latest.version}, không phải ${version}.`);
  require("fs").writeFileSync(sig, latest.platforms["windows-x86_64"].signature);
' "$new/latest.json" "$version" "$new/$name.sig"
node scripts/check-signature.mjs "$new/$name"

git -C "$public" pull -q --ff-only
find "$public" -maxdepth 1 \( -name '*_x64-setup.exe' ! -name "$name" -o -name '*_x64-setup.exe.sha256' ! -name "$name.sha256" \) -delete
cp "$new/README.md" "$new/latest.json" "$new/$name" "$public/"
[ -f "$new/$name.sha256" ] && cp "$new/$name.sha256" "$public/"
cp "$new/$name" "$public/$fixed" # link trong lời mời trỏ tới tên này
git -C "$public" add -A
git -C "$public" commit -qm "Bản $version"
git -C "$public" push -q origin HEAD:main

# Máy chủ tải giữ bản cũ tối đa 5 phút.
home=https://raw.githubusercontent.com/minhz99/setup-qlda/main
want=$(sha256sum "$new/$name" | cut -d' ' -f1)
for _ in $(seq 14); do
  if curl -fsS "$home/latest.json" | grep -q "\"$version\"" && [ "$(curl -fsS "$home/$name" | sha256sum | cut -d' ' -f1)" = "$want" ] && [ "$(curl -fsS "$home/$fixed" | sha256sum | cut -d' ' -f1)" = "$want" ]; then
    echo "Đã phát hành $version."; exit 0
  fi
  sleep 30
done
echo "Đã đẩy bản $version nhưng chưa tải lại được đúng file." >&2; exit 1
