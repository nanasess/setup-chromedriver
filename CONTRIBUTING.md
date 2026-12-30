# Contributing

Contributions are welcome! For anything larger than a small fix, please open an
issue first so we can agree on the approach. This action is used by thousands of
repositories, so changes to existing behavior need particular care.

To report a security problem, see [SECURITY.md](./SECURITY.md) instead.

## Development setup

You need Node.js 24 or later.

```bash
# Enable pnpm via Corepack (uses the version pinned in package.json)
corepack enable

# Install dependencies
pnpm install --frozen-lockfile

# Run the unit tests
pnpm test

# Format the code
pnpm format
```

## Regenerate `lib/` and `dist/`

Workflows run the committed `dist/index.js`, not the TypeScript sources. After
changing anything under `src/`, rebuild and commit the result together with your
change:

```bash
pnpm build    # src/ -> lib/
pnpm package  # lib/ -> dist/index.js
```

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Add or update tests for the change.
3. Regenerate `lib/` and `dist/` if you changed `src/`.
4. Write commit messages in English, in the
   [Conventional Commits](https://www.conventionalcommits.org/) format
   (`fix: ...`, `feat: ...`, `docs: ...`).
5. Open a pull request against `main`. CI installs ChromeDriver on every
   supported Linux, macOS and Windows runner.

See [CLAUDE.md](./CLAUDE.md) for the architecture and the release process.
