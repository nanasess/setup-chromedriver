# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

This is the setup-chromedriver GitHub Action repository that sets up ChromeDriver for use in GitHub Actions workflows. It supports Ubuntu, macOS, and Windows platforms.

## Commands

This project uses **pnpm** (pinned via the `packageManager` field in
`package.json`). Enable it with `corepack enable`. pnpm is chosen for
supply-chain hardening: install-time build scripts are blocked by default
(`allowBuilds` in `pnpm-workspace.yaml`) and freshly published versions are
held back by a cooldown (`minimumReleaseAge`).

### Build and Development
- `pnpm install --frozen-lockfile` - Install dependencies
- `pnpm build` - Build TypeScript files (compiles src/ to lib/)
- `pnpm package` - Package the action using ncc (creates dist/index.js)
- `pnpm format` - Format code with Prettier
- `pnpm format-check` - Check code formatting
- `pnpm test` - Run Jest tests

### Running a Single Test
```bash
pnpm test path/to/test.ts
# or
pnpm jest path/to/test.ts
```

## Architecture

The installation logic is implemented natively in TypeScript (no shell-out to
`setup-chromedriver.sh` / `.ps1`). The action follows this execution flow:

1. **Entry Point**: `dist/index.js` (the `ncc` bundle of the compiled TypeScript)
2. **Main Logic**: `src/setup-chromedriver.ts` - reads inputs, detects the
   platform/arch, then calls the appropriate native installer
   (`installOnUnix` / `installOnWindows`)
3. **Installer modules** (`src/installer/`):
   - `http.ts` - `fetchText` / `fetchJson` via typed-rest-client (curl-like retry/fail/redirect)
   - `download.ts` - `downloadAndExtractZip` via `@actions/tool-cache`
   - `zip.ts` - Zip extraction in Node, used on Linux/macOS when `unzip` is missing
   - `version.ts` - Chrome version detection + Chrome-for-Testing JSON resolution with fallback
   - `channel.ts` - Release channel names (`stable` etc.) to a version number
   - `legacy.ts` - Legacy (<115) download shared by both platforms, with fallback when the requested version does not exist
   - `unix.ts` - Linux/macOS install (apt dependency setup via `@actions/exec`, legacy/modern split)
   - `windows.ts` - Windows install (FileVersion detection, legacy/modern split)
   - `path.ts` - Makes `chromedriver` resolve to the installed binary (Windows `addPath`), or warns when it does not
   - `warnings.ts` - Warnings about a requested version: replaced by another one, or not the major version of Chrome. They must never fail the action
   - `result.ts` - `InstallResult` returned by both installers and exposed as the action outputs

### Key Components

- **src/setup-chromedriver.ts**: Entry point that:
  - Reads input parameters (`chromedriver-version` and `chromeapp`)
  - Detects the platform (win32, darwin, linux) and maps the arch
  - Calls `installOnUnix` (Linux/macOS) or `installOnWindows` (Windows)
- **src/chromedriver-helper.ts**: Pure helper functions (version parsing,
  API/URL selection, JSON extraction, fallback, default paths) reused by the
  installer modules. Covered by unit + shell-equivalence tests.
- **src/installer/\*.ts**: The native installation layer described above.

The legacy `lib/setup-chromedriver.sh` / `lib/setup-chromedriver.ps1` reference
implementations were removed once the TypeScript port stabilized on v3; the
TypeScript code under `src/` is now the single source of truth. (The
shell-equivalence test in `__tests__/shell-logic.sh` is independent of those
removed scripts and is retained as a regression guard for the pure helpers.)

Install locations (`/usr/local/bin/chromedriver`,
`C:\SeleniumWebDrivers\ChromeDriver`) are unchanged. `path.ts` calls
`core.addPath` only on Windows, and only when the directory is not on PATH.
Never add `/usr/local/bin`: it would shadow tools set up by earlier steps (e.g.
the `node` of `actions/setup-node`), so Linux / macOS only get a warning. One deliberate behavior change from the original ps1: modern
(>=115) Windows installs now use the native `win64` ChromeDriver build instead
of `win32`.

### Build Process

1. TypeScript compilation: `src/*.ts` → `lib/*.js` (`pnpm build`, tsc)
2. Packaging: `lib/setup-chromedriver.js` → `dist/index.js` (`pnpm package`, ncc; includes all dependencies)

`lib/` and `dist/` are committed artifacts and must be kept in sync with `src/`:
after changing any `src/**/*.ts`, re-run `pnpm build` and `pnpm package` and
commit the regenerated `lib/` and `dist/index.js`. The `build-and-test` job in
`main.yml` fails when they are out of date (except on Dependabot's own commits,
where `dependabot-dist.yml` regenerates them in a follow-up commit).

The action uses GitHub Actions toolkit libraries (@actions/core, @actions/exec, @actions/io, @actions/tool-cache, etc.) for integration with the GitHub Actions environment.

## Releasing

Release immutability is enabled for this repository (since 2026-12-06, after
`v3.1.0`). Once a release is published, its tag cannot be moved or deleted, and
the tag name cannot be reused even if the release is deleted. A broken release
is fixed by publishing the next patch version, never by re-tagging.

Release order:

1. Make sure `lib/` and `dist/index.js` are regenerated (`pnpm build`,
   `pnpm package`) and committed on `main`.
2. Open and merge a release-prep PR that bumps the version strings in the
   README examples (e.g. `@v4.1.0` → `@v4.2.0`, including the `# v4.x.y`
   comment in Quick Start), and bumps the third-party actions in the README to
   their latest releases (see the README policy below). Version strings must be
   updated **before** tagging
   so that the README in the tagged commit matches the release.
3. Wait for the "Attest dist" workflow (`attest-dist.yml`) to succeed on that
   commit, and check it with the command in the README ("Verify the Build").
4. Tag that commit and publish the release (`vX.Y.Z`). Move the floating major
   tag (`v4`) with `git tag -f` / `git push -f`; it is a plain tag without a
   release, so it is not locked by immutability.
5. Run `gh workflow run release-test.yml` and wait for it to succeed. It tests
   the published release through `@v4` on Ubuntu, macOS and Windows, and fails
   when `v4` is not the latest release. The daily run does the same. For a new
   major version, update the reference in that workflow.

README policy for action references:

- Recommend pinning by full commit SHA first, exact patch version second.
  Floating major tags (`@v4`) are not recommended.
- Do **not** write a concrete commit SHA of this action in the README. A
  commit cannot contain its own SHA, so the README in a tagged commit could
  only show the previous release's SHA. Use the `<full-commit-sha>`
  placeholder plus the `gh api .../commits/<tag> --jq .sha` lookup command.
- Usage examples use the exact patch version with a
  `# pinning a full commit SHA is recommended` comment. Third-party actions
  (`actions/checkout`, `browser-actions/setup-chrome`) use their latest exact
  version with a `# check for the latest release` comment. Dependabot does not
  update README snippets, so bump them manually.
- **Whenever the README is updated** (release-prep PRs included), also check
  every third-party action referenced in the README for a newer release and
  bump it in the same PR. Look up the latest version with
  `gh release view -R <owner>/<repo> --json tagName -q .tagName`. For a major
  bump, read the release notes and confirm the breaking changes do not affect
  the example (e.g. `setup-chrome` v2 only changed channel-name installs).
  List the actions to check with `grep -n 'uses:' README.md`.
- `v3.1.0` and earlier predate immutability; do not describe them as
  immutable.
- `v1` and `v2` are **branches**, not tags. Their code is identical to `v1.1.0`
  and `v2.4.0`. Many workflows reference them, so never delete or force-push
  them. Both are protected against that.
- `v3` is frozen at `v3.2.0` since `v4.0.0`. Do not move the `v3` tag to a `v4`
  release: `v4` has breaking changes.
