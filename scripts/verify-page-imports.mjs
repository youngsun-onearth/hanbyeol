import { readFile, readdir, stat } from 'node:fs/promises'
import { basename, dirname, extname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))

// Include lazy pages, local dependencies and worker URLs. Resolve from each
// importing file, independently of the terminal's cwd. Never mutate sources.
export async function verifyPageImports(root = projectRoot) {
  const entry = resolve(root, 'src/main.ts')
  const visited = new Set(), missing = [], direct = []
  async function findModule(base) {
    const candidates = extname(base) ? [base] : [base, base + '.ts', base + '.tsx', base + '.js', base + '.css', resolve(base, 'index.ts')]
    for (const candidate of candidates) {
      try {
        if (!(await stat(candidate)).isFile()) continue
        // Enforce the spelling that also works on case-sensitive hosts.
        if (!(await readdir(dirname(candidate))).includes(basename(candidate))) continue
        return candidate
      } catch (error) { if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error }
    }
  }
  async function visit(file) {
    if (visited.has(file)) return
    visited.add(file)
    const source = await readFile(file, 'utf8')
    const references = [
      ...source.matchAll(/\b(?:from\s+|import\s*(?:\(\s*)?)['"](\.[^'"]+)['"]/g),
      ...source.matchAll(/\bnew\s+URL\s*\(\s*['"](\.[^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g),
    ]
    for (const reference of references) {
      const specifier = reference[1]
      const target = await findModule(resolve(dirname(file), specifier))
      if (!target) { missing.push(`${relative(root, file)} → ${specifier}`); continue }
      if (file === entry) direct.push({ specifier, file: relative(root, target) })
      if (/\.[cm]?[jt]sx?$/.test(target)) await visit(target)
    }
  }
  await visit(entry)
  if (missing.length) throw Error(`페이지 파일을 찾을 수 없습니다. 파일과 대소문자를 확인하거나 원본을 복원해 주세요.\n${missing.join('\n')}`)
  return { direct, moduleCount: visited.size }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await verifyPageImports()
    console.log(`페이지 경로 검사 통과: 진입 모듈 ${result.direct.length}개, 관련 코드·워커 ${result.moduleCount}개.`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
