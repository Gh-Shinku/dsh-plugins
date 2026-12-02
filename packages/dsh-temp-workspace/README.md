# dsh-temp-workspace

[![npm](https://img.shields.io/npm/v/@shinku-ever/dsh-temp-workspace)](https://www.npmjs.com/package/@shinku-ever/dsh-temp-workspace) [![Harness plugin](https://img.shields.io/badge/Harness-plugin-blue)](https://github.com/Gh-Shinku/dsh-plugins/blob/main/docs/dsh-temp-workspace.md) [![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)

Automatically create an isolated workspace directory when triggering DeepSeek Harness's default **New Session** action, keeping casual conversations out of your existing workspaces.

## Install

In DeepSeek Harness's plugin manager, install `@shinku-ever/dsh-temp-workspace` from npm (or select a local `.tgz` archive), then reload or restart Harness when prompted.

## Quick start

1. Trigger **New Session** (sidebar button, titlebar button, or `Cmd/Ctrl+N`).
2. The plugin creates a unique directory at `~/Documents/dsh/<id>` (for example `~/Documents/dsh/a8f-3k9`), opens it as a workspace, and immediately starts a new session inside it.
3. Open **Settings -> Temporary workspace** to pick a preset template or enter a custom path template with `~`, `{id}`, `{date}`, and `{tmpdir}`.

Starting a session from a specific workspace row in the sidebar continues to target that workspace directly. See the [usage guide](https://github.com/Gh-Shinku/dsh-plugins/blob/main/docs/dsh-temp-workspace.md) for details.

## License

[MIT](./LICENSE).
