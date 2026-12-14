#!/bin/sh
# Stop hook: before Claude hands back, lint and run the unit tests if code has
# uncommitted changes. On failure, exit 2 sends the output back to Claude.
# stop_hook_active is true when Claude is already continuing because of this
# hook - let it stop then, so a failure it can't fix never loops.
[ "$(jq -r '.stop_hook_active // false')" = "true" ] && exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0

[ -n "$(git status --porcelain -- app components hooks lib tests scripts types migrations middleware.ts instrumentation.js package.json)" ] || exit 0

if ! out=$(npx --no-install biome lint 2>&1); then
  printf 'npm run lint failed - fix before finishing:\n%s\n' "$(printf '%s' "$out" | tail -40)" >&2
  exit 2
fi
# Same files as `npm test`; the spec reporter lists failures at the end.
if ! out=$(node --test --test-reporter=spec "tests/unit/**/*.test.mjs" 2>&1); then
  printf 'npm test failed - fix before finishing:\n%s\n' "$(printf '%s' "$out" | tail -40)" >&2
  exit 2
fi
exit 0
