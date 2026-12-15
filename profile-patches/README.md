# Optional profile patches

These are **not** part of the bundle. They change the Host profile's composition
and must be merged manually into:

```text
$DSH_HOME/profiles/<profile>/cordis.patch.yml
```

## `allowed-agent-presets.yml`

Lets agents composed under the **Standard** preset choose
`agent_preset: idasql` with the existing `subagent` tool. It is needed only when
a Standard root should spawn an IDASQL child.

Merge this insert into the profile patch:

```yaml
- insert:
    - id: idasql-standard-subagent
      name: dsh-idasql-mode/standard-subagent
```

The row loads the small Host bridge shipped by this package. For each live
Standard agent, the bridge mounts the official
`@deepseek-ai/dsh-tool-subagent` on that agent's own scope with
`allowedAgentPresets: ['idasql']`. The nearer registration shadows Standard's
inherited `subagent` tool, so the tool schema gains the `agent_preset` choice.
The Standard preset declaration and every other row are untouched. The bridge
does nothing in IDASQL, PTC, Minimal, Creator, or other presets.

### Migrating from the old patch

An earlier version of this file restated the complete `standard` preset to add
`allowedAgentPresets`. The Loader replaces a row's `config` wholesale, so that
copy had to be updated after every DSH release; on DSH 0.3 it still named the
removed `@deepseek-ai/dsh-tool-office` and made Standard fail with an `office`
row that never started.

Delete the old `- id: preset-standard` block and replace it with the tiny insert
above. Do not keep both: the old block bypasses the bridge and restores the
stale copy.

### Maintenance and removal

- No copy of the Standard preset is stored here, so there is nothing to re-copy
  after a DSH upgrade. The bridge does depend on the Standard preset id
  (`standard`) and on DSH's `@deepseek-ai/dsh-tool-subagent` package; the
  plugin's `engines.dsh` range and validation cover the supported DSH release.
- Remove the insert to revert to the shipped Standard preset.
- The bridge only affects the Standard preset's spawn tool. It does not change
  IDASQL mode, and it is not needed to create subagents inside IDASQL mode: the
  IDASQL preset mounts its own delegation tools and its children inherit IDASQL.
- If another plugin registers a different `subagent` tool in the same agent
  scope, the tool registry reports `INVALID_TOOL_COMPOSITION`; remove one of the
  competing registrations.
