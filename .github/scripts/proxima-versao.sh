#!/usr/bin/env bash
# Tag de versão deste commit: a que ele já tiver (vX.Y.Z) ou a próxima. A
# próxima é a versão do package.json, se ela for maior que a última tag; senão,
# a última tag com o último número + 1 (ex.: v0.3.0 → v0.3.1).
set -euo pipefail

current=$(git tag --points-at HEAD | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -n1 || true)
if [ -n "$current" ]; then
  echo "$current"
  exit 0
fi

pkg=$(node -p "require('./package.json').version")
last=$(git tag --list 'v[0-9]*' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sed 's/^v//' | sort -V | tail -n1 || true)

if [ -z "$last" ]; then
  next=$pkg
elif [ "$pkg" != "$last" ] && [ "$(printf '%s\n%s\n' "$last" "$pkg" | sort -V | tail -n1)" = "$pkg" ]; then
  next=$pkg
else
  IFS=. read -r major minor patch <<< "$last"
  next="$major.$minor.$((patch + 1))"
fi
echo "v$next"
