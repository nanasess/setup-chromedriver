#!/usr/bin/env bash
# Run dist/index.js with the install directory on PATH and removed from it, and
# check the PATH handling (#573). Replaces the installed ChromeDriver, so run
# this last. `beta` differs from any ChromeDriver preinstalled on the runner.
set -euo pipefail

node=$(command -v node)
log="$RUNNER_TEMP/path-test.log"
added="$RUNNER_TEMP/path-test-github-path"
output="$RUNNER_TEMP/path-test-github-output"
case "$RUNNER_OS" in
  Windows) dir=/c/SeleniumWebDrivers/ChromeDriver ;;
  *) dir=/usr/local/bin ;;
esac

fail() {
  echo "::error::$1"
  exit 1
}
# run_action <PATH>
run_action() {
  : > "$added"
  : > "$output"
  local status=0
  PATH="$1" GITHUB_PATH="$added" GITHUB_OUTPUT="$output" \
    env "INPUT_CHROMEDRIVER-VERSION=beta" "$node" dist/index.js > "$log" 2>&1 || status=$?
  # Indent, so that the runner does not turn the expected warning into an
  # annotation.
  sed 's/^::/  (command) ::/' "$log"
  [[ "$status" == 0 ]] || fail "the action failed"
}
# Whether the PATH warning was given. `beta` also gives a warning about the
# version of the installed Chrome, which does not matter here.
path_warning() {
  grep -q '^::warning.*chromedriver-path' "$log"
}

echo "=== $dir on PATH ==="
run_action "$PATH"
if path_warning; then fail "unexpected warning"; fi
if [[ -s "$added" ]]; then fail "PATH was changed: $(cat "$added")"; fi

echo "=== $dir not on PATH ==="
stripped=$(tr ':' '\n' <<< "$PATH" | grep -vix -e "$dir" -e "$dir/" | paste -sd ':' -)
[[ "$stripped" != "$PATH" ]] || fail "$dir was not on PATH to begin with"
run_action "$stripped"
if [[ "$RUNNER_OS" == Windows ]]; then
  if path_warning; then fail "unexpected warning"; fi
  grep -qF 'C:\SeleniumWebDrivers\ChromeDriver' "$added" || fail "PATH was not updated"
else
  path_warning || fail "no warning"
  if [[ -s "$added" ]]; then fail "PATH was changed: $(cat "$added")"; fi
fi
echo "PATH handling OK"
