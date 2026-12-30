#!/usr/bin/env bash
# Run dist/index.js as a non-root user in a container that has Chrome, but
# neither sudo nor unzip. `my-chrome` stands for a Chrome not known to dpkg.
set -euo pipefail

docker build -q -t setup-chromedriver-non-root - <<'DOCKERFILE'
FROM node:24-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && curl -fsSL -o /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb \
  && apt-get install -y --no-install-recommends /tmp/chrome.deb \
  && ln -s /usr/bin/google-chrome-stable /usr/local/bin/my-chrome \
  && chown node /usr/local/bin
RUN ! command -v sudo && ! command -v unzip
USER node
DOCKERFILE

# The detected version, a modern one and a legacy one.
for case in ":" "131:" "114:" ":my-chrome"; do
  version=${case%%:*}
  chromeapp=${case#*:}
  echo "::group::chromedriver-version: '$version', chromeapp: '$chromeapp'"
  docker run --rm -v "$PWD:/action:ro" \
    -e RUNNER_TEMP=/tmp -e RUNNER_TOOL_CACHE=/tmp \
    -e "VERSION=$version" -e "INPUT_CHROMEAPP=$chromeapp" \
    setup-chromedriver-non-root sh -c '
      # Set the input here: sh drops variables whose name contains a hyphen.
      env "INPUT_CHROMEDRIVER-VERSION=$VERSION" node /action/dist/index.js || exit 1
      expect=${VERSION:-$(google-chrome-stable --version | sed "s/[^0-9]*\([0-9]*\).*/\1/")}
      chromedriver --version | grep "^ChromeDriver $expect\."'
  echo "::endgroup::"
done
