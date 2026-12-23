import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

export const repo = path.resolve(import.meta.dirname, '..')
export const outputDirectory = path.join(repo, 'src/wasm')
export const fingerprintFile = path.join(outputDirectory, 'source-fingerprint.txt')
const ROOT_FILES = ['Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', '.cargo/config.toml']

/** SHA-256 over every file that influences the kernel, independent of line endings. */
export async function sourceFingerprint() {
  const entries = await readdir(path.join(repo, 'crates'), { recursive: true, withFileTypes: true })
  const files = entries
    .filter(entry => entry.isFile() && /\.(rs|toml)$/.test(entry.name))
    .map(entry => path.relative(repo, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  const hash = createHash('sha256')
  for (const file of [...ROOT_FILES, ...files].sort()) {
    hash.update(`${file}\0${(await readFile(path.join(repo, file), 'utf8')).replaceAll('\r\n', '\n')}\0`)
  }
  return hash.digest('hex')
}
