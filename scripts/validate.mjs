// Validate the bundle, its DSH compatibility declarations, the optional
// Standard -> IDASQL bridge, the pinned upstream content, and the
// unmodified-content manifest. CI runs this on every push and after the
// scheduled upstream update.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
const fail = (message) => failures.push(message)
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const readText = (file) => fs.readFileSync(file, 'utf8')
const exists = (file) => fs.existsSync(file)
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const posix = (value) => value.split(path.sep).join('/')

const DSH_TARGET = '^0.3.0-rc.2'
const NODE_TARGET = '^24.22.3 || >=26.13.1'
const PACKAGE_NAME = 'dsh-idasql-mode'
const BRIDGE_SPECIFIER = `${PACKAGE_NAME}/standard-subagent`

const pkg = readJson(path.join(root, 'package.json'))
const lock = readJson(path.join(root, 'package-lock.json'))
const upstream = readJson(path.join(root, 'upstream.json'))
const manualPath = path.join(root, 'vendor', 'idasql_agent.md')
const skillsDir = path.join(root, 'vendor', 'skills')
const bridgePath = path.join(root, 'standard-subagent.js')

if (pkg.name !== PACKAGE_NAME) fail(`package name must stay ${JSON.stringify(PACKAGE_NAME)}, got ${JSON.stringify(pkg.name)}`)
if (pkg.version !== lock.version || pkg.version !== lock.packages?.['']?.version) {
  fail('package.json and package-lock.json versions must match')
}
if (pkg.engines?.node !== NODE_TARGET) {
  fail(`engines.node must be ${JSON.stringify(NODE_TARGET)}, got ${JSON.stringify(pkg.engines?.node)}`)
}
if (pkg.engines?.dsh !== DSH_TARGET) {
  fail(`engines.dsh must be ${JSON.stringify(DSH_TARGET)}, got ${JSON.stringify(pkg.engines?.dsh)}`)
}
if (pkg.dsh?.bundle?.patch !== './cordis.patch.yml') fail('package.json dsh.bundle.patch must be ./cordis.patch.yml')
if (pkg.exports?.['./package.json'] !== './package.json') fail('package.json must export ./package.json for self-resolution')
if (pkg.exports?.['./icon'] !== './icon.svg') fail('package.json must export ./icon')
if (pkg.exports?.['./standard-subagent'] !== './standard-subagent.js') {
  fail('package.json must export ./standard-subagent')
}
for (const required of [
  'cordis.patch.yml', 'standard-subagent.js', 'vendor/**', 'locale/*.json', 'icon.svg',
  'README.md', 'SUBAGENTS.md', 'profile-patches/**', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'upstream.json',
]) {
  if (!Array.isArray(pkg.files) || !pkg.files.includes(required)) fail(`package.json files is missing ${required}`)
}

if (!exists(bridgePath)) fail('standard-subagent.js is missing')
else {
  const bridge = readText(bridgePath)
  try {
    // Parse the bridge body without spawning a child process or resolving its
    // DSH installation import (which exists only inside a running DSH).
    new Function(bridge
      .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
      .replace(/^export\s+(?=(?:const|let|var|function|class|async|default)\b)/gm, ''))
  } catch (error) {
    fail(`standard-subagent.js does not parse as JavaScript: ${error.message}`)
  }
  for (const snippet of ['@deepseek-ai/dsh-tool-subagent', 'allowedAgentPresets', "'idasql'", "'standard'"]) {
    if (!bridge.includes(snippet)) fail(`standard-subagent.js does not contain ${snippet}`)
  }
}

const jsType = new yaml.Type('tag:yaml.org,2002:js', {
  kind: 'scalar',
  construct: (data) => ({ __jsExpr: data }),
})
const schema = yaml.DEFAULT_SCHEMA.extend([jsType])
const loadEntryYaml = (file) => yaml.load(readText(file), { schema })

// The optional profile patch must stay small: it inserts the bridge plugin
// instead of restating a shipped preset.
const profilePatchPath = path.join(root, 'profile-patches', 'allowed-agent-presets.yml')
if (!exists(profilePatchPath)) fail('profile-patches/allowed-agent-presets.yml is missing')
else {
  const profilePatch = loadEntryYaml(profilePatchPath)
  if (!Array.isArray(profilePatch)) fail('profile-patches/allowed-agent-presets.yml must be a YAML list')
  else {
    const inserted = profilePatch.flatMap((entry) => entry?.insert ?? [])
    const bridgeRow = inserted.find((row) => row?.name === BRIDGE_SPECIFIER)
    if (!bridgeRow) fail(`profile-patches/allowed-agent-presets.yml must insert ${BRIDGE_SPECIFIER}`)
    if (inserted.some((row) => row?.id === 'preset-standard') || profilePatch.some((entry) => entry?.id === 'preset-standard')) {
      fail('profile-patches/allowed-agent-presets.yml must not restate preset-standard; use the bridge')
    }
  }
}

const patch = loadEntryYaml(path.join(root, 'cordis.patch.yml'))
const declaration = patch?.[0]?.insert?.find((row) => row?.id === 'preset-idasql')
if (!declaration) fail('cordis.patch.yml does not declare preset-idasql')
const config = declaration?.config
if (config?.id !== 'idasql') fail('preset config.id must be idasql')
if (config?.name !== 'IDASQL') fail('preset name must be IDASQL')
if (config?.order !== 5) fail('preset order must be 5')

const rows = config?.plugins ?? []
const byId = new Map(rows.filter((row) => row?.id).map((row) => [row.id, row]))
for (const required of [
  'persona', 'agent-instructions', 'time-context', 'tool-fs', 'tool-fs-search', 'tool-jobs',
  'tool-schedule', 'skill-filesystem', 'tool-skill', 'command-goal', 'tool-goal', 'planning',
  'compaction', 'delegation', 'tool-ask-user', 'tool-todo', 'tool-web', 'tool-cordis',
  'present', 'tool-document', 'tool-plugin-manager', 'tool-plugin-market',
]) {
  if (!byId.has(required)) fail(`preset row ${required} is missing`)
}
if (byId.has('tool-office')) fail('tool-office was renamed to tool-document in DSH 0.2.3-alpha.2')
if (byId.get('tool-document')?.name !== '@deepseek-ai/dsh-tool-document') fail('tool-document must use @deepseek-ai/dsh-tool-document')
if (byId.get('tool-cordis')?.name !== '@deepseek-ai/dsh-tool-cordis') fail('tool-cordis must use @deepseek-ai/dsh-tool-cordis')
if (byId.get('tool-schedule')?.name !== '@deepseek-ai/dsh-tool-schedule') fail('tool-schedule must use @deepseek-ai/dsh-tool-schedule')

const persona = byId.get('persona')
const prefixExpr = persona?.config?.prefix?.__jsExpr
if (!prefixExpr) fail('persona prefix is not a !!js expression')
else {
  if (!prefixExpr.includes("resolve('dsh-idasql-mode/package.json')")) fail('persona expression does not resolve this package')
  if (!prefixExpr.includes('vendor/idasql_agent.md')) fail('persona expression does not point at vendor/idasql_agent.md')
  if (!prefixExpr.includes('2,000 lines and 50 KB')) fail('persona no longer states the read tool paging limits')
}

const filesystem = byId.get('skill-filesystem')
if (filesystem?.config?.includeDefaultRoots !== false) fail('skill-filesystem must set includeDefaultRoots: false')
if (filesystem?.config?.watch !== true) fail('skill-filesystem must set watch: true')
const dirsExpr = filesystem?.config?.customSkillDirs?.__jsExpr
if (!dirsExpr) fail('skill-filesystem customSkillDirs is not a !!js expression')
else {
  if (!dirsExpr.includes("resolve('dsh-idasql-mode/package.json')")) fail('customSkillDirs expression does not resolve this package')
  if (!dirsExpr.includes('vendor/skills')) fail('customSkillDirs expression does not point at vendor/skills')
}

if (!byId.get('tool-skill')) fail('tool-skill row is missing')
if (byId.get('tool-fs')?.config?.applyPatch === false) fail('tool-fs must keep apply_patch enabled (the DSH 0.3 default)')
if (byId.get('tool-fs-search')?.config?.sampleOverCapGlobResults !== false) fail('tool-fs-search must set sampleOverCapGlobResults: false')

const delegation = byId.get('delegation')?.config ?? []
if (delegation.some((row) => row?.id === 'tool-subagent-list-agents')) fail('tool-subagent-control/list-agents no longer exists')
const subagent = delegation.find((row) => row?.id === 'tool-subagent')
if (subagent?.config?.modelSelectionSettings !== undefined) fail('tool-subagent must not use removed modelSelectionSettings')
if (subagent?.config?.modelSelection !== true) fail('tool-subagent must set modelSelection: true')
if (subagent?.config?.modelDiscovery !== true) fail('tool-subagent must set modelDiscovery: true')
if (delegation.find((row) => row?.id === 'tool-subagent-control')?.config?.interrupt !== false) fail('tool-subagent-control must set interrupt: false')

const pruner = byId.get('compaction')?.config?.find((row) => row?.id === 'tool-result-pruner')
const manualBytes = exists(manualPath) ? fs.statSync(manualPath).size : 0
if ((pruner?.config?.thresholdChars ?? 0) <= manualBytes) fail('tool-result-pruner threshold must cover the vendored manual read')
if (byId.get('tool-plugin-manager')?.disabled !== true) fail('tool-plugin-manager must stay disabled in this preset')
if (byId.get('tool-plugin-market')?.disabled !== true) fail('tool-plugin-market must stay disabled in this preset')

function compile(value) {
  if (!value || typeof value !== 'object') return
  if ('__jsExpr' in value) {
    try {
      // Compile only; the expressions use runtime baseUrl/process values.
      new Function('baseUrl', 'process', `return (${value.__jsExpr});`)
    } catch (error) {
      fail(`!!js expression does not compile: ${error.message}`)
    }
    return
  }
  if (Array.isArray(value)) for (const item of value) compile(item)
  else for (const item of Object.values(value)) compile(item)
}
compile(patch)
compile(loadEntryYaml(profilePatchPath))

for (const locale of ['en', 'zh']) {
  const file = path.join(root, 'locale', `${locale}.json`)
  if (!exists(file)) {
    fail(`locale/${locale}.json is missing`)
    continue
  }
  let meta
  try {
    meta = readJson(file)?.meta
  } catch (error) {
    fail(`locale/${locale}.json is not valid JSON: ${error.message}`)
    continue
  }
  if (typeof meta?.title !== 'string' || !meta.title.trim()) fail(`locale/${locale}.json needs meta.title`)
  if (typeof meta?.description !== 'string' || !meta.description.trim()) fail(`locale/${locale}.json needs meta.description`)
}

const iconPath = path.join(root, 'icon.svg')
if (!exists(iconPath)) fail('icon.svg is missing')
else {
  if (fs.statSync(iconPath).size > 256 * 1024) fail('icon.svg exceeds the 256 KiB icon limit')
}

for (const doc of ['README.md', 'SUBAGENTS.md']) {
  const file = path.join(root, doc)
  if (!exists(file)) {
    fail(`${doc} is missing`)
    continue
  }
}

const releaseTag = String(upstream.releaseTag ?? '')
const version = releaseTag.replace(/^v/, '')
if (!/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(releaseTag)) fail(`upstream.releaseTag is invalid: ${JSON.stringify(releaseTag)}`)
if (upstream.idasqlVersion !== version) fail('upstream.idasqlVersion does not match releaseTag')
if (upstream.skillsVersion !== version) fail('upstream.skillsVersion does not match releaseTag')
if (upstream.idasqlRepo !== 'https://github.com/allthingsida/idasql') fail('upstream.idasqlRepo is wrong')
if (upstream.skillsRepo !== 'https://github.com/allthingsida/idasql-skills') fail('upstream.skillsRepo is wrong')
for (const key of ['idasqlCommit', 'skillsCommit']) {
  if (!/^[0-9a-f]{40}$/.test(String(upstream[key] ?? ''))) fail(`upstream.${key} must be a full commit SHA`)
}
if (!upstream.updatedAt || Number.isNaN(Date.parse(upstream.updatedAt))) fail('upstream.updatedAt is invalid')

if (!exists(manualPath)) fail('vendor/idasql_agent.md is missing')
else if (fs.statSync(manualPath).size < 1000) fail('vendor/idasql_agent.md is unexpectedly small')
if (!exists(skillsDir)) fail('vendor/skills is missing')
else {
  const entries = fs.readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  if (entries.length !== 16) fail(`expected 16 vendored skills, found ${entries.length}`)
  for (const name of entries) {
    const skillFile = path.join(skillsDir, name, 'SKILL.md')
    if (!exists(skillFile)) {
      fail(`vendored skill ${name} has no SKILL.md`)
      continue
    }
    const text = readText(skillFile)
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
    if (!frontmatter) {
      fail(`vendored skill ${name} has no YAML frontmatter`)
      continue
    }
    let parsed
    try {
      parsed = yaml.load(frontmatter[1])
    } catch (error) {
      fail(`vendored skill ${name} frontmatter is invalid YAML: ${error.message}`)
      continue
    }
    if (parsed?.name !== name) fail(`vendored skill ${name} declares name ${JSON.stringify(parsed?.name)}`)
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parsed?.name ?? '')) fail(`vendored skill ${name} name is not kebab-case`)
    if (typeof parsed?.description !== 'string' || !parsed.description.trim()) fail(`vendored skill ${name} has no description`)
  }
  const connect = path.join(skillsDir, 'connect', 'SKILL.md')
  if (!exists(connect) || !readText(connect).includes(`idasql v${version}`)) {
    fail(`vendored connect skill does not name idasql v${version}`)
  }
}

for (const license of ['idasql-LICENSE', 'idasql-skills-LICENSE']) {
  const file = path.join(root, 'vendor', 'licenses', license)
  if (!exists(file)) fail(`vendor/licenses/${license} is missing`)
  else if (!readText(file).includes('Human-Origin Source License v1.0')) fail(`vendor/licenses/${license} is not the expected license`)
}
if (!exists(path.join(root, 'LICENSE'))) fail('root LICENSE is missing')
const noticesPath = path.join(root, 'THIRD_PARTY_NOTICES.md')
if (!exists(noticesPath)) fail('THIRD_PARTY_NOTICES.md is missing')
else {
  const notices = readText(noticesPath)
  for (const url of ['https://github.com/allthingsida/idasql', 'https://github.com/allthingsida/idasql-skills']) {
    if (!notices.includes(url)) fail(`THIRD_PARTY_NOTICES.md does not mention ${url}`)
  }
}

const manifestPath = path.join(root, 'vendor', 'manifest.json')
if (!exists(manifestPath)) fail('vendor/manifest.json is missing')
else {
  const manifest = readJson(manifestPath)
  if (manifest.release !== releaseTag) fail('vendor/manifest.json release does not match upstream.json')
  if (manifest.version !== version) fail('vendor/manifest.json version does not match upstream.json')
  const actual = new Map()
  const walk = (dir, base = dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full, base)
      else if (entry.isFile()) actual.set(posix(path.relative(base, full)), sha256(full))
    }
  }
  walk(path.join(root, 'vendor'))
  actual.delete('manifest.json')
  const expected = manifest.files ?? {}
  for (const [relative, hash] of Object.entries(expected)) {
    if (!actual.has(relative)) fail(`vendor/manifest.json lists missing file ${relative}`)
    else if (actual.get(relative) !== hash) fail(`vendored file was modified: ${relative}`)
  }
  for (const relative of actual.keys()) {
    if (!(relative in expected)) fail(`vendored file is not in the manifest: ${relative}`)
  }
}

if (failures.length > 0) {
  console.error(`Validation failed with ${failures.length} issue(s):`)
  for (const failure of failures) console.error(`- ${failure}`)
  process.exitCode = 1
} else {
  const skills = fs.readdirSync(skillsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length
  console.log(`OK: IDASQL ${releaseTag}; ${skills} skills; manual ${fs.statSync(manualPath).size} bytes; DSH ${DSH_TARGET}; bridge and profile patch present; vendored manifest verified.`)
}
