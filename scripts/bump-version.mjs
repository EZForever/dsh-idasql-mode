// Increment the bundle version in package.json and package-lock.json.
//
// The scheduled upstream updater runs this only when vendored content changed,
// so every content update is a distinct package version for DSH's update
// checks. Minor and major bumps remain manual plugin-release decisions.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const allowed = new Set(['patch', 'minor', 'major', '--dry-run'])
const args = process.argv.slice(2)
for (const arg of args) {
  if (!allowed.has(arg)) {
    console.error(`bump-version: unknown argument ${JSON.stringify(arg)}`)
    process.exit(1)
  }
}

const kind = args.find((arg) => arg !== '--dry-run') ?? 'patch'
const dryRun = args.includes('--dry-run')
const pkgPath = path.join(root, 'package.json')
const lockPath = path.join(root, 'package-lock.json')
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)

const pkg = readJson(pkgPath)
const lock = readJson(lockPath)
const current = String(pkg.version ?? '')
const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(current)
if (!match) {
  console.error(`bump-version: package.json version must be a stable x.y.z release, got ${JSON.stringify(current)}`)
  process.exit(1)
}
if (lock.version !== current || lock.packages?.['']?.version !== current) {
  console.error(`bump-version: package.json and package-lock.json versions disagree (${current})`)
  process.exit(1)
}

const [major, minor, patch] = match.slice(1).map(Number)
const next = kind === 'major'
  ? `${major + 1}.0.0`
  : kind === 'minor'
    ? `${major}.${minor + 1}.0`
    : `${major}.${minor}.${patch + 1}`

if (dryRun) {
  console.log(next)
  process.exit(0)
}

pkg.version = next
lock.version = next
if (lock.packages?.['']) lock.packages[''].version = next
writeJson(pkgPath, pkg)
writeJson(lockPath, lock)

// The GitHub Actions job reads this to put the new version in its commit.
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `version=${next}\n`)
console.log(`Bumped dsh-idasql-mode ${current} -> ${next}`)
