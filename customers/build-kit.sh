#!/usr/bin/env bash
# Build a merchant's kit: the public skill + that merchant's customer files. Never includes credentials.
# Usage: customers/build-kit.sh <merchant-folder> <out.zip>     e.g. customers/build-kit.sh uatp /tmp/PACO-integration-kit.zip
# Name the zip generically (no merchant name): the kit's root and file names outside customer/ must not identify the merchant.
set -euo pipefail
cd "$(dirname "$0")/.."
m="$1"; out="$(realpath -m "$2")"; src="customers/$m"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
git archive HEAD paco-integration | tar -x -C "$tmp"          # tracked files only (no node_modules, no .env)
cp "$src/customer-example.md" "$tmp/paco-integration/customer/"
for f in "$src"/*.html; do
  case "$f" in *.template.html) continue;; esac
  cp "$f" "$tmp/paco-integration/customer/"
done
# Everything merchant-specific stays inside paco-integration/customer/. The root holds only a generic pointer.
[ -f "$src/START-HERE.md" ] && cp "$src/START-HERE.md" "$tmp/paco-integration/customer/"
printf '# PACO integration kit\n\nStart with `paco-integration/customer/START-HERE.md`.\n' > "$tmp/README.md"
if find "$tmp" -name '*.env' -o -name '*.local.html' -o -name '*.pem' | grep -q .; then echo "refusing: secret-looking file in kit" >&2; exit 1; fi
rm -f "$out"; (cd "$tmp" && zip -qr "$out" .)
echo "built $out"
