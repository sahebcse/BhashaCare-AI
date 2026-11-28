#!/usr/bin/env bash
# QA entry (plan.md §7-Phase 5). Delegates to the cross-platform Node runner
# so `npm run qa` behaves identically on Linux, macOS and Windows.
set -euo pipefail
exec node scripts/qa.mjs "$@"
