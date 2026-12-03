#!/usr/bin/env bash
# One command: build the hub and run every test in all three projects.
# Needs Node 22+ and Playwright with Chromium (only for tests, never to use the tools).
set -u
cd "$(dirname "$0")"
fail=0
run() { echo; echo "== $1"; shift; "$@" || { echo "FAILED: $*"; fail=1; }; }
[ -f finals-hub/build.mjs ] && run "finals-hub build" node finals-hub/build.mjs
for p in finals-hub game-portfolio celeste-wavedash-calculator; do
  if ls "$p"/tests/*.test.mjs >/dev/null 2>&1; then
    run "$p tests" node --test --test-concurrency=1 "$p"/tests/*.test.mjs
  else
    echo; echo "== $p: no tests yet"
  fi
done
echo; [ "$fail" = 0 ] && echo "ALL PASSED" || echo "SOME FAILED"
exit $fail
