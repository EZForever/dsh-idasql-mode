# dsh-idasql-mode

> [!NOTE]
> **AI generated content:** This repository is fully created and maintained by an AI agent (DeepSeek-V4.1-Flash + DeepSeek Harness). Use at your discretion.

An installable **DeepSeek Harness agent preset** that adds the 16
[IDASQL](https://github.com/allthingsida/idasql) skills only inside one mode
and makes reading the IDASQL operating manual the model's mandatory first
action. IDASQL is a SQL interface for IDA Pro databases by Elias Bachaalany;
this preset is a reverse-engineering mode for AI agents.

The bundle is self-contained: the manual and the skill set are vendored in this
repository at a matching upstream release, so installing from a Git URL takes
one command and needs no submodules or post-install copy step.

## Requirements

- DeepSeek Harness 0.3.0-rc.2 or a later 0.3.x release. The bundle declares
  `engines.dsh: ^0.3.0-rc.2`; it is tested against **DSH 0.3.0-rc.2**. DSH 0.4
  and later are refused until a plugin release updates the range.
- Node.js `^24.22.3 || >=26.13.1`, the DSH requirement, also declared as
  `engines.node`.
- IDA Pro and an `idasql` build only when you actually want to query a database;
  the preset itself is just instructions and tools.

## Install

### From a Git URL

Web UI: **Plugins** -> **Add plugin** -> install from a Git URL:

```text
https://github.com/EZForever/dsh-idasql-mode
```

Agent:

```json
{
  "action": "install_bundle",
  "target": "https://github.com/EZForever/dsh-idasql-mode"
}
```

`plugin_manager` runs the package installation and selects the bundle. Approval
is required because installing a bundle executes Host plugin code. This bundle
contains no install scripts. The optional `standard-subagent.js` bridge runs
only when its profile row is added; the preset itself runs only the Loader's
`!!js` path resolution.

### From a local checkout

```json
{
  "action": "install_bundle",
  "target": "C:\\absolute\\path\\to\\dsh-idasql-mode"
}
```

A local install is a `link:` dependency; keep the checkout where it is.

## Activate

1. Open a new task in the Web UI.
2. Choose **IDASQL** in the mode/preset picker (or make it the new-task default
   under Settings -> General -> Agent mode).
3. The model receives the IDASQL persona, the IDASQL skill catalog, and the
   instruction to read the vendored `idasql_agent.md` first.

Existing sessions keep their selected mode. Switching modes applies to later
tasks. If the mode does not appear after installation, refresh the page and
check the Plugins page for a preset diagnostic.

## What the mode does

- Registers one agent preset, `idasql`, with the display name **IDASQL**.
- Mounts a preset-scoped `dsh-skill-filesystem` provider with
  `includeDefaultRoots: false`. Its only root is this package's
  `vendor/skills`, so the 16 IDASQL skills are added only in this mode.
  Host-level skill providers, such as the bundled `office` skill in Web and
  Desktop, still contribute to every mode.
- The IDASQL skills are **not** under `$DSH_HOME/skills`, a project
  `.dsh/skills`, or `.agents/skills`, and the Host filesystem skill provider is
  disabled by the Web bundle. Other modes never discover them.
- Adds a persona that resolves this package's `vendor/idasql_agent.md` and
  orders a read before answering, loading a skill, or running an IDASQL
  command. It also tells the model to page with `offset` because the manual is
  larger than one read window, and to re-read after compaction.
- Raises the tool-result-pruner threshold to 200,000 characters. The manual is
  about 141 KB, and the standard 8 KB pruner would truncate the required read.
  The read tool still caps one call at 2,000 lines and 50 KB, so paging with
  `offset` remains necessary.
- Mirrors the shipped **Standard** tool set, including `apply_patch`,
  `tool-cordis` (`cordis_inspect`), and `tool-document`. The plugin-manager and
  plugin-market tools are intentionally left disabled.
- Mounts the model-facing delegation tools (`subagent`, `subagent_fork`,
  `send_message`, `list_agents`, `wait_agent`, and the workflow tools). It does
  **not** install the Host `subagents` service; see [SUBAGENTS.md](SUBAGENTS.md).

## Subagents and child presets

An IDASQL root can create subagents with no extra profile setup. With no
allowlist, the child inherits the parent preset (IDASQL). The `agent_preset`
parameter appears only when `allowedAgentPresets` is configured on the tool
instance the root uses; the shipped IDASQL preset does not set it.

A **Standard** root can be allowed to choose `agent_preset: idasql` through the
optional profile patch at
[`profile-patches/allowed-agent-presets.yml`](profile-patches/allowed-agent-presets.yml).
That patch inserts the small `standard-subagent.js` bridge shipped by this
package. The bridge mounts the official delegation tool on each Standard agent's
own scope with the IDASQL allowlist; it does **not** copy or restate the
Standard preset declaration. See [SUBAGENTS.md](SUBAGENTS.md) for the decision
matrix, Host prerequisites, and diagnosis.

## Repository layout

| Path | Purpose |
| --- | --- |
| `cordis.patch.yml` | The `preset-idasql` declaration and its DSH plugin rows. |
| `standard-subagent.js` | Optional Host bridge that gives Standard agents the IDASQL child-preset choice. |
| `SUBAGENTS.md` | Subagent prerequisites, child-preset selection, and diagnosis. |
| `profile-patches/allowed-agent-presets.yml` | Optional profile-level patch that inserts the bridge. |
| `profile-patches/README.md` | How to apply and maintain the optional patch. |
| `vendor/idasql_agent.md` | Unmodified IDASQL manual from the pinned release. |
| `vendor/skills/` | Unmodified 16-skill set from the pinned release. |
| `vendor/licenses/` | The upstream Human-Origin Source License texts. |
| `vendor/manifest.json` | SHA-256 of every vendored file; CI proves it is unmodified. |
| `upstream.json` | Pinned release tag, both commit SHAs, and source URLs. |
| `scripts/sync-upstream.mjs` | Copies the manual and skills from two checkouts. |
| `scripts/resolve-release.mjs` | Finds the newest tag present in both upstream repos. |
| `scripts/bump-version.mjs` | Increments the bundle version in both package manifests for a content update. |
| `scripts/validate.mjs` | Validates the preset, DSH requirements, bridge, patch, skills, pin, licenses, icon, locales, and manifest. |
| `.github/workflows/` | `validate.yml` on push/PR; `update-upstream.yml` scheduled + manual. |

## Why vendored copies instead of submodules

The install path is a Git dependency through pnpm. A plain clone of a
repository does not initialize submodules, so a submodule-based bundle would
install with empty skill and manual directories. Copying the two coupled files
into `vendor/` keeps the installed package complete and lets the preset resolve
its own files with `createRequire(baseUrl)`.

The preset resolves:

```text
<installed package>/vendor/skills
<installed package>/vendor/idasql_agent.md
```

from the Loader's `baseUrl`; it does not read `$DSH_HOME/idasql` or any project
directory.

## Upstream content and version pinning

The manual comes from
[allthingsida/idasql](https://github.com/allthingsida/idasql)
(`prompts/idasql_agent.md`), and the skills come from
[allthingsida/idasql-skills](https://github.com/allthingsida/idasql-skills)
(`plugins/idasql/skills/`). They are released together and must match.

- `upstream.json` records `releaseTag`, `idasqlVersion`, `skillsVersion`, both
  commit SHAs, and the source URLs; it is the authoritative pin.
- `scripts/resolve-release.mjs` intersects the `vX.Y.Z` tags of both
  repositories and picks the newest common one.
- `scripts/sync-upstream.mjs` verifies the release tag against the skills
  manifest and the `connect` skill's `idasql vX.Y.Z` string, then copies the
  files byte-for-byte.
- Mismatched versions fail the update instead of committing a broken pair.
- `vendor/manifest.json` hashes every vendored file; `npm run validate` fails if
  anyone edits a vendored file.

### Scheduled updater

`.github/workflows/update-upstream.yml` runs daily and can be started manually
with a tag:

1. Resolve the newest common tag (or use the supplied tag).
2. Check out both upstream repositories at that tag.
3. Vendor the content.
4. If the vendored files changed, increment the bundle patch version with
   `scripts/bump-version.mjs`, validate the result, and commit it to the
   repository's default branch (`master` here). A run with no content change
   commits nothing.

If the default branch is protected, replace the final commit/push step with a
pull request step; the rest of the workflow is unchanged.

Local update:

```bash
# Replace vX.Y.Z and X.Y.Z with the tag/version to vendor.
git clone --depth 1 --branch vX.Y.Z https://github.com/allthingsida/idasql.git .upstream/idasql
git clone --depth 1 --branch vX.Y.Z https://github.com/allthingsida/idasql-skills.git .upstream/idasql-skills
RELEASE_VERSION=X.Y.Z node scripts/sync-upstream.mjs
# Run only when the synced files changed.
node scripts/bump-version.mjs
npm run validate
```

## Versioning

The plugin version tracks DeepSeek Harness compatibility independently of the
IDASQL release it vendors. The plugin targets DSH 0.3.0-rc.2
(`engines.dsh: ^0.3.0-rc.2`); the vendored upstream version is recorded in
`upstream.json`. The scheduled updater increments the bundle's patch version
automatically when vendored content changes. Minor and major bumps remain manual
for plugin changes, and a DSH upgrade that changes the declared `engines.dsh`
range or a surface this plugin uses needs a new plugin release.

## Updating an installed bundle

Every vendored content change gets a new patch version, so DSH sees a distinct
package version. DSH's `updateBundle` checks require the target manifest version
to be newer than the installed one.

- **Registry installs** use the manifest version through `listVersions` and
  `updateBundle`; the automatic bump is the version signal those flows read.
- **Git installs** are updatable through `updateBundle` only when the profile
  dependency pins a full 40-character commit, and the update is given another
  full-commit spec for the same repository directory (for example from a plugin
  index). The target commit's manifest version must also be newer. A
  branch-style dependency such as `github:EZForever/dsh-idasql-mode` is not
  updatable this way; remove and reinstall it, or reinstall from a
  commit-pinned spec. The plain Git URL install above creates that branch-style
  dependency.

The scheduled updater only pushes commits to this repository; it does not
modify any user profile.

## Development

```bash
npm ci
npm run validate
```

The validator parses `cordis.patch.yml` with a custom `!!js` tag, compiles every
Loader expression, checks the current preset rows and DSH/Node engine
requirements, syntax-checks the bridge and confirms the profile patch inserts it
without restating a shipped preset, parses every skill's frontmatter, verifies
the upstream version pair, checks the licenses, locales, and 36x36 icon, and
recomputes the vendored manifest.

For a manual content update, `node scripts/bump-version.mjs` increments both
`package.json` and `package-lock.json`; pass `minor` or `major` for a larger
bump, or `--dry-run` to print the next version without writing.

## Troubleshooting

**The mode disappeared after a DSH update.** A DSH upgrade can rewrite the
profile's `dsh.profile.bundles` list and leave this bundle installed but
unselected, or the installed plugin may declare an `engines.dsh` range that
excludes the running DSH. Re-enable it in the Plugins page after installing a
compatible release, or run `plugin_manager` with `set_bundle` and
`target: dsh-idasql-mode`, `enabled: true`.

**Standard mode reports an `office` tool that never started.** An older
`profile-patches/allowed-agent-presets.yml` restated the complete `standard`
preset and included `tool-office`, which DSH 0.2.3-alpha.2 renamed to
`tool-document`. Delete that `preset-standard` override from the profile and use
the tiny bridge insert in the current profile patch instead.

**The preset fails to resolve `vendor/...`.** Keep the package name
`dsh-idasql-mode`; the `!!js` expressions resolve that name via
`createRequire(baseUrl)`. If you rename the package, update both expressions in
`cordis.patch.yml`.

**The AI cannot create subagents.** The Host `subagents` service/providers may be
missing, the session may predate the plugin update, or the model may be trying to
choose a child preset without an allowlist. For Standard-mode roots, also check
that the bridge row is active. See [SUBAGENTS.md](SUBAGENTS.md).

**The manual read is truncated.** The mode raises the pruner threshold to
200,000 characters, but the read tool still caps one call at 2,000 lines and
50 KB. The persona tells the model to page with `offset`.

**IDASQL queries fail.** This bundle does not install IDA or `idasql`; install
those separately and make sure `idasql` is on `PATH`.

## License and attribution

The preset glue is MIT-licensed. The vendored IDASQL manual and skills are
included **unmodified** under the upstream **Human-Origin Source License v1.0**;
their authors retain all rights under that license. See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), `vendor/licenses/`, and the
upstream projects:

- <https://github.com/allthingsida/idasql>
- <https://github.com/allthingsida/idasql-skills>

This project is not affiliated with, sponsored by, or endorsed by Elias
Bachaalany, the IDASQL projects, Hex-Rays, or IDA Pro.

## Credits

IDASQL and its skill set are by **Elias Bachaalany**. This repository only
packages them for DeepSeek Harness; all credit for the reverse-engineering
content belongs upstream.
