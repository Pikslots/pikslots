# Contributing to Pikslots

Thanks for helping. The full guide, covering the workflow, coding standards, tests and what CI checks, is in the docs: [Contributing](https://docs.pikslots.com/docs/guides/contributing).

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
