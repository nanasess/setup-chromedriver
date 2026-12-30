#!/usr/bin/env bash
# Verify the outputs of the action (`uses: ./`) on any platform.
#
# Environment:
#   OUTPUTS        toJSON(steps.<id>.outputs)
#   EXPECT_CHROME  "detected" (no version was requested) or "empty"
set -euo pipefail

# The outputs are flat strings, so sed is enough; jq is missing in containers.
get() {
  sed -n "s/^ *\"$1\": \"\(.*\)\",\{0,1\}\r\{0,1\}\$/\1/p" <<< "$OUTPUTS" | sed 's/\\\\/\\/g'
}
fail() {
  echo "::error::$1"
  exit 1
}

echo "$OUTPUTS"
version=$(get chromedriver-version)
path=$(get chromedriver-path)
chrome=$(get chrome-version)
four_parts='^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$'

[[ "$version" =~ $four_parts ]] || fail "chromedriver-version is '$version'"
[[ -f "$path" ]] || fail "chromedriver-path '$path' does not exist"
actual=$("$path" --version | cut -d ' ' -f 2)
[[ "$actual" == "$version" ]] ||
  fail "chromedriver-version is '$version', but '$path' is '$actual'"

case "$EXPECT_CHROME" in
  detected) [[ "$chrome" =~ $four_parts ]] || fail "chrome-version is '$chrome'" ;;
  empty) [[ -z "$chrome" ]] || fail "chrome-version is '$chrome', expected empty" ;;
  *) fail "unknown EXPECT_CHROME '$EXPECT_CHROME'" ;;
esac
echo "outputs OK"
