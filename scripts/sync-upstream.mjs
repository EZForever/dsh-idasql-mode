// Copy the coupled IDASQL manual and skills from the two upstream checkouts
// into this bundle's vendor/ directory.
//
// The workflow checks both repositories out at the same release tag, then runs:
//   RELEASE_TAG=v0.0.20 \
//   IDASQL_COMMIT=<sha> SKILLS_COMMIT=<sha> \
//   node scripts/sync-upstream.mjs
//
// Local use, after cloning both upstreams:
//   git clone --depth 1 --branch v0.0.20 https://github.com/allthingsida/idasql.git .upstream/idasql
//   git clone --depth 1 --branch v0.0.20 https://github.com/allthingsida/idasql-skills.git .upstream/idasql-skills
//   RELEASE_VERSION=0.0.20 node scripts/sync-upstream.mjs
//
// Every copied byte is an upstream byte. The generated vendor/manifest.json
// records SHA-256 hashes so validate.mjs can prove the content was not edited.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const idasqlDir = process.env.UPSTREAM_IDASQL_DIR || path.join(root, '.upstream', 'idasql')
const skillsDir = process.env.UPSTREAM_SKILLS_DIR || path.join(root, '.upstream', 'idasql-skills')
const vendorDir = path.join(root, 'vendor')
const vendorNext = path.join(root, 'vendor.next')
const upstreamFile = path.join(root, 'upstream.json')

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const exists = (file) => fs.existsSync(file)
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const posix = (value) => value.split(path.sep).join('/')

function fail(message) {
  console.error(`sync-upstream: ${message}`)
  process.exit(1)
}

function findFirst(candidates) {
  for (const candidate of candidates) if (exists(candidate)) return candidate
  return undefined
}

function pluginManifest(dir) {
  const file = findFirst([
    path.join(dir, 'plugins', 'idasql', '.codex-plugin', 'plugin.json'),
    path.join(dir, 'plugins', 'idasql', '.claude-plugin', 'plugin.json'),
    path.join(dir, '.codex-plugin', 'plugin.json'),
    path.join(dir, '.claude-plugin', 'plugin.json'),
  ])
  if (!file) fail(`could not find the IDASQL plugin manifest under ${dir}`)
  return readJson(file)
}

function gitHead(dir) {
  try {
    return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

function walk(dir, base = dir, files = {}) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, base, files)
    else if (entry.isFile()) files[posix(path.relative(base, full))] = sha256(full)
    else fail(`unexpected non-file entry in vendor tree: ${full}`)
  }
  return files
}

if (!exists(idasqlDir)) fail(`missing IDASQL checkout: ${idasqlDir}`)
if (!exists(skillsDir)) fail(`missing IDASQL skills checkout: ${skillsDir}`)

const manifest = pluginManifest(skillsDir)
const skillsVersion = String(manifest.version ?? '')
if (!/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(skillsVersion)) {
  fail(`unexpected skills manifest version: ${JSON.stringify(manifest.version)}`)
}

const explicitInput = (process.env.RELEASE_TAG ?? '').trim()
const explicitTag = explicitInput && !explicitInput.startsWith('v') ? `v${explicitInput}` : explicitInput
const explicitVersion = (process.env.RELEASE_VERSION ?? '').trim().replace(/^v/, '')
const savedTag = exists(upstreamFile) ? String(readJson(upstreamFile).releaseTag ?? '') : ''
const releaseTag = explicitTag || (explicitVersion ? `v${explicitVersion}` : (savedTag || `v${skillsVersion}`))
const version = releaseTag.replace(/^v/, '')
if (version !== skillsVersion) {
  fail(`release ${releaseTag} does not match the skills manifest version ${skillsVersion}; refusing to vendor mismatched content`)
}

const manualSrc = findFirst([
  path.join(idasqlDir, 'prompts', 'idasql_agent.md'),
  path.join(idasqlDir, 'idasql_agent.md'),
])
if (!manualSrc) fail(`missing prompts/idasql_agent.md under ${idasqlDir}`)
const skillsSrc = findFirst([
  path.join(skillsDir, 'plugins', 'idasql', 'skills'),
  path.join(skillsDir, 'skills'),
])
if (!skillsSrc) fail(`missing the IDASQL skills tree under ${skillsDir}`)

const idasqlLicense = findFirst([path.join(idasqlDir, 'LICENSE'), path.join(idasqlDir, 'LICENSE.md')])
const skillsLicense = findFirst([path.join(skillsDir, 'LICENSE'), path.join(skillsDir, 'LICENSE.md')])
if (!idasqlLicense) fail(`missing the IDASQL LICENSE under ${idasqlDir}`)
if (!skillsLicense) fail(`missing the IDASQL skills LICENSE under ${skillsDir}`)

const skillEntries = fs.readdirSync(skillsSrc, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
if (skillEntries.length !== 16) fail(`expected 16 skill directories, found ${skillEntries.length}`)
const connectSkill = path.join(skillsSrc, 'connect', 'SKILL.md')
if (!exists(connectSkill)) fail('missing connect/SKILL.md')
if (!fs.readFileSync(connectSkill, 'utf8').includes(`idasql v${version}`)) {
  fail(`connect/SKILL.md does not name idasql v${version}`)
}

fs.rmSync(vendorNext, { recursive: true, force: true })
fs.mkdirSync(vendorNext, { recursive: true })
fs.copyFileSync(manualSrc, path.join(vendorNext, 'idasql_agent.md'))
fs.cpSync(skillsSrc, path.join(vendorNext, 'skills'), { recursive: true, force: true })
const licenseDir = path.join(vendorNext, 'licenses')
fs.mkdirSync(licenseDir, { recursive: true })
fs.copyFileSync(idasqlLicense, path.join(licenseDir, 'idasql-LICENSE'))
fs.copyFileSync(skillsLicense, path.join(licenseDir, 'idasql-skills-LICENSE'))
const idasqlNotices = findFirst([path.join(idasqlDir, 'THIRD-PARTY-NOTICES.md')])
if (idasqlNotices) fs.copyFileSync(idasqlNotices, path.join(licenseDir, 'idasql-THIRD-PARTY-NOTICES.md'))

const files = walk(vendorNext)
fs.writeFileSync(
  path.join(vendorNext, 'manifest.json'),
  `${JSON.stringify({ release: releaseTag, version, files }, null, 2)}\n`,
)

fs.rmSync(vendorDir, { recursive: true, force: true })
fs.renameSync(vendorNext, vendorDir)

const previous = exists(upstreamFile) ? readJson(upstreamFile) : undefined
const idasqlCommit = (process.env.IDASQL_COMMIT ?? '').trim() || gitHead(idasqlDir)
const skillsCommit = (process.env.SKILLS_COMMIT ?? '').trim() || gitHead(skillsDir)
const unchanged = previous?.releaseTag === releaseTag
  && previous?.idasqlCommit === idasqlCommit
  && previous?.skillsCommit === skillsCommit

fs.writeFileSync(
  upstreamFile,
  `${JSON.stringify({
    releaseTag,
    idasqlVersion: version,
    skillsVersion,
    idasqlCommit,
    skillsCommit,
    idasqlRepo: 'https://github.com/allthingsida/idasql',
    skillsRepo: 'https://github.com/allthingsida/idasql-skills',
    updatedAt: unchanged ? previous.updatedAt : new Date().toISOString(),
  }, null, 2)}\n`,
)

console.log(`Vendored IDASQL ${releaseTag}: ${skillEntries.length} skills, manual ${fs.statSync(manualSrc).size} bytes.`)
console.log(`Wrote vendor/manifest.json (${Object.keys(files).length} files) and upstream.json.`)
