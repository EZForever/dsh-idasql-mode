// Resolve the newest release tag present in BOTH upstream repositories.
// The workflow checks out both repositories at this tag, which guarantees the
// manual and the skills come from the same release.
//
// Outputs `tag` and `version` to $GITHUB_OUTPUT when set; always prints JSON.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

const IDASQL_REPO = process.env.IDASQL_REPO_URL || 'https://github.com/allthingsida/idasql.git'
const SKILLS_REPO = process.env.SKILLS_REPO_URL || 'https://github.com/allthingsida/idasql-skills.git'
const explicitInput = (process.env.RELEASE_TAG ?? '').trim()
const explicitTag = explicitInput && !explicitInput.startsWith('v') ? `v${explicitInput}` : explicitInput

function fail(message) {
  console.error(`resolve-release: ${message}`)
  process.exit(1)
}

function listTags(url) {
  let output
  try {
    output = execFileSync('git', ['ls-remote', '--tags', url], { encoding: 'utf8' })
  } catch (error) {
    fail(`git ls-remote failed for ${url}: ${error.message}`)
  }
  const tags = new Map()
  for (const line of output.split(/\r?\n/)) {
    if (!line.trim()) continue
    const [sha, ref] = line.trim().split(/\s+/)
    const match = /^refs\/tags\/(v\d+(?:\.\d+)*)(\^\{\})?$/.exec(ref)
    if (!match) continue
    const name = match[1]
    const current = tags.get(name) ?? {}
    if (match[2] === '^{}') current.peeled = sha
    else current.sha = sha
    tags.set(name, current)
  }
  return tags
}

function compareTags(a, b) {
  const pa = a.slice(1).split('.').map(Number)
  const pb = b.slice(1).split('.').map(Number)
  for (let index = 0; index < Math.max(pa.length, pb.length); index += 1) {
    const difference = (pa[index] ?? 0) - (pb[index] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

const idasqlTags = listTags(IDASQL_REPO)
const skillsTags = listTags(SKILLS_REPO)
const common = [...idasqlTags.keys()]
  .filter((tag) => skillsTags.has(tag))
  .sort(compareTags)

let tag
if (explicitTag) {
  if (!idasqlTags.has(explicitTag)) fail(`${explicitTag} is not a tag in ${IDASQL_REPO}`)
  if (!skillsTags.has(explicitTag)) fail(`${explicitTag} is not a tag in ${SKILLS_REPO}`)
  tag = explicitTag
} else {
  tag = common.at(-1)
  if (!tag) fail('no common vX.Y.Z tag exists in both upstream repositories')
}

const version = tag.replace(/^v/, '')
const result = { tag, version }
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `tag=${tag}\nversion=${version}\n`)
}
console.log(JSON.stringify(result, null, 2))
