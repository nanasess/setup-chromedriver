# Security Policy

## Supported versions

| Version | Supported |
|---------|-----------|
| Latest `v4` release | ✅ |
| Older `v4` releases | ❌ Please upgrade to the latest release |
| `v3`, `v2`, `v1` and the `master` branch | ❌ Frozen, no further updates |

Fixes are published as a new release. Published releases and their tags are
never changed, so workflows pinned to a commit SHA or an exact version need to
be updated to receive a fix.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately with
[GitHub's private vulnerability reporting](https://github.com/nanasess/setup-chromedriver/security/advisories/new).
Please include:

- the affected version or commit SHA
- how the problem can be exploited, ideally with a minimal workflow
- the impact you expect

This project is maintained by an individual on a best-effort basis. You will be
credited in the advisory unless you prefer otherwise.

## Scope

In scope: the code in this repository, including the bundled `dist/index.js`
and its dependencies.

Out of scope: vulnerabilities in ChromeDriver or Chrome themselves. Please
report those to the [Chromium project](https://www.chromium.org/Home/chromium-security/reporting-security-bugs/).
