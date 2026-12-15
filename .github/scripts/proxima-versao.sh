#!/usr/bin/env bash
# Escolhe a tag da próxima release: a versão do package.json, se ela for maior
# que a última tag vX.Y.Z; senão, a última tag com o último número + 1.
# Não imprime nada se o commit atual já tem uma tag de versão.
set -euo pipefail

if git tag --points-at HEAD | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$'; then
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
