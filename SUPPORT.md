# Getting help

Start with the [README](README.md), the [adapter setup guide](docs/adapters.md), the [recipes](docs/recipes.md) and the [verification matrix](docs/verification.md), which says what each adapter has and has not been shown to do. Each adapter has its own README under [packages/adapters](packages/adapters).

For a bug report, include:

- The smallest example that reproduces the issue, ideally over the mock adapter from `@priemskiyyy/chime/mock`.
- Chime, adapter, native SDK, Expo or React Native versions, and the platform, OS version and whether it ran on a device, a simulator or an emulator.
- The Chime options involved: the `adapter`, the `schema` and any `diagnostics` settings.
- The result of the call in question, its `status` and the `code` of a `ChimeError`.
- The `chime.diagnostics` events around it.
- Whether it happens before `start()`, across a permission change, after `dispose()`, in the foreground or in the background.

Use [GitHub issues](https://github.com/priemskiyyy/chime/issues) for reproducible bugs and feature requests. Remove push tokens, API keys and personal data from examples and logs. Diagnostics carry no notification content, so they are safe to share as they are.

If a notification reached the provider but never appeared, check first whether the provider's own SDK produces the same result without Chime. Delivery, throttling, battery optimization and notification settings belong to the platform and the provider.

See [CONTRIBUTING.md](CONTRIBUTING.md) to run the test suites or propose a change.
