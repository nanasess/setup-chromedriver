#!/usr/bin/env bash
# Verify the version warnings of the action with real browsers, on any platform.
# Chrome 131 must be on PATH, next to another Chrome in the default location.
#
# Environment:
#   CHROME_PATH    the Chrome 131 binary
set -euo pipefail

fail() {
  echo "::error::$1"
  exit 1
}

# run <chromedriver-version> <chromeapp>: sets $log to the output of the action.
run() {
  echo "== chromedriver-version='$1' chromeapp='$2'"
  log=$(env "INPUT_CHROMEDRIVER-VERSION=$1" "INPUT_CHROMEAPP=$2" \
    node dist/index.js 2>&1) || { echo "$log"; fail "the action failed"; }
  # Do not turn the expected warnings into annotations.
  sed 's/^::warning::/[warning] /' <<< "$log"
}
expect() {
  grep -q "^::warning::.*$1" <<< "$log" || fail "expected a warning: $1"
}
reject() {
  ! grep -q "^::warning::.*$1" <<< "$log" || fail "unexpected warning: $1"
}
mismatch='only supports Chrome'
substitution='was installed instead'

# The Chrome of the earlier step is found on PATH.
run 131 ''
reject "$mismatch"
reject "$substitution"

run 131.0.6778.999 "$CHROME_PATH"
reject "$mismatch"
expect "$substitution"

# Neither Chrome has this version.
run 130 ''
expect "$mismatch"
reject "$substitution"

run 130 "$CHROME_PATH"
expect "$mismatch"

# A missing Chrome is not an error. (On Linux the action would install one.)
if [[ "$RUNNER_OS" != Linux ]]; then
  run 130 /no-such-chrome
  reject "$mismatch"
fi

echo "warnings OK"
