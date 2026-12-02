# Temporary workspace

`@shinku-ever/dsh-temp-workspace` overrides DeepSeek Harness's default **New Session** action so ad-hoc conversations automatically start in a fresh, isolated directory without touching your existing project workspaces.

## Install

In Harness's plugin manager, install `@shinku-ever/dsh-temp-workspace` from npm or select a local `.tgz` archive, then restart or reload Harness when prompted.

## Behavior

- **Default New Session**: Triggering **New Session** without an explicit workspace target (sidebar button, brand click, collapsed titlebar button, or `Cmd/Ctrl+N`) resolves the configured path template, checks for collisions on disk before creating the directory, opens it as a native Harness workspace, and starts a new session inside it.
- **Explicit workspace actions**: Clicking **New session** on an existing workspace row in the sidebar or adding a workspace manually continues to target that workspace as usual.
- **Collision safety**: Directories are allocated with random two-segment alphanumeric IDs (`xxx-xxx`, e.g. `a8f-3k9`) using atomic directory creation (`mkdir`) and automatic retry on collision.

## Settings

Configure the directory path template under **Settings -> Temporary workspace** (or on the plugin's detail page in the Plugins panel).

### Preset templates

- `~/Documents/dsh/{id}` — default (e.g. `~/Documents/dsh/a8f-3k9`)
- `~/Documents/dsh/{date}-{id}` — date-prefixed (e.g. `~/Documents/dsh/20261201-a8f-3k9`)
- `~/Desktop/dsh/{id}`
- `{tmpdir}/dsh/{id}`

### Custom templates

You can enter any custom path template using:

- `~` — expanded to the Host user's home directory
- `{id}` — random short alphanumeric ID (`xxx-xxx`)
- `{date}` — current local date (`YYYYMMDD`)
- `{tmpdir}` — Host operating system temporary directory

## Scope

This plugin focuses strictly on directory allocation, workspace creation, and starting a new session. It does not run background cleanup/garbage collection or manage custom workspace archiving workflows; remove directories normally when no longer needed.
