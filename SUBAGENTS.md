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
- Letting a **Standard** root spawn an **IDASQL** child needs the optional
  profile patch in [profile-patches/](profile-patches/). That patch inserts the
  small `standard-subagent.js` bridge shipped by this package; it does not copy
  or restate the Standard preset.

After installing or updating this plugin, start a **new** task. Existing sessions
keep the preset revision they started with.

## Which direction are you trying?

| Root mode | Desired child | What is needed |
| --- | --- | --- |
| IDASQL | IDASQL (default) | Nothing extra; the preset's `tool-subagent` creates it |
| IDASQL | Another preset, via `agent_preset` | Add `allowedAgentPresets` to the IDASQL preset's `tool-subagent` (plugin change) |
| Standard | IDASQL, via `agent_preset` | Profile patch inserting the `standard-subagent.js` bridge |
| Standard | Standard (default) | Nothing extra; omission inherits the parent preset |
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
- `@deepseek-ai/dsh-tool-subagent/model-selection-settings` — the
  model-selection policy used by `modelSelection` / `modelDiscovery`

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
`agent_preset` is not in the tool schema. To let the model choose a child preset
from IDASQL mode, add the allowlist to the preset's `tool-subagent` row in
`cordis.patch.yml`:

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
      - chat
      - ptc
      - minimal
      - cordis
```

This is a plugin change and ships with a new plugin release. The list must match
the presets actually installed in the profile. `tool-subagent-fork` inherits the
parent preset unless it gets its own allowlist.

### Standard root, IDASQL child

This cannot be done by the bundle's preset declaration alone: a Loader patch
replaces a shipped preset declaration's **whole `config`**, and child rows of a
preset cannot be patched by id. The older approach restated the complete
`standard` preset with one added key; that copy went stale whenever DSH changed
a Standard row and eventually named the removed `tool-office` package.

The repository now ships a small Host bridge instead:

- [`standard-subagent.js`](standard-subagent.js) is an ordinary DSH Host plugin
  exported by this package as `dsh-idasql-mode/standard-subagent`.
- For each live agent composed under the `standard` preset, it mounts the
  official `@deepseek-ai/dsh-tool-subagent` plugin on that agent's own context,
  with the same spawn configuration as Standard plus
  `allowedAgentPresets: ['idasql']`.
- The nearer agent-scope registration shadows Standard's inherited `subagent`
  tool. The tool schema gains `agent_preset` with the `idasql` choice; the
  Standard preset declaration and every other row stay untouched.
- When the agent switches to another preset or is disposed, the shadow is
  removed. IDASQL and the other presets are not changed.

Enable it by merging the insert from
[`profile-patches/allowed-agent-presets.yml`](profile-patches/allowed-agent-presets.yml)
into the profile patch:

```text
$DSH_HOME/profiles/<profile>/cordis.patch.yml
```

```yaml
- insert:
    - id: idasql-standard-subagent
      name: dsh-idasql-mode/standard-subagent
```

If you previously applied the old `preset-standard` override, delete that
complete block first. Removing the insert above restores the shipped Standard
behavior.

The bridge adds a second registration under the tool name `subagent` in the
agent's own scope, where it shadows the inherited Standard tool. If another
plugin also registers a different `subagent` definition in that same agent
scope, tool lookup reports `INVALID_TOOL_COMPOSITION`; remove one of them.

## Version compatibility

This plugin release targets **DSH 0.3.0-rc.2** and declares
`engines.dsh: ^0.3.0-rc.2`. It also declares the DSH Node requirement,
`^24.22.3 || >=26.13.1`. DSH releases outside that range are refused at
installation/activation instead of loading a partially incompatible preset.
The bundle version is in `package.json`.

Relevant DSH 0.3 surfaces used here:

- `tool-subagent` uses `modelSelection`, `modelDiscovery`, `agentPreset`, and
  `allowedAgentPresets`; the older `modelSelectionSettings` field is gone.
- `tool-subagent-control` uses `interrupt: false`.
- The Office tool package and tool name are `@deepseek-ai/dsh-tool-document`
  and `tool-document`; `tool-office` and its `office_*` tools are gone.
- Agents are created and listed through `ctx.agents`; the bridge uses
  `ctx.agents.get()` / `ctx.agents.list()` and the `agent/created`,
  `agent-preset/selected`, and `agent/disposed` events.

The bridge imports the DSH installation's own `@deepseek-ai/dsh-tool-subagent`,
so its configuration follows the running release's schema. It reads the current
composed preset from `ctx.agentPresets` rather than relying on a saved preset
document.

## Diagnose a machine where subagents do not work

1. **Start a new task.** Existing sessions keep their old preset revision, so a
   freshly updated plugin does not add tools to them.
2. **Decide what failed: creating a child or choosing its preset.**
   - If the `subagent` tool is absent, the Host service/provider or preset
     activation is the problem.
   - If `subagent` exists but has no `agent_preset` parameter, the root's preset
     has no `allowedAgentPresets`. That is expected for the shipped IDASQL
     preset. For a Standard root, verify the bridge row below.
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
6. **Check the bridge for Standard mode.** The profile patch insert must be
   present, the `dsh-idasql-mode/standard-subagent` row must be active in the
   Plugins page, and the plugin package must be installed and loadable. A failed
   import or configuration error is reported on that row; Standard itself keeps
   working with its original `subagent` tool if the bridge fails.
7. **Check the DSH version.** Confirm 0.3.0-rc.2 or a later 0.3.x release for
   this plugin release.
8. **Check the child backend.** `modelSelection` / `modelDiscovery` require a
   backend that advertises `agentOptions`; the preset's `provider: spawn` is the
   in-process spawn backend. A profile using a different or out-of-process
   provider may fail the mount. The delegation itself does not need model
   selection: a custom preset can set `modelSelection: false` and
   `modelDiscovery: false` on `tool-subagent` while keeping `subagent`.
9. **Check tool restrictions.** If `subagent` is present but the model says it
   cannot delegate, check the session's permission/tool restrictions. The tool
   schema, not the model's self-report, is authoritative.
