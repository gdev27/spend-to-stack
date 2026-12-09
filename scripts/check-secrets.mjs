import { execSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
let failed = false

function fail(message) {
  console.error(message)
  failed = true
}

try {
  const tracked = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean)
  for (const file of tracked) {
    if (/(^|\/)\.env($|\.)/.test(file) && !file.endsWith('.env.example')) {
      fail(`Tracked env file: ${file}`)
    }
  }
} catch {
  // not a git repo yet
}

const skipDirs = new Set(['node_modules', '.expo', '.git', 'android', 'ios', 'dist', 'coverage', 'web-build'])
const keyAssignment =
  /(?:COINGECKO_API_KEY|JUPITER_API_KEY|x-cg-(?:pro|demo)-api-key|x-api-key)\s*[:=]\s*['"](?!YOUR_API_KEY)[A-Za-z0-9_-]{20,}['"]/i
const cgToken = /\bCG-[A-Za-z0-9]{16,}\b/
const publicSecret = /EXPO_PUBLIC_[A-Z0-9_]*(?:KEY|SECRET|TOKEN)\s*=\s*(?!YOUR_API_KEY)\S+/

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name) || name === 'package-lock.json') continue
    const path = join(dir, name)
    const stat = statSync(path)
    if (stat.isDirectory()) {
      walk(path)
      continue
    }
    if (!/\.(ts|tsx|js|jsx|mjs|cjs|json|md|env|yml|yaml)$/.test(name) || name.endsWith('.env.example')) continue
    if (name === '.env' || name === '.env.local' || name.endsWith('.env.local')) continue
    const text = readFileSync(path, 'utf8')
    if (keyAssignment.test(text)) fail(`Possible hardcoded key in ${path}`)
    if (cgToken.test(text)) fail(`Possible CoinGecko token in ${path}`)
    if (publicSecret.test(text)) fail(`Public env name looks like a secret: ${path}`)
  }
}

walk(root)

if (failed) {
  console.error('check-secrets failed')
  process.exit(1)
}
console.log('check-secrets ok')
