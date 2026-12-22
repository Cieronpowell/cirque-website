#!/usr/bin/env bash
# Runs a command; if it fails, repeats its last lines as a GitHub error annotation so the
# failure shows on the run's summary page (and through the checks API), not only in the log.
# Usage: scripts/ci/annotate.sh "<step name>" <command> [args...]
set -o pipefail
name="$1"; shift
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
"$@" 2>&1 | tee "$log"
status=${PIPESTATUS[0]}
if [ "$status" -ne 0 ]; then
  # Drop ANSI colours, keep the last 25 lines, and encode newlines for the annotation.
  tail_text="$(sed -E 's/\x1b\[[0-9;]*m//g' "$log" | tail -n 25 | sed -e 's/%/%25/g' -e 's/\r//g' | awk '{printf "%s%%0A", $0}')"
  echo "::error title=${name} failed::${tail_text}"
fi
exit "$status"
