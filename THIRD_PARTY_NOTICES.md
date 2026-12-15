# Third-party notices

This repository vendors **unmodified** content from two tightly coupled
upstream projects. The preset glue is separate; see [LICENSE](LICENSE).

The pinned versions are recorded in [upstream.json](upstream.json). Every
vendored file's SHA-256 is recorded in
[vendor/manifest.json](vendor/manifest.json), and CI verifies that the files are
byte-identical to the manifest. The scheduled updater copies the files verbatim
from the upstream release; it does not edit them.

## IDASQL Agent Guide

- Project: **IDASQL** by Elias Bachaalany
- Upstream: <https://github.com/allthingsida/idasql>
- File: `prompts/idasql_agent.md`
- Vendored as: `vendor/idasql_agent.md`
- License: Human-Origin Source License v1.0
- Full license text: [vendor/licenses/idasql-LICENSE](vendor/licenses/idasql-LICENSE)

## IDASQL skills

- Project: **idasql-skills** by Elias Bachaalany
- Upstream: <https://github.com/allthingsida/idasql-skills>
- Files: `plugins/idasql/skills/**`
- Vendored as: `vendor/skills/**`
- License: Human-Origin Source License v1.0
- Full license text: [vendor/licenses/idasql-skills-LICENSE](vendor/licenses/idasql-skills-LICENSE)

## Human-Origin attribution

This project includes unmodified content from **IDASQL** by **Elias
Bachaalany**: <https://github.com/allthingsida/idasql>

The bundled IDASQL manual and skills are included unmodified and remain under
the upstream Human-Origin Source License v1.0. Their authors retain all rights
granted by that license. The DSH preset wiring is a separate Larger Work and
does not modify the vendored content.

## Bundle glue

The DSH preset wiring in this repository — `cordis.patch.yml`,
`standard-subagent.js`, `scripts/`, `locale/`, `icon.svg`, and the repository
documentation — is licensed under the MIT License in [LICENSE](LICENSE). It is
not a modification of the vendored IDASQL content.

## No affiliation or endorsement

This is an independent DeepSeek Harness integration. It is not affiliated with,
sponsored by, or endorsed by Elias Bachaalany, the IDASQL project, Hex-Rays, or
IDA Pro. IDA Pro and Hex-Rays are trademarks of their respective owners.
