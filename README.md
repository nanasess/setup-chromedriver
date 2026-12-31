<div align="center">

# 🚀 setup-chromedriver

**A GitHub Action to set up ChromeDriver for automated testing**

[![CI](https://github.com/nanasess/setup-chromedriver/actions/workflows/main.yml/badge.svg?branch=main)](https://github.com/nanasess/setup-chromedriver/actions/workflows/main.yml?query=branch%3Amain)
[![GitHub release](https://img.shields.io/github/v/release/nanasess/setup-chromedriver?color=blue)](https://github.com/marketplace/actions/setup-chromedriver)
[![License](https://img.shields.io/github/license/nanasess/setup-chromedriver?color=green)](./LICENSE)
[![GitHub Sponsors](https://img.shields.io/github/sponsors/nanasess?color=pink)](https://github.com/sponsors/nanasess)

<p align="center">
  <a href="#-features">Features</a> •
  <a href="#-do-you-need-this-action">Do You Need It?</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-usage">Usage</a> •
  <a href="#%EF%B8%8F-platform-support">Platform Support</a> •
  <a href="#%EF%B8%8F-configuration">Configuration</a> •
  <a href="#-examples">Examples</a> •
  <a href="#-contributing">Contributing</a>
</p>

</div>

---

## ✨ Features

- 🔧 **Automatic Version Matching** - Automatically installs ChromeDriver that matches your Chrome browser version
- 🖥️ **Cross-Platform** - Works on Ubuntu, macOS, and Windows
- ⚡ **Fast Setup** - Quick installation with minimal configuration
- 🎯 **Version Control** - Option to specify exact ChromeDriver version
- 🛠️ **Custom Chrome Binary** - Support for custom Chrome binary names

## 🤔 Do You Need This Action?

**Probably not**, if your tests start ChromeDriver through Selenium 4.6 or later.
It includes [Selenium Manager](https://www.selenium.dev/documentation/selenium_manager/),
which downloads a matching ChromeDriver when none is provided.

The action helps when you:

- [run ChromeDriver as a server](#running-chromedriver-as-a-server), or use a
  client that does not manage the driver itself
- need [a specific ChromeDriver version](#specify-chromedriver-version) or
  [release channel](#install-from-a-release-channel)
- test in [a minimal container](#usage-in-a-container): the action installs
  Chrome with the system libraries it needs, and the matching ChromeDriver

To combine both, see [Use with Selenium](#use-with-selenium).

## 🚀 Quick Start

Add this step to your workflow to automatically set up ChromeDriver:

```yaml
# Pinned to a full commit SHA (recommended)
- uses: nanasess/setup-chromedriver@<full-commit-sha> # v4.1.0
```

Look up the commit SHA of a release tag with:

```bash
gh api repos/nanasess/setup-chromedriver/commits/v4.1.0 --jq .sha
```

That's it! ChromeDriver is installed and can be run as `chromedriver` in the
following steps (see [Install Locations](#install-locations)).

> [!IMPORTANT]
> **Pin to a full commit SHA or an exact patch version** — as a hedge against
> supply-chain attacks, reference the action by a full-length commit SHA
> (recommended) or at least by an exact patch version such as `@v4.1.0`.
> Avoid floating references like `@v4` or a branch name: they can be
> repointed to different code at any time.
>
> - **Full commit SHA (recommended)** — the only reference that is guaranteed
>   to be immutable. Keep the version in a trailing comment for readability,
>   and let Dependabot/Renovate bump the SHA for you.
> - **Exact patch version** — releases published after `v3.1.0` are GitHub
>   [immutable releases](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/immutable-releases):
>   their tags cannot be moved or deleted once published. Releases up to and
>   including `v3.1.0` predate this and are not immutable, so pin those by SHA.
>
> The examples below use `@v4.1.0` for readability. Check the
> [releases page](https://github.com/nanasess/setup-chromedriver/releases) for
> the latest version and its commit SHA.

> [!NOTE]
> **Versioning** — `v4` is the current major and the only one that receives
> updates. Compared with `v3`, it no longer installs `sudo` and `unzip` as a side
> effect in Linux containers; GitHub-hosted runners are not affected. See
> [Migrating from an Older Version](#-migrating-from-an-older-version). `v3` and
> older releases remain available. Floating major tags such as `@v4` / `@v3`
> remain available but are not recommended for the reasons above.

> [!WARNING]
> **`@master` is deprecated** — the default branch is now `main`. If your
> workflow references the action by the `master` branch
> (`uses: nanasess/setup-chromedriver@master`), please migrate to a full commit
> SHA or an exact patch version (see
> [Migrating from an Older Version](#-migrating-from-an-older-version)). The
> `master` branch is frozen: it emits a deprecation warning at runtime and
> receives no updates, including security fixes. It will stay available and will
> not be deleted, so existing workflows keep their reference.

## 📖 Usage

### Basic Usage

The simplest way to use this action is without any parameters. It will automatically detect your Chrome version and install the matching ChromeDriver:

```yaml
steps:
  - uses: actions/checkout@v7.0.1 # check for the latest release
  - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
  - run: chromedriver --version
```

### Specify ChromeDriver Version

If you need a specific version of ChromeDriver:

```yaml
steps:
  - uses: actions/checkout@v7.0.1 # check for the latest release
  - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
    with:
      chromedriver-version: '131.0.6778.87'
  - run: chromedriver --version
```

ChromeDriver only works with a Chrome of the same major version. Since `v4.1.0`
the action warns when the Chrome it finds has another major version, and when the
full version you specified does not exist and another one is installed instead.
Neither makes the step fail.

### Install from a Release Channel

Available in `v3.2.0` and later. `stable`, `beta`, `dev` and `canary` install the
current ChromeDriver of that channel. Use this together with a Chrome from the
same channel, for example from `browser-actions/setup-chrome`:

```yaml
steps:
  - uses: browser-actions/setup-chrome@v2.2.0 # check for the latest release
    with:
      chrome-version: 'beta'
  - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
    with:
      chromedriver-version: 'beta'
```

> [!NOTE]
> To use the Chrome that is already installed on the runner, leave
> `chromedriver-version` out. `stable` is the latest stable ChromeDriver, not the
> one that matches the installed Chrome, and a session cannot be created when
> their major versions differ.

### Use a Chrome Installed by Another Step

GitHub-hosted runners already have a Chrome, and the action matches that one by
default. To match a Chrome that an earlier step installed, pass its path as
`chromeapp`. Available in `v4.1.0` and later for Chrome for Testing, which
`browser-actions/setup-chrome` installs:

```yaml
steps:
  - id: chrome
    uses: browser-actions/setup-chrome@v2.2.0 # check for the latest release
    with:
      chrome-version: '131'
  - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
    with:
      chromeapp: ${{ steps.chrome.outputs.chrome-path }}
```

Your tests have to start the same Chrome. With Selenium, set its path as the
binary location in the Chrome options.

### Use with Selenium

Selenium uses the `chromedriver` on the `PATH`, so usually there is nothing to
configure. Two things to know:

- When your tests request a browser version in the Chrome options, Selenium
  Manager ignores the `PATH` and downloads a ChromeDriver for that version.
- When another `chromedriver` comes first on the `PATH`, Selenium uses that one.

To always use the ChromeDriver of this action, set `SE_CHROMEDRIVER`. Java,
Python, Ruby and .NET support it in current Selenium versions:

```yaml
steps:
  - id: chromedriver
    uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
  - run: pytest
    env:
      SE_CHROMEDRIVER: ${{ steps.chromedriver.outputs.chromedriver-path }}
```

JavaScript does not read this variable. Pass the path to your tests in a variable
of your own, and use it in the code:

```yaml
  - run: npm test
    env:
      CHROMEDRIVER_PATH: ${{ steps.chromedriver.outputs.chromedriver-path }}
```

```js
const service = new chrome.ServiceBuilder(process.env.CHROMEDRIVER_PATH);
const driver = await new Builder()
  .forBrowser('chrome')
  .setChromeService(service)
  .build();
```

### Custom Chrome Binary

If your Chrome binary has a custom name:

```yaml
steps:
  - uses: actions/checkout@v7.0.1 # check for the latest release
  - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
    with:
      chromeapp: chrome-beta
```

### Usage in a Container

When a job runs inside a `container:` image (e.g. `ruby`, `elixir`, `node:slim`,
`debian:slim`), the action sets up the Google Chrome apt repository and installs
Chrome for you. It downloads Google's signing key over HTTPS and registers it as
a `signed-by` keyring — the modern scheme that works on recent Debian releases
(12 "bookworm" and later), which removed the `apt-key` the action previously
relied on (see issues
[#32](https://github.com/nanasess/setup-chromedriver/issues/32) and
[#243](https://github.com/nanasess/setup-chromedriver/issues/243)).

You only need to install a few base packages that minimal images do not ship:

1. **Install the prerequisites _before_ `actions/checkout`** (checkout itself
   needs `git`, which slim images do not ship):
   `git ca-certificates`
   - `git` for `actions/checkout`, and `ca-certificates` for the HTTPS Chrome
     apt repository.
   - `sudo` is only needed when the container does not run as root and Chrome is
     not installed yet, or `/usr/local/bin` is not writable.
   - Since `v4.0.0` the action no longer installs `sudo` and `unzip` as a side
     effect. If your own steps use them, install them here as well.
2. **Pass `chromeapp: google-chrome-stable`** (the default on Linux) so the
   action's `dpkg -s <chromeapp>` check and version detection use the package
   name, not the `google-chrome` binary alias. The action installs
   `google-chrome-stable` itself when it is not already present.

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    container:
      image: ruby:3.2.2
    steps:
      # Prerequisites (must run before checkout, since checkout needs git)
      - name: Install container prerequisites
        run: |
          apt-get update
          apt-get install -y --no-install-recommends \
            git ca-certificates

      - uses: actions/checkout@v7.0.1 # check for the latest release

      # The action registers the signed-by Chrome repo and installs Chrome and
      # ChromeDriver. No manual Google Chrome setup is required.
      - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
        with:
          chromeapp: google-chrome-stable

      - run: chromedriver --version
```

### Verify the Build

The action runs the bundled code in `dist/`. Since `v4.0.0` these files come with
a [build provenance attestation](https://docs.github.com/en/actions/concepts/security/artifact-attestations),
which shows that they were built from this repository's `main` branch on GitHub
Actions. To verify the version you use, set `REF` to its tag or commit SHA:

```bash
REF=v4.1.0
git clone https://github.com/nanasess/setup-chromedriver
cd setup-chromedriver
git checkout "$REF"
for file in dist/*; do
  gh attestation verify "$file" \
    --repo nanasess/setup-chromedriver \
    --signer-workflow nanasess/setup-chromedriver/.github/workflows/attest-dist.yml \
    --source-ref refs/heads/main || echo "NOT VERIFIED: $file"
done
```

## 🖥️ Platform Support

| Platform          | Versions                                                                 |
|-------------------|--------------------------------------------------------------------------|
| **Ubuntu**        | `ubuntu-latest`, `ubuntu-26.04`, `ubuntu-24.04`, `ubuntu-22.04`          |
| **Ubuntu (Arm)**  | `ubuntu-26.04-arm`, `ubuntu-24.04-arm`, `ubuntu-22.04-arm`               |
| **macOS**         | `macos-latest`, `macos-26`, `macos-15` (Apple Silicon)                   |
| **Windows**       | `windows-latest`, `windows-2025`, `windows-2022`                         |
| **Windows (Arm)** | `windows-11-arm`                                                         |

#### Notes on Arm runners

- **Ubuntu (Arm)**: the native `linux-arm64` ChromeDriver is installed. Chrome
  for Testing only publishes it for **Chrome 153 and later**, so older
  `chromedriver-version` values (including the legacy `< 115` releases) fail
  with an explicit error. The GitHub-hosted Arm images ship no Google Chrome;
  the action installs `google-chrome-stable` (arm64) from Google's apt
  repository when it is missing.
- **Windows (Arm)**: Chrome for Testing has no `win-arm64` ChromeDriver, so the
  x64 (`win64`) build is installed and runs under Windows' x64 emulation.

## ⚙️ Configuration

### Input Parameters

| Parameter | Description | Required | Default |
|-----------|-------------|----------|---------|
| `chromedriver-version` | The ChromeDriver version to install, or a [release channel](#install-from-a-release-channel) (`stable`, `beta`, `dev`, `canary`). A partial version such as `131` selects its latest release. If a full version does not exist, the latest release of the same `major.minor.build` is used. If there is none either, versions below 115 use the latest release of the same major, and later versions fail | No | Auto-detected |
| `chromeapp` | The Chrome to match: a full path, or a command name on Linux and macOS | No | System default |

### Outputs

Available in `v3.2.0` and later.

| Output | Description | Example |
|--------|-------------|---------|
| `chromedriver-version` | The installed ChromeDriver version | `131.0.6778.87` |
| `chromedriver-path` | The absolute path of the installed ChromeDriver | `/usr/local/bin/chromedriver` |
| `chrome-version` | The detected Chrome version. Empty when `chromedriver-version` is specified | `131.0.6778.85` |

```yaml
steps:
  - id: chromedriver
    uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
  - run: npm test
    env:
      # Pass outputs through `env`: Windows paths contain backslashes, which
      # bash would interpret if they were embedded in the script.
      CHROMEDRIVER_PATH: ${{ steps.chromedriver.outputs.chromedriver-path }}
```

### Install Locations

| Platform | Location |
|----------|----------|
| Linux / macOS | `/usr/local/bin/chromedriver` |
| Windows | `C:\SeleniumWebDrivers\ChromeDriver\chromedriver.exe` |

These directories are already on the `PATH` of the GitHub-hosted runners. On
self-hosted runners and custom images they may not be. Since `v4.0.0`:

- **Windows**: the directory is added to `PATH` when it is missing.
- **Linux / macOS**: `PATH` is not changed, because putting `/usr/local/bin`
  first could override tools set up by earlier steps, such as the `node` of
  `actions/setup-node`.
- **All platforms**: the action warns when `chromedriver` is not found, or when
  another `chromedriver` comes first on `PATH`. Use the `chromedriver-path`
  output to run the installed one.

## 📚 Examples

### Running Tests

In most cases installing ChromeDriver is all you need. Selenium 4 and other
current WebDriver clients find `chromedriver` on the `PATH` and start it
themselves, so there is no need to launch it in a separate step. Run Chrome in
headless mode (`--headless=new`) and no display server is required either.

```yaml
name: UI Tests
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7.0.1 # check for the latest release

      - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended

      - name: Run tests
        run: npm test
```

### Running Tests with a Virtual Display (Linux)

If your tests cannot run headless, wrap the test command in `xvfb-run`. It is
preinstalled on the GitHub-hosted Ubuntu runners (x64 and Arm). macOS and
Windows runners have a display already and need nothing extra.

```yaml
      - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended

      - name: Run tests
        run: xvfb-run -a npm test
```

### Running ChromeDriver as a Server

Some clients (for example Codeception's WebDriver module, or Selenium 3 style
clients) do not start ChromeDriver themselves and expect it to listen on a URL
such as `http://localhost:9515/wd/hub`. Start it in the background before the
tests.

> [!IMPORTANT]
> Always pass `--port`. Recent ChromeDriver releases pick a random port when
> it is omitted (observed with ChromeDriver 159: `Starting ChromeDriver ... on
> port 0`), so a client connecting to `9515` cannot reach it.

**Linux / macOS**

```yaml
      - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended

      - name: Start ChromeDriver
        run: chromedriver --port=9515 --url-base=/wd/hub &

      - name: Run tests
        run: npm test
```

On Linux, if the tests cannot run headless, start Xvfb as well and point
ChromeDriver at it (not needed on macOS, which has no Xvfb):

```yaml
      - name: Start ChromeDriver
        run: |
          Xvfb :99 -screen 0 1280x1024x24 > /dev/null 2>&1 &
          DISPLAY=:99 chromedriver --port=9515 --url-base=/wd/hub &
```

**Windows**

Use `Start-Process`. A trailing `&` does not work here: in PowerShell (the
default shell on Windows runners) it creates a background job that ends with
the step, and a process backgrounded from `shell: bash` does not survive the
step either.

```yaml
      - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended

      - name: Start ChromeDriver
        run: Start-Process chromedriver -ArgumentList '--port=9515', '--url-base=/wd/hub'

      - name: Run tests
        run: npm test
```

### Matrix Testing Across Platforms

```yaml
name: Cross-Platform Tests
on: [push, pull_request]

jobs:
  test:
    strategy:
      matrix:
        os: [ubuntu-latest, windows-latest, macos-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v7.0.1 # check for the latest release

      - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended

      - name: Run tests
        run: npm test
```

### Testing with Specific Chrome Version

```yaml
name: Chrome Version Test
on: [push]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7.0.1 # check for the latest release

      - name: Setup Chrome
        uses: browser-actions/setup-chrome@v2.2.0 # check for the latest release
        with:
          chrome-version: '131'

      - uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
        with:
          chromedriver-version: '131.0.6778.87'

      - name: Run tests
        run: npm test
```

## 🔄 Migrating from an Older Version

Replace the reference. Existing inputs keep working and the install
locations are the same, so most workflows need no other change:

```diff
-- uses: nanasess/setup-chromedriver@master
+- uses: nanasess/setup-chromedriver@v4.1.0 # pinning a full commit SHA is recommended
```

Dependabot does not move a branch reference such as `@master` to a release.
Once you use a release tag or a commit SHA with a version comment, it can keep
the action up to date.

Check the following if it applies to you:

| Coming from | If you use | What changes |
|-------------|------------|--------------|
| `v4.0.0` or older, `master` | `chromedriver-version` | The action may warn about [the installed version](#specify-chromedriver-version). It does not fail |
| `v3` or older, `master` | A Linux container whose later steps use `sudo` or `unzip` | They are no longer installed as a side effect. [Install them yourself](#usage-in-a-container) |
| `v3.0.0` or older, `master` | A Linux container whose later steps use `curl` or `jq` | Same as above |
| `v2.2.0` to `v3.0.0`, `master` | `chromeapp: google-chrome` on `ubuntu-latest` (now Ubuntu 26.04) | It works again. These versions fail with `apt-key: command not found` |
| `v3.1.0` or older, `master` | A `chromedriver-version` below 115 on Windows | The requested version is installed. Before, it was the latest release of the same major version |
| `v3.0.0` or older, `master` | Windows with Chrome 115 or later | The 64-bit (`win64`) ChromeDriver is installed instead of the 32-bit one |
| `v1` | Chrome 115 or later | It works. `v1` only supports ChromeDriver up to 114 |

## 🤝 Contributing

Contributions are welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md) for the
development setup and how to open a pull request.

To report a security vulnerability, please follow [SECURITY.md](./SECURITY.md)
instead of opening an issue.

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](./LICENSE) file for details.

## 🙏 Acknowledgments

- Thanks to all [contributors](https://github.com/nanasess/setup-chromedriver/graphs/contributors) who have helped improve this action
- Special thanks to the ChromeDriver team for their excellent work

## 💖 Support

If you find this action helpful, please consider:

- ⭐ Starring the repository
- 💬 Sharing it with others who might benefit
- 💰 [Sponsoring the maintainer](https://github.com/sponsors/nanasess)

---

<div align="center">

Made with ❤️ by [@nanasess](https://github.com/nanasess)

</div>
