import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

export const repo = path.resolve(import.meta.dirname, '..')
export const outputDirectory = path.join(repo, 'src/wasm')
export const fingerprintFile = path.join(outputDirectory, 'source-fingerprint.txt')
export const outputFingerprintFile = path.join(outputDirectory, 'output-fingerprint.txt')
const OUTPUT_FILES = ['brickvision.d.ts', 'brickvision.js', 'brickvision_bg.wasm', 'brickvision_bg.wasm.d.ts']
const ROOT_FILES = ['Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', '.cargo/config.toml']

/** SHA-256 over the generated files. Git may change the line endings of the text files, but never the kernel. */
export async function outputFingerprint(directory = outputDirectory) {
  const hash = createHash('sha256')
  for (const file of OUTPUT_FILES) {
    const bytes = await readFile(path.join(directory, file))
    hash.update(`${file}\0`).update(file.endsWith('.wasm') ? bytes : bytes.toString('utf8').replaceAll('\r\n', '\n')).update('\0')
  }
  return hash.digest('hex')
}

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
