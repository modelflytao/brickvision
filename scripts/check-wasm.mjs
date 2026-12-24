// Verifies that the committed kernel matches the Rust sources and is unchanged since it was built. Does not need a Rust toolchain.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { fingerprintFile, outputDirectory, outputFingerprint, outputFingerprintFile, sourceFingerprint } from './wasm-fingerprint.mjs'

const MAX_GZIP_BYTES = 300 * 1024
const recorded = (await readFile(fingerprintFile, 'utf8')).trim()
if (recorded !== await sourceFingerprint()) {
  console.error('src/wasm is out of date with the Rust sources. Run: npm run build:wasm')
  process.exit(1)
}
if ((await readFile(outputFingerprintFile, 'utf8')).trim() !== await outputFingerprint()) {
  console.error('Files in src/wasm have changed since the kernel was built. Run: npm run build:wasm')
  process.exit(1)
}
const bytes = await readFile(path.join(outputDirectory, 'brickvision_bg.wasm'))
await WebAssembly.compile(bytes)
const size = gzipSync(bytes).length
if (size > MAX_GZIP_BYTES) {
  console.error(`The kernel is ${size} bytes after gzip; the limit is ${MAX_GZIP_BYTES}.`)
  process.exit(1)
}
console.log(`Kernel matches its sources (${bytes.length} bytes, ${size} after gzip).`)
