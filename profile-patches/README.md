# Optional profile patches

These are **not** part of the bundle. They change the Host profile's composition
and must be merged manually into:

```text
$DSH_HOME/profiles/<profile>/cordis.patch.yml
```

## `allowed-agent-presets.yml`

Lets the **Standard** preset's `subagent` tool accept `agent_preset`, including
`agent_preset: idasql`. It is needed only when a Standard (or other non-IDASQL)
root should spawn an IDASQL child.

It is not needed to create subagents **inside** IDASQL mode: the IDASQL preset
already mounts its own delegation tools, and children inherit the parent preset
unless an allowlist is present.

The patch replaces the complete shipped `standard` preset because the Loader
replaces a row's `config` wholesale. It restates every standard row as of the
version it was copied from, plus:

```yaml
allowedAgentPresets:
  - idasql
  - standard
  - ptc
  - minimal
  - cordis
```

on the `tool-subagent` spawn instance. `tool-subagent-fork` keeps inheriting the
parent preset.

### Maintenance

- Re-copy the shipped standard preset and re-add `allowedAgentPresets` after a
  DSH upgrade; otherwise the override can drop newly added standard rows.
- Remove the block to revert to the shipped standard preset.
- The allowlist must match the presets actually installed in the profile.
- The profile patch only affects the Standard preset's spawn tool. It does not
  change IDASQL mode.
