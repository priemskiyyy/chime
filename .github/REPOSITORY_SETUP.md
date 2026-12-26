# Repository setup

The repository is [priemskiyyy/chime](https://github.com/priemskiyyy/chime). These settings complement the files checked into the project. Adding the files enables none of them.

## Documentation

1. Select **GitHub Actions** as the Pages source in the repository settings.
2. Run the `docs-test` workflow on `main`: its `deploy` job publishes the site once the repository is public.
3. Check the deployed site, its canonical URLs and its mobile navigation.
4. Add the live documentation URL to the repository's About section.

## Discovery

Use a concise About description and topics that match the packages. Suggested topics: `push-notifications`, `notifications`, `typescript`, `react`, `react-native`, `expo`, `firebase`, `fcm`, `notifee`, `onesignal`.

## Contributions and releases

- Issue forms and the pull request template are in `.github`.
- Enable private vulnerability reporting in the Security settings if a maintainer can monitor it. [SECURITY.md](../SECURITY.md) sends reports there.
- Configure branch protection or a ruleset after the required checks have run once. Branch protection matches job names, not workflow names, and these are the exact contexts: `common-format`, `packages-test (node 22.18.0)`, `packages-test (node 24)`, `packages-test (react floor)`, `packages-verify`, `examples-test` and `docs-test`. The workflows skip pull requests that change only documentation or only code, so a skipped required check stays pending. Require only the checks that run on every pull request, or let a maintainer merge past them.
- Create the `npm` environment with a required reviewer. The publish job waits for that approval.
- Follow [RELEASING.md](../RELEASING.md) for publication, including the manual first publication that trusted publishing needs.
