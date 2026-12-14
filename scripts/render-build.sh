#!/bin/sh
# Production build for Render, which starts every deploy without .next but keeps
# $XDG_CACHE_HOME. Next's compiler cache is kept there, so a later deploy only
# rebuilds what changed.
#
# Render build command:
#   npm ci --include=dev --legacy-peer-deps && sh scripts/render-build.sh
set -e

saved="${XDG_CACHE_HOME:-$HOME/.cache}/next-build"

if [ -d "$saved" ]; then
  mkdir -p .next/cache
  cp -R "$saved/." .next/cache/
  echo "Restored the Next.js build cache"
fi

npm run build

# Replaced, not merged, so it does not grow with every deploy.
rm -rf "$saved"
mkdir -p "$saved"
cp -R .next/cache/. "$saved/"
# Webpack's leftover copies of its own index.
find "$saved" -name "*.old" -delete
