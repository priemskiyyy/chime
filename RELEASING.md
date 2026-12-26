# Releasing the packages

All packages share one version line. Each has its own GitHub release tag, and one publishing workflow serves them all. Pushes and verification runs publish nothing.

The release tag uses the package name without its scope: `<name>-v<version>`, for example `chime-expo-v0.1.0` for `@priemskiyyy/chime-expo`, and `chime-v0.1.0` for `@priemskiyyy/chime`. The publish workflow resolves the package from the tag, verifies its metadata and changelog entry, runs the test workflows, and publishes the verified tarball from `.artifacts/release/<package>/` with provenance after checking its checksum. It publishes the tarball that was tested, not a rebuild. Prereleases use the `next` dist-tag, and stable releases use `latest`.

Publish `@priemskiyyy/chime` first, then the adapters `@priemskiyyy/chime-expo`, `-firebase`, `-notifee` and `-onesignal`, then `@priemskiyyy/chime-react`. Dependents declare the matching minor as a peer dependency, so a dependent published before the core cannot be installed, and the publish job refuses to publish one.

## Prepare a release

1. Update the package versions and their entries in `CHANGELOG.md` together. Date the entries, because `Unreleased` blocks publishing. An entry's heading is `## <package> <version> - <date>`, and `verify:release` parses it literally. `verify:release` also fails when the versions differ, or when a package's peer range for `@priemskiyyy/chime` does not include the core's version.

   Then fix the statements that are true only before publication. Nothing checks them, so go through the list:

   - [ ] `README.md`, Status: "Nothing is published yet, and the API may still change before the first release."
   - [ ] The "Pre-release" lines in `packages/core/README.md` and `packages/react/README.md`.
   - [ ] The dates in the `CHANGELOG.md` headings, set to the day of the release.

2. Run `pnpm check:release`. It needs no credentials and no device, but it installs packed tarballs and exports the Expo bundles, so it needs network access.
3. Merge into `main` and check GitHub Actions on that revision.
4. Create a GitHub release with the package's tag. Mark prerelease versions as prereleases.
5. Approve the publish job in the GitHub `npm` environment once its verification jobs pass.

Do not reuse a published version. Prepare a new patch version and changelog entry for a release fix.

## What the release checks do not cover

No adapter is run on a device, in continuous integration or anywhere else in this repository, apart from the Android emulator run and the iOS simulator run recorded in the verification matrix. The unit tests fake every native SDK, and a Metro export shows that the imports resolve, not that a notification was shown. See the [verification matrix](docs/verification.md). Before a stable release of an adapter, run it once by hand on a device in a real application, and say in the release notes what you ran.

## npm trusted publishers

All packages use the GitHub owner `priemskiyyy`, repository `chime`, workflow `publish.yml` and environment `npm`. Trusted publishing uses GitHub's short-lived OIDC identity, so the repository needs no npm token.

The first publication of each package requires an authenticated npm maintainer, because the package must exist before its trusted publisher can be configured. Make the repository public and deploy the documentation first, because the packages link to both. Publish each verified tarball from its artifact directory in dependency order: `chime`, `chime-expo`, `chime-firebase`, `chime-notifee`, `chime-onesignal`, then `chime-react`. Then register the workflow. Push the version tags afterward, and do not create a GitHub release for that same version, because a release runs the publish workflow again.

```sh
npm login
for package in chime chime-expo chime-firebase chime-notifee chime-onesignal chime-react; do
  (cd ".artifacts/release/@priemskiyyy/$package" \
    && shasum -a 256 -c SHA256SUMS \
    && npm publish ./*.tgz --access public --tag latest)
done
```

Add `--otp <code>` to the publish command when the account asks for a one-time password. Run `pnpm check:release` first, because it writes the tarballs and their checksums.

After the publish, register the trusted publisher, then require two-factor authentication and disallow tokens for the package. The workflow publishes through OIDC, which that setting does not affect. `npm trust` needs npm 11.15 or later. Older versions leave out the permission the registry requires and fail with a bare `400 Bad Request`.

```sh
for package in chime chime-expo chime-firebase chime-notifee chime-onesignal chime-react; do
  npm trust github "@priemskiyyy/$package" --file publish.yml --repository priemskiyyy/chime --environment npm --allow-publish
  npm access set mfa=publish "@priemskiyyy/$package"
done
```

Then push one tag per package, for example `git tag chime-v0.1.0 && git push origin chime-v0.1.0`.

The trusted publishing path has to be rehearsed once before it is relied on. Publish a patch release through the workflow, such as `0.1.1`, and check that the provenance statement appears on the package page. If it fails, publish from a checkout with `npm publish` until it is fixed.
