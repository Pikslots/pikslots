# Releasing pikslots

pikslots has one version for the whole product: the `api` and `ui` images always carry the same version. `site` and `docs` aren't versioned with it. Versions follow [SemVer](https://semver.org). While on `0.x`, a breaking change bumps the minor version and is listed under "Breaking changes" in the release notes, with upgrade steps.

A maintainer starts every release by hand with the **Release** workflow (`.github/workflows/release.yml`). Nothing is released on its own. The release notes are written from the [Conventional Commits](https://www.conventionalcommits.org) since the previous release, so the commit messages are the changelog.

## What the workflow does

You give it a version, like `0.2.0`. It then:

1. checks the version: it must look like `X.Y.Z` or `X.Y.Z-rc.N`, the tag `vX.Y.Z` must not exist yet, and the run must be on `main` or a `release/X.Y.x` branch
2. builds the images for amd64 and arm64 and pushes `X.Y.Z` to GHCR and Docker Hub
3. scans them with Trivy: results go to the Security tab, and a critical vulnerability with a fix available stops the release
4. smoke-tests them: starts `deployment/selfhost` with the new version and checks `/health` and the UI's `/config.js`
5. moves `X.Y` and `latest` to the new version
6. creates the tag `vX.Y.Z` and the GitHub Release, with notes from the commits (by [git-cliff](https://git-cliff.org), configured in `cliff.toml`), `docker-compose.yml` and the whole self-host bundle (`pikslots-selfhost.tar.gz`, unpacking to `pikslots/`) with the version filled in. The bundle's name has no version, so `https://github.com/Pikslots/pikslots/releases/latest/download/pikslots-selfhost.tar.gz` is always the latest release, as the self-hosting docs use it

If the scan or the smoke test fails, nothing is tagged and `X.Y` and `latest` stay where they were. Only the `X.Y.Z` images exist, and the next run for that version replaces them. Fix the problem and run it again.

| Tag                       | Points at                                             |
| ------------------------- | ----------------------------------------------------- |
| `X.Y.Z`                   | That release, never moved once released               |
| `X.Y`                     | The latest patch of `X.Y`                             |
| `latest`                  | The latest release from `main`                        |
| `X.Y.Z-rc.N`              | A release candidate                                   |
| `edge`, `sha-<short sha>` | The latest push to `main` (`edge.yml`), not a release |

## Cutting a release

1. **Check that `main` is green**: CI, both E2E workflows and the latest "Edge images" run.
2. **Pick the version.** Preview the notes to see what's in it:

   ```bash
   bunx git-cliff --unreleased --tag v0.2.0
   ```

   A `feat` means the next minor version, only `fix` and `perf` the next patch. While on `0.x`, a breaking change also means the next minor version.

3. **Optional: a release candidate on staging.** Run the workflow with `0.2.0-rc.1`. It publishes only the `0.2.0-rc.1` images and a pre-release. Deploy it to staging and try it.
4. **Run the workflow**: Actions → Release → Run workflow, on `main`, with the version.
5. **Edit the notes** on the GitHub Release if they need it: reword entries for users, and add upgrade steps under every breaking change.
6. **Check** that `X.Y.Z`, `X.Y` and `latest` exist on both registries:

   ```bash
   docker buildx imagetools inspect pikslots/pikslots-api:X.Y.Z
   docker buildx imagetools inspect ghcr.io/pikslots/pikslots-api:X.Y.Z
   ```

7. **Update the docs' version**: set `release` in `packages/docs/apps/web/lib/site.ts` to the new version, in a PR. Pages write `@VERSION@` for it, so the image tags in code samples follow. Skip this for a release candidate or a patch to an older version.
8. **Deploy** production to the new version.
9. **Announce** the release.

## A patch for an older version

When `main` has moved on to the next minor version but `X.Y` needs a fix:

1. Create `release/X.Y.x` from the tag of the latest `X.Y` release:

   ```bash
   git switch -c release/0.1.x v0.1.3
   git push -u origin release/0.1.x
   ```

2. Open PRs with the fix against `release/X.Y.x`, as `fix:` commits.
3. Run the Release workflow **on `release/X.Y.x`** with the next patch version. It moves `X.Y` but never `latest`.
4. Make sure the fix is on `main` too.

## One-time setup

- Repository secrets `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`: a Docker Hub access token with Read & Write access to the `pikslots` namespace.
- A tag ruleset on `v*` that only the release workflow (GitHub Actions) and organisation admins can bypass, so nobody creates a release tag by hand.
