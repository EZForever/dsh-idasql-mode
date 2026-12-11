# Subagents in IDASQL mode

## Short version

IDASQL mode mounts the **model-facing delegation tools** in its preset. It does
**not** install the Host `subagents` service or its providers. A normal
Web/Desktop DSH profile backed by `dsh-base` + `dsh-web-app` already provides
them. A custom or minimal profile must provide them in the Host layer.

Creating a subagent and **choosing its preset** are separate:

- An IDASQL root can create a child with the delegation tools. With no
  allowlist, the child inherits the parent preset (IDASQL).
- The `agent_preset` tool parameter exists only when `allowedAgentPresets` is
  configured on the tool instance the root uses. This repository ships the
  IDASQL preset without `allowedAgentPresets`.
- Letting a **Standard** root spawn an **IDASQL** child requires a profile-level
  override of the shipped `standard` preset. That is the out-of-plugin change
  documented in [profile-patches/](profile-patches/).

After installing or updating this plugin, start a **new** task. Existing sessions
keep the preset revision they started with.

## Which direction are you trying?

| Root mode | Desired child | What is needed |
| --- | --- | --- |
| IDASQL | IDASQL (default) | Nothing extra; the preset's `tool-subagent` creates it |
| IDASQL | Another preset, via `agent_preset` | Add `allowedAgentPresets` to the IDASQL preset's `tool-subagent` (plugin change) |
| Standard (or another preset) | IDASQL, via `agent_preset` | Profile-level `preset-standard` override with `allowedAgentPresets` (out-of-plugin) |
| Any | Any | Host `subagents` service and providers; a new session |

## What the preset mounts

The `delegation` group in [`cordis.patch.yml`](cordis.patch.yml) mounts:

| Row | Purpose |
| --- | --- |
| `tool-subagent-control` | `send_message`, `list_agents`, `wait_agent` |
| `tool-subagent` | `subagent` (provider `spawn`, model selection + discovery) |
| `tool-subagent-fork` | `subagent_fork` |
| `workflow-ptc` + `tool-workflow` | workflow orchestration over subagents |

These rows are part of the plugin. The Host services they need are not.

## Host prerequisites

The following rows must be active in the **Host** composition, not in this
preset:

- `@deepseek-ai/dsh-subagent` — the `subagents` service
- `@deepseek-ai/dsh-subagent-spawn-in-process` — the `spawn` provider
- `@deepseek-ai/dsh-subagent-fork-in-process` — the `fork` provider
- `@deepseek-ai/dsh-tool-subagent/model-selection-settings` — model-selection
  policy used by `modelSelection` / `modelDiscovery`

The shipped Web (`dsh-base` + `dsh-web-app`) and Desktop profiles already include
these. The preset's tool rows register only while the provider they need is
present:

- `tool-subagent` and `tool-subagent-fork` need the matching provider; with no
  `spawn` provider, the `subagent` tool is absent.
- `tool-subagent-control` needs `ctx.subagents`; with no service, the control
  tools are absent.
- `modelDiscovery` adds `list_subagent_models` and needs the settings row.

A preset cannot supply a service consumed by Host plugins. If your profile is
custom or minimal and does not inherit those Host rows, add them in the profile
composition (or use a profile that inherits `dsh-base`), not in
`cordis.patch.yml` of this bundle.

## Choosing the child preset

### IDASQL root, default child

No configuration is needed. The IDASQL preset's `tool-subagent` is mounted, and
a generated child starts in the parent's revision (IDASQL).

### IDASQL root, explicit `agent_preset`

The shipped IDASQL preset does **not** set `allowedAgentPresets`, so
`agent_preset` is not in the tool schema. To allow the model to choose a child
preset from IDASQL mode, add the allowlist to the preset's `tool-subagent` row:

```yaml
- id: tool-subagent
  name: '@deepseek-ai/dsh-tool-subagent'
  config:
    provider: spawn
    toolName: subagent
    modelSelection: true
    modelDiscovery: true
    allowedAgentPresets:
      - idasql
      - standard
      - ptc
      - minimal
      - cordis
```

This is a plugin change and can be shipped in `cordis.patch.yml`. The list must
match the presets actually installed in the profile. `tool-subagent-fork`
inherits the parent preset unless it gets its own allowlist.

### Standard (or another) root, IDASQL child

This cannot be done by the bundle: it would have to modify another preset's
child rows. It needs a profile-level override of the shipped `standard` preset
that restates the standard plugin list and adds `allowedAgentPresets` to its
`tool-subagent`.

The override used on the author's machine is in
[`profile-patches/allowed-agent-presets.yml`](profile-patches/allowed-agent-presets.yml).
It is an **optional, out-of-plugin** file. Merge the block into:

```text
$DSH_HOME/profiles/<profile>/cordis.patch.yml
```

Because a Loader patch replaces a row's `config` wholesale, the block restates
the complete shipped `standard` preset. After a DSH upgrade, re-copy the shipped
standard preset and re-add `allowedAgentPresets`; otherwise the override can
drop new standard rows. Removing the block restores the shipped standard preset.

The profile patch only affects the **standard** preset's spawn tool. It does not
change IDASQL mode, and it does not enable subagents in IDASQL mode; the IDASQL
preset already mounts its own delegation tools.

## Version compatibility

The published `v1.2.0` preset targets **DSH 0.2.2-rc.5**:

- `tool-subagent` uses `modelSelection` and `modelDiscovery`; the older
  `modelSelectionSettings` field is gone.
- `tool-subagent-control` uses `interrupt`; the separate
  `tool-subagent-control/list-agents` subpath is gone.

Older DSH releases can install the package (it does not currently declare
`engines.dsh`), but the preset may fail to activate or the delegation tools may
not mount. Upgrade DSH or use a plugin revision written for the installed
release. Adding `"dsh": ">=0.2.2-rc.5"` to `package.json`'s `engines` would turn
that silent mismatch into an installation-time error.

## Diagnose a machine where subagents do not work

1. **Start a new task.** Existing sessions keep their old preset revision, so a
   freshly updated plugin does not add tools to them.
2. **Decide what failed: creating a child or choosing its preset.**
   - If the `subagent` tool is absent, the Host service/provider or preset
     activation is the problem.
   - If `subagent` exists but has no `agent_preset` parameter, the root's preset
     has no `allowedAgentPresets`. That is expected for the shipped IDASQL
     preset; see “Choosing the child preset”.
3. **Check the tool catalog.** In a new IDASQL task, the model should see
   `subagent`, `subagent_fork`, `send_message`, `list_agents`, and `wait_agent`.
   `modelDiscovery` additionally adds `list_subagent_models`.
4. **Check the Host rows.** Use the Plugins page or `plugin_manager`
   `list_plugins`; the four package names under “Host prerequisites” should be
   active. If the Web profile has them and a custom profile does not, that is
   the difference.
5. **Check the preset diagnostic.** A preset that failed activation remains on
   the roster in the Plugins page with a diagnostic. That usually names a
   missing package, an invalid config field, or an unknown subpath.
6. **Check the DSH version.** Confirm 0.2.2-rc.5 or newer for this release.
7. **Check the child backend.** `modelSelection` / `modelDiscovery` require a
   backend that advertises `agentOptions`; the preset's `provider: spawn` is the
   in-process spawn backend. A profile using a different or out-of-process
   provider may fail the mount. The delegation itself does not need model
   selection: a custom preset can set `modelSelection: false` and
   `modelDiscovery: false` on `tool-subagent` while keeping `subagent`.
8. **Check tool restrictions.** If `subagent` is present but the model says it
   cannot delegate, check the session's permission/tool restrictions. The tool
   schema, not the model's self-report, is authoritative.

## What was changed on this machine

- The plugin is installed and selected. Its preset contains the delegation
  group; the Host `subagents` service and the two in-process providers come from
  the shipped Web profile.
- There is also a profile-level override in
  `$DSH_HOME/profiles/web/cordis.patch.yml`: it replaces the shipped `standard`
  preset with a copy that adds `allowedAgentPresets` to `tool-subagent`. This is
  what lets a **Standard** root choose `agent_preset: idasql`. It is not part of
  the bundle and is copied for reference under `profile-patches/`.
- The IDASQL preset itself does not set `allowedAgentPresets`; an IDASQL root
  creates children that inherit IDASQL. The current tool catalog verifies the
  Host rows and the `subagent` / control tools.
