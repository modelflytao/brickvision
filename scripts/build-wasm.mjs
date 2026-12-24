// Compiles the Rust kernel and regenerates src/wasm. Only needed after changing Rust sources.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { cargo } from './cargo.mjs'
import { fingerprintFile, outputDirectory, outputFingerprint, outputFingerprintFile, repo, sourceFingerprint } from './wasm-fingerprint.mjs'

const VERSION = '0.2.130'
const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { cwd: repo, stdio: 'inherit', ...options })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
  return result
}

const bindgen = path.join(repo, 'output/tools/bin', process.platform === 'win32' ? 'wasm-bindgen.exe' : 'wasm-bindgen')
const installed = existsSync(bindgen) && run(bindgen, ['--version'], { stdio: 'pipe', encoding: 'utf8' }).stdout.trim().endsWith(VERSION)
if (!installed) {
  console.error(`wasm-bindgen ${VERSION} is missing. Either run\n  cargo install wasm-bindgen-cli --version ${VERSION} --locked --root output/tools\nor unpack the executable from https://github.com/wasm-bindgen/wasm-bindgen/releases/tag/${VERSION} into output/tools/bin`)
  process.exit(1)
}
// Panic messages name source files; without this they would publish the user's home directory.
const cargoHome = process.env.CARGO_HOME ?? path.join(os.homedir(), '.cargo')
const remap = `target.wasm32-unknown-unknown.rustflags=${JSON.stringify([`--remap-path-prefix=${cargoHome}=cargo`])}`
const built = cargo(['build', '--config', remap, '--release', '--locked', '--target', 'wasm32-unknown-unknown', '-p', 'brickvision-wasm'])
if (built !== 0) process.exit(built)
await mkdir(outputDirectory, { recursive: true })
run(bindgen, ['--target', 'web', '--out-name', 'brickvision', '--out-dir', outputDirectory, path.join(repo, 'target/wasm32-unknown-unknown/release/brickvision_wasm.wasm')])
await writeFile(fingerprintFile, `${await sourceFingerprint()}\n`)
await writeFile(outputFingerprintFile, `${await outputFingerprint()}\n`)
