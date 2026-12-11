# dsh-idasql-mode

> [!NOTE]
> **AI generated content:** This repository is fully created and maintained by an AI agent (DeepSeek-V4.1-Flash-1017 + DeepSeek Harness). Use at your discretion.

An installable **DeepSeek Harness agent preset** that exposes the 16
[IDASQL](https://github.com/allthingsida/idasql) skills only inside one mode,
and makes reading the IDASQL operating manual the model's mandatory first
action.

The bundle is self-contained: the manual and the skill set are vendored in this
repository at a matching upstream release, so installing from a Git URL takes
one command and needs no submodules or post-install copy step.

## Requirements

- DeepSeek Harness with agent-preset support. This bundle is tested against
  **DSH 0.2.2-rc.5**.
- Node.js 24.9+ (the DSH requirement).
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
contains no install scripts and no runtime plugin module; the only code it runs
is the Loader's `!!js` path resolution in the preset.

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
3. The model receives the IDASQL persona, the 16-skill catalog, and the
   instruction to read the vendored `idasql_agent.md` first.

Existing sessions keep their selected mode. Switching modes applies to later
tasks. If the mode does not appear after installation, refresh the page and
check the Plugins page for a preset diagnostic.

## What the mode does

- Registers one agent preset, `idasql`, with the display name **IDASQL**.
- Mounts a preset-scoped `dsh-skill-filesystem` provider with
  `includeDefaultRoots: false`. Its only root is this package's
  `vendor/skills`, so the model sees exactly the 16 IDASQL skills in this mode.
- The skills are **not** under `$DSH_HOME/skills`, a project `.dsh/skills`, or
  `.agents/skills`, and the Host filesystem skill provider is disabled by the
  Web bundle. Other modes never discover them.
- Adds a persona that resolves this package's `vendor/idasql_agent.md` and
  orders a read before answering, loading a skill, or running an IDASQL
  command. It also tells the model to page with `offset` because the manual is
  larger than one read window, and to re-read after compaction.
- Raises the tool-result-pruner threshold to 200,000 characters. The manual is
  about 140 KB, and the standard 8 KB pruner would truncate the required read to
  a few KB.
- Mounts the model-facing delegation tools (`subagent`, `subagent_fork`,
  `send_message`, `list_agents`, `wait_agent`, and the workflow tools). It does
  **not** install the Host `subagents` service; see [SUBAGENTS.md](SUBAGENTS.md).

## Subagents and child presets

An IDASQL root can create subagents with no extra profile setup. With no
allowlist, the child inherits the parent preset (IDASQL). The `agent_preset`
parameter appears only when `allowedAgentPresets` is configured on the tool
instance the root uses; the shipped IDASQL preset does not set it.

A **Standard** root cannot choose `agent_preset: idasql` by installing this
bundle alone. That needs a profile-level override of the shipped `standard`
preset, kept outside this bundle at
[`profile-patches/allowed-agent-presets.yml`](profile-patches/allowed-agent-presets.yml).
It is optional, restates the complete standard preset, and must be re-synced
after a DSH upgrade. See [SUBAGENTS.md](SUBAGENTS.md) for the decision matrix,
Host prerequisites, and diagnosis.

## Repository layout

| Path | Purpose |
| --- | --- |
| `cordis.patch.yml` | The `preset-idasql` declaration and its DSH plugin rows. |
| `SUBAGENTS.md` | Subagent prerequisites, child-preset selection, and diagnosis. |
| `profile-patches/allowed-agent-presets.yml` | Optional profile-level override for Standard -> IDASQL child selection. |
| `vendor/idasql_agent.md` | Unmodified IDASQL manual from the pinned release. |
| `vendor/skills/` | Unmodified 16-skill set from the pinned release. |
| `vendor/licenses/` | The upstream Human-Origin Source License texts. |
| `vendor/manifest.json` | SHA-256 of every vendored file; CI proves it is unmodified. |
| `upstream.json` | Pinned release tag, both commit SHAs, and source URLs. |
| `scripts/sync-upstream.mjs` | Copies the manual and skills from two checkouts. |
| `scripts/resolve-release.mjs` | Finds the newest tag present in both upstream repos. |
| `scripts/validate.mjs` | Validates the preset, skills, pin, licenses, and manifest. |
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
  commit SHAs, and the source URLs.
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
3. Vendor the content, validate it, and commit the result to the repository's
   default branch (`master` here).

If the default branch is protected, replace the final commit/push step with a
pull request step; the rest of the workflow is unchanged.

Local update:

```bash
git clone --depth 1 --branch v0.0.20 https://github.com/allthingsida/idasql.git .upstream/idasql
git clone --depth 1 --branch v0.0.20 https://github.com/allthingsida/idasql-skills.git .upstream/idasql-skills
RELEASE_VERSION=0.0.20 node scripts/sync-upstream.mjs
npm run validate
```

## Development

```bash
npm ci
npm run validate
```

The validator parses `cordis.patch.yml` with a custom `!!js` tag, compiles every
Loader expression, checks the 0.2.2 preset rows, parses every skill's
frontmatter, verifies the upstream version pair, checks the licenses, and
recomputes the vendored manifest.

## Troubleshooting

**The mode disappeared after a DSH update.** A DSH upgrade can rewrite the
profile's `dsh.profile.bundles` list and leave this bundle installed but
unselected. Re-enable it in the Plugins page, or run `plugin_manager` with
`set_bundle` and `target: dsh-idasql-mode`, `enabled: true`.

**The preset fails to resolve `vendor/...`.** Keep the package name
`dsh-idasql-mode`; the `!!js` expressions resolve that name via
`createRequire(baseUrl)`. If you rename the package, update both expressions in
`cordis.patch.yml`.

**The AI cannot create subagents.** The Host `subagents` service/providers may be
missing, the session may predate the plugin update, or the model may be trying to
choose a child preset without an allowlist. See [SUBAGENTS.md](SUBAGENTS.md).

**The manual read is truncated.** The mode raises the pruner threshold to
200,000 characters, but the read tool still caps one call at 2,000 lines and
50 KB. The persona tells the model to page with `offset`.

**IDASQL queries fail.** This bundle does not install IDA or `idasql`; install
those separately and make sure `idasql` is on `PATH`.

## License and attribution

The preset glue is MIT-licensed. The vendored IDASQL manual and skills are
included **unmodified** under the upstream
**Human-Origin Source License v1.0**; their authors retain all rights under that
license. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md),
`vendor/licenses/`, and the upstream projects:

- <https://github.com/allthingsida/idasql>
- <https://github.com/allthingsida/idasql-skills>

This project is not affiliated with, sponsored by, or endorsed by Elias
Bachaalany, the IDASQL projects, Hex-Rays, or IDA Pro.

## Publishing checklist

1. Create the GitHub repository and push this directory as its root.
2. Replace `<owner>` in the install examples, or add the real `repository` and
   `homepage` fields to `package.json`.
3. Enable Actions and allow the workflow to read and write repository contents
   (Settings -> Actions -> General), or adjust the `permissions` block if your
   organization manages them centrally.
4. The included initial commit is local. If you want a different commit
   identity, set `user.name`/`user.email` and run `git commit --amend
   --reset-author` before pushing.
5. Tag bundle releases independently from the upstream IDASQL version, e.g.
   bundle `v1.2.0` vendoring IDASQL `v0.0.20`.
6. `private: true` prevents an accidental npm publish. Remove it only if you
   intentionally publish the bundle to a registry.

## Credits

IDASQL and its skill set are by **Elias Bachaalany**. This repository only
packages them for DeepSeek Harness; all credit for the reverse-engineering
content belongs upstream.
