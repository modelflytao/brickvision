// Runs cargo for this workspace: node scripts/cargo.mjs <cargo arguments>
// Without Visual Studio's C++ tools, Windows machines use the GNU host toolchain of the pinned version.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { repo } from './wasm-fingerprint.mjs'

function hasMsvc() {
  const vswhere = path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft Visual Studio/Installer/vswhere.exe')
  if (!existsSync(vswhere)) return false
  const result = spawnSync(vswhere, ['-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8' })
  return result.status === 0 && result.stdout.trim() !== ''
}

export function cargo(args) {
  const env = { ...process.env }
  if (process.platform === 'win32' && !env.RUSTUP_TOOLCHAIN && !hasMsvc()) {
    const version = /channel = "([^"]+)"/.exec(readFileSync(path.join(repo, 'rust-toolchain.toml'), 'utf8'))[1]
    env.RUSTUP_TOOLCHAIN = `${version}-x86_64-pc-windows-gnu`
  }
  const result = spawnSync('cargo', args, { cwd: repo, stdio: 'inherit', env })
  if (result.error?.code === 'ENOENT') {
    console.error('Rust is not installed. It is only needed to change the kernel: https://rustup.rs')
    return 1
  }
  if (result.error) throw result.error
  if (result.status !== 0 && env.RUSTUP_TOOLCHAIN) {
    console.error(`If the toolchain is missing, run:\n  rustup toolchain install ${env.RUSTUP_TOOLCHAIN} --profile minimal -c clippy -c rustfmt -t wasm32-unknown-unknown`)
  }
  return result.status ?? 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(cargo(process.argv.slice(2)))
