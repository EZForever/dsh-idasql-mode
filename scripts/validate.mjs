// Validate the bundle, the pinned upstream content, and the unmodified-content
// manifest. CI runs this on every push and after the scheduled upstream update.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
const fail = (message) => failures.push(message)
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const exists = (file) => fs.existsSync(file)
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const posix = (value) => value.split(path.sep).join('/')

const pkg = readJson(path.join(root, 'package.json'))
const upstream = readJson(path.join(root, 'upstream.json'))

if (pkg.name !== 'dsh-idasql-mode') fail(`package name must stay "dsh-idasql-mode", got ${JSON.stringify(pkg.name)}`)
if (pkg.dsh?.bundle?.patch !== './cordis.patch.yml') fail('package.json dsh.bundle.patch must be ./cordis.patch.yml')
if (pkg.exports?.['./package.json'] !== './package.json') fail('package.json must export ./package.json for self-resolution')
if (pkg.exports?.['./icon'] !== './icon.svg') fail('package.json must export ./icon')
for (const required of ['cordis.patch.yml', 'vendor/**', 'locale/*.json', 'icon.svg', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'upstream.json']) {
  if (!Array.isArray(pkg.files) || !pkg.files.includes(required)) fail(`package.json files is missing ${required}`)
}

const jsType = new yaml.Type('tag:yaml.org,2002:js', {
  kind: 'scalar',
  construct: (data) => ({ __jsExpr: data }),
})
const schema = yaml.DEFAULT_SCHEMA.extend([jsType])
const patch = yaml.load(fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8'), { schema })
const declaration = patch?.[0]?.insert?.find((row) => row?.id === 'preset-idasql')
if (!declaration) fail('cordis.patch.yml does not declare preset-idasql')
const config = declaration?.config
if (config?.id !== 'idasql') fail('preset config.id must be idasql')
if (config?.name !== 'IDASQL') fail('preset name must be IDASQL')
if (config?.order !== 5) fail('preset order must be 5')

const rows = config?.plugins ?? []
const byId = new Map(rows.filter((row) => row?.id).map((row) => [row.id, row]))
const persona = byId.get('persona')
const prefixExpr = persona?.config?.prefix?.__jsExpr
if (!prefixExpr) fail('persona prefix is not a !!js expression')
else {
  if (!prefixExpr.includes("resolve('dsh-idasql-mode/package.json')")) fail('persona expression does not resolve this package')
  if (!prefixExpr.includes('vendor/idasql_agent.md')) fail('persona expression does not point at vendor/idasql_agent.md')
}

const filesystem = byId.get('skill-filesystem')
if (filesystem?.config?.includeDefaultRoots !== false) fail('skill-filesystem must set includeDefaultRoots: false')
const dirsExpr = filesystem?.config?.customSkillDirs?.__jsExpr
if (!dirsExpr) fail('skill-filesystem customSkillDirs is not a !!js expression')
else {
  if (!dirsExpr.includes("resolve('dsh-idasql-mode/package.json')")) fail('customSkillDirs expression does not resolve this package')
  if (!dirsExpr.includes('vendor/skills')) fail('customSkillDirs expression does not point at vendor/skills')
}

if (!byId.get('tool-skill')) fail('tool-skill row is missing')
const delegation = byId.get('delegation')?.config ?? []
if (delegation.some((row) => row?.id === 'tool-subagent-list-agents')) fail('tool-subagent-control/list-agents no longer exists in DSH 0.2.2')
const subagent = delegation.find((row) => row?.id === 'tool-subagent')
if (subagent?.config?.modelSelectionSettings !== undefined) fail('tool-subagent must not use removed modelSelectionSettings')
if (subagent?.config?.modelSelection !== true) fail('tool-subagent must set modelSelection: true')
if (subagent?.config?.modelDiscovery !== true) fail('tool-subagent must set modelDiscovery: true')
if (delegation.find((row) => row?.id === 'tool-subagent-control')?.config?.interrupt !== false) fail('tool-subagent-control must set interrupt: false')
if (byId.get('tool-fs')?.config?.applyPatch !== false) fail('tool-fs must set applyPatch: false')
const pruner = byId.get('compaction')?.config?.find((row) => row?.id === 'tool-result-pruner')
if ((pruner?.config?.thresholdChars ?? 0) < 150000) fail('tool-result-pruner threshold must cover the ~140 KB manual read')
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

const vendorDir = path.join(root, 'vendor')
const skillsDir = path.join(vendorDir, 'skills')
const manualPath = path.join(vendorDir, 'idasql_agent.md')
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
    const text = fs.readFileSync(skillFile, 'utf8')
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
  if (!exists(connect) || !fs.readFileSync(connect, 'utf8').includes(`idasql v${version}`)) {
    fail(`vendored connect skill does not name idasql v${version}`)
  }
}

for (const license of ['idasql-LICENSE', 'idasql-skills-LICENSE']) {
  const file = path.join(vendorDir, 'licenses', license)
  if (!exists(file)) fail(`vendor/licenses/${license} is missing`)
  else if (!fs.readFileSync(file, 'utf8').includes('Human-Origin Source License v1.0')) fail(`vendor/licenses/${license} is not the expected license`)
}
if (!exists(path.join(root, 'LICENSE'))) fail('root LICENSE is missing')
const noticesPath = path.join(root, 'THIRD_PARTY_NOTICES.md')
if (!exists(noticesPath)) fail('THIRD_PARTY_NOTICES.md is missing')
else {
  const notices = fs.readFileSync(noticesPath, 'utf8')
  for (const url of ['https://github.com/allthingsida/idasql', 'https://github.com/allthingsida/idasql-skills']) {
    if (!notices.includes(url)) fail(`THIRD_PARTY_NOTICES.md does not mention ${url}`)
  }
}

const manifestPath = path.join(vendorDir, 'manifest.json')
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
  walk(vendorDir)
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
  console.log(`OK: IDASQL ${releaseTag}; ${skills} skills; manual ${fs.statSync(manualPath).size} bytes; vendored manifest verified.`)
}
