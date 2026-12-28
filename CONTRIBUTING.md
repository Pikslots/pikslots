# Contributing to pikslots

Thanks for helping. The full guide, covering the workflow, coding standards, tests and what CI checks, is in the docs: [Contributing](https://docs.pikslots.com/docs/guides/contributing).

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Issues

- **Bugs and feature ideas:** open an issue with the bug report or feature request form.
- **Security problems:** don't open an issue. Report them privately, as [SECURITY.md](SECURITY.md) describes.

## Pull requests

Open them against `main`. The pull request template has a short checklist: breaking changes, migrations, environment variables and docs.

## Commit messages

Every commit must follow [Conventional Commits](https://www.conventionalcommits.org), because release notes and version bumps are generated from them:

```txt
feat(api): add waitlist settings to businesses
fix(ui): keep the selected day when slots reload
feat(api)!: require a business id on every booking request
```

- Types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `ci`, `build`, `chore`, `revert`.
- Use the package as the scope (`api`, `ui`, `domain`, `shared`, `docs`, …).
- Mark a breaking change with `!` or a `BREAKING CHANGE:` footer.

`bun install` sets up a `commit-msg` hook that checks each message with commitlint, and CI checks every commit in a pull request.
