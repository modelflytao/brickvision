import nodeTest from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, copyFile, writeFile, readFile, access } from 'node:fs/promises'
import path from 'node:path'
import net from 'node:net'
import http from 'node:http'
import { spawn } from 'node:child_process'

// start.bat and start-dev.ps1 only exist for Windows.
const test = process.platform === 'win32' ? nodeTest : nodeTest.skip
// Each launch starts several system tools, which take seconds each on a slow machine.
const timeout = 180_000
const repo = path.resolve(import.meta.dirname, '../..')
const workspace = path.join(repo, 'output/startup-tests')
await mkdir(workspace, { recursive: true })
const run = (args, cwd, onStart) => new Promise((resolve, reject) => {
  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...args], { cwd, windowsHide: true })
  onStart?.(child)
  let output = ''
  child.stdout.on('data', data => { output += data })
  child.stderr.on('data', data => { output += data })
  child.on('error', reject)
  child.on('exit', code => resolve({ code, output }))
})
const freePort = () => new Promise(resolve => {
  const server = net.createServer()
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port
    server.close(() => resolve(port))
  })
})
async function fixture(t) {
  const root = await mkdtemp(path.join(workspace, 'fixture with spaces-'))
  await mkdir(path.join(root, 'scripts'))
  await mkdir(path.join(root, 'node_modules/next/dist/bin'), { recursive: true })
  await mkdir(path.join(root, 'src'))
  await writeFile(path.join(root, 'src/page.ts'), 'export const value = 1\n')
  await copyFile(path.join(repo, 'scripts/start-dev.ps1'), path.join(root, 'scripts/start-dev.ps1'))
  await copyFile(path.join(repo, 'start.bat'), path.join(root, 'start.bat'))
  await writeFile(path.join(root, 'package.json'), JSON.stringify({ engines: { node: '>=22.12.0' }, scripts: { build: 'node build.cjs' } }))
  await writeFile(path.join(root, 'build.cjs'), `const fs=require('fs');fs.mkdirSync('.next',{recursive:true});fs.writeFileSync('.next/BUILD_ID',String(Date.now()));fs.appendFileSync('build-count','x');`)
  await writeFile(path.join(root, 'node_modules/next/dist/bin/next'), `
    const fs=require('fs'),http=require('http');
    fs.writeFileSync('launched.json',JSON.stringify({pid:process.pid,args:process.argv.slice(2)}));
    if(fs.existsSync('hang-server'))setInterval(()=>{},1000);
    else http.createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<html><title>BrickVision</title></html>')}).listen(Number(process.argv[process.argv.indexOf('-p')+1]),'127.0.0.1');
  `)
  const launchers = new Set()
  t.after(async () => {
    // A test that timed out may still be launching. Without this its server would outlive the
    // tests and keep them from exiting.
    await Promise.all([...launchers].filter(child => child.exitCode === null).map(child => new Promise(resolve => {
      spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', resolve).on('exit', resolve)
    })))
    try {
      const { pid } = JSON.parse(await readFile(path.join(root, 'launched.json'), 'utf8'))
      const literal = root.replaceAll("'", "''")
      await run(['-Command', `$p=Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}'; if ($p -and $p.CommandLine.Contains('${literal}')) { Stop-Process -Id ${pid} }`], repo)
    } catch { /* The launcher may have failed before creating a child. */ }
  })
  return { root, launch: args => run(['-File', path.join(root, 'scripts/start-dev.ps1'), '-NoBrowser', ...args], root, child => launchers.add(child)) }
}

test('starts from a path with spaces and reuses its healthy server', { timeout }, async t => {
  const f = await fixture(t), port = await freePort()
  const first = await f.launch(['-Port', String(port), '-TimeoutSeconds', '10'])
  assert.equal(first.code, 0, first.output)
  const before = JSON.parse(await readFile(path.join(f.root, 'launched.json'), 'utf8'))
  assert.ok(before.args.includes('--webpack'))
  const second = await f.launch(['-Port', String(port), '-TimeoutSeconds', '10'])
  assert.equal(second.code, 0, second.output)
  assert.equal(JSON.parse(await readFile(path.join(f.root, 'launched.json'), 'utf8')).pid, before.pid)
  const mismatch = await f.launch(['-Production', '-Port', String(port), '-TimeoutSeconds', '10'])
  assert.notEqual(mismatch.code, 0, 'production must not silently reuse a development service')
  assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).status, 200)
})

test('production builds missing and stale output before starting', { timeout }, async t => {
  const f = await fixture(t)
  let port = await freePort()
  const first = await f.launch(['-Production', '-Port', String(port), '-TimeoutSeconds', '10'])
  assert.equal(first.code, 0, first.output)
  assert.equal(await readFile(path.join(f.root, 'build-count'), 'utf8'), 'x')
  const { pid } = JSON.parse(await readFile(path.join(f.root, 'launched.json'), 'utf8'))
  await run(['-Command', `Stop-Process -Id ${pid}`], repo)
  port = await freePort()
  const unchanged = await f.launch(['-Production', '-Port', String(port), '-TimeoutSeconds', '10'])
  assert.equal(unchanged.code, 0, unchanged.output)
  assert.equal(await readFile(path.join(f.root, 'build-count'), 'utf8'), 'x')
  const cached = JSON.parse(await readFile(path.join(f.root, 'launched.json'), 'utf8'))
  await run(['-Command', `Stop-Process -Id ${cached.pid}`], repo)
  await writeFile(path.join(f.root, 'src/page.ts'), 'export const value = 2\n')
  port = await freePort()
  const second = await f.launch(['-Production', '-Port', String(port), '-TimeoutSeconds', '10'])
  assert.equal(second.code, 0, second.output)
  assert.equal(await readFile(path.join(f.root, 'build-count'), 'utf8'), 'xx')
  const stale = JSON.parse(await readFile(path.join(f.root, 'launched.json'), 'utf8'))
  await run(['-Command', `Stop-Process -Id ${stale.pid}`], repo)
  port = await freePort()
  const forced = await f.launch(['-Production', '-Rebuild', '-Port', String(port), '-TimeoutSeconds', '10'])
  assert.equal(forced.code, 0, forced.output)
  assert.equal(await readFile(path.join(f.root, 'build-count'), 'utf8'), 'xxx')
})

test('rebuilds production output when the wasm kernel changes', { timeout }, async t => {
  const f = await fixture(t)
  await mkdir(path.join(f.root, 'src/wasm'))
  const kernel = path.join(f.root, 'src/wasm/brickvision_bg.wasm')
  await writeFile(kernel, Buffer.from([0, 97, 115, 109, 1]))
  const first = await f.launch(['-Production', '-Port', String(await freePort()), '-TimeoutSeconds', '10'])
  assert.equal(first.code, 0, first.output)
  const { pid } = JSON.parse(await readFile(path.join(f.root, 'launched.json'), 'utf8'))
  await run(['-Command', `Stop-Process -Id ${pid}`], repo)
  await writeFile(kernel, Buffer.from([0, 97, 115, 109, 2]))
  const second = await f.launch(['-Production', '-Port', String(await freePort()), '-TimeoutSeconds', '10'])
  assert.equal(second.code, 0, second.output)
  assert.equal(await readFile(path.join(f.root, 'build-count'), 'utf8'), 'xx')
})

test('a failed production build does not start a server', { timeout }, async t => {
  const f = await fixture(t), port = await freePort()
  await writeFile(path.join(f.root, 'build.cjs'), 'process.exit(2)')
  const result = await f.launch(['-Production', '-Port', String(port)])
  assert.notEqual(result.code, 0)
  assert.match(result.output, /Production build failed/)
  await assert.rejects(access(path.join(f.root, 'launched.json')))
})

test('does not stop or replace an unrelated listener', { timeout }, async t => {
  const f = await fixture(t)
  const server = http.createServer((req, res) => res.end('another application'))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const port = server.address().port
  const result = await f.launch(['-Port', String(port), '-TimeoutSeconds', '2'])
  assert.notEqual(result.code, 0)
  assert.equal(await (await fetch(`http://127.0.0.1:${port}`)).text(), 'another application')
  await assert.rejects(access(path.join(f.root, 'launched.json')))
})

test('a timed-out startup cleans up the process it created', { timeout }, async t => {
  const f = await fixture(t), port = await freePort()
  await writeFile(path.join(f.root, 'hang-server'), '')
  const result = await f.launch(['-Port', String(port), '-TimeoutSeconds', '1'])
  assert.notEqual(result.code, 0)
  const { pid } = JSON.parse(await readFile(path.join(f.root, 'launched.json'), 'utf8'))
  const check = await run(['-Command', `if(Get-Process -Id ${pid} -ErrorAction SilentlyContinue){exit 1}`], repo)
  assert.equal(check.code, 0, 'timed-out server must not remain running')
})

test('the batch entry forwards options and preserves the child exit code', { timeout }, async t => {
  const f = await fixture(t)
  await writeFile(path.join(f.root, 'scripts/start-dev.ps1'), `param([switch]$NoBrowser,[switch]$Production,[int]$Port=3000)\n@{NoBrowser=[bool]$NoBrowser;Production=[bool]$Production;Port=$Port}|ConvertTo-Json|Set-Content args.json\nexit 7\n`)
  const escaped = path.join(f.root, 'start.bat').replaceAll("'", "''")
  const result = await run(['-Command', `& '${escaped}' -NoBrowser -Production -Port 32123; exit $LASTEXITCODE`], f.root)
  assert.equal(result.code, 7, result.output)
  const args = JSON.parse((await readFile(path.join(f.root, 'args.json'), 'utf8')).replace(/^\uFEFF/, ''))
  assert.deepEqual(args, { NoBrowser: true, Production: true, Port: 32123 })
})
