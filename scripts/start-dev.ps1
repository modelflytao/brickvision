param(
  [switch]$NoBrowser,
  [ValidateRange(1, 65535)][int]$Port = 3000,
  [ValidateRange(1, 600)][int]$TimeoutSeconds = 90,
  [switch]$Production,
  [switch]$Rebuild
)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$devOutput = Join-Path $projectRoot 'output'
$url = "http://127.0.0.1:$Port"

function Test-AppReady {
  try {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
    $content = $response.Content
    if ($content -is [byte[]]) { $content = [Text.Encoding]::UTF8.GetString($content) }
    return $response.StatusCode -eq 200 -and $content -match '<title[^>]*>BrickVision'
  } catch { return $false }
}

function Wait-AppReady([int]$OwnerId) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (-not (Get-Process -Id $OwnerId -ErrorAction SilentlyContinue)) { return $false }
    if (Test-AppReady) { return $true }
    Start-Sleep -Milliseconds 250
  }
  return $false
}

function Get-BuildFingerprint {
  $buildFiles = @()
  foreach ($directory in @('src', 'public')) {
    $directoryPath = Join-Path $projectRoot $directory
    if (Test-Path -LiteralPath $directoryPath) {
      $buildFiles += Get-ChildItem -LiteralPath $directoryPath -File -Recurse | Where-Object { $directory -eq 'public' -or $_.Extension -in @('.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '.css', '.json', '.wasm') }
    }
  }
  foreach ($filename in @('package.json', 'package-lock.json', 'next.config.ts', 'next.config.js', 'next.config.mjs', 'postcss.config.mjs', 'tsconfig.json')) {
    $candidate = Join-Path $projectRoot $filename
    if (Test-Path -LiteralPath $candidate -PathType Leaf) { $buildFiles += Get-Item -LiteralPath $candidate }
  }
  $buildFiles += Get-ChildItem -LiteralPath $projectRoot -File -Filter '.env*'
  $rows = @($buildFiles | Sort-Object FullName -Unique | ForEach-Object { $_.FullName.Substring($projectRoot.Length) + ':' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash })
  $hasher = [Security.Cryptography.SHA256]::Create()
  try { return [BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($rows -join "`n"))).Replace('-', '') }
  finally { $hasher.Dispose() }
}

if ($Rebuild -and -not $Production) { throw 'Use -Rebuild together with -Production.' }
$owners = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
if ($owners.Count) {
  $owned = $false
  if ($owners.Count -eq 1) {
    $existing = Get-CimInstance Win32_Process -Filter "ProcessId = $($owners[0])"
    if ($existing.CommandLine) {
      $owned = $existing.CommandLine.Replace('/', '\').IndexOf($projectRoot.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) -ge 0
    }
  }
  if (-not $owned) { throw "Port $Port is used by another application. Choose -Port; no process was stopped." }
  if ($Rebuild) { throw 'Stop the existing BrickVision service before rebuilding.' }
  $modeCommand = $existing.CommandLine
  if ($modeCommand -match '[\\/]start-server\.js"?\s*$') {
    $parentProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $($existing.ParentProcessId)"
    $modeCommand = $parentProcess.CommandLine
  }
  $expectedMode = if ($Production) { 'start' } else { 'dev' }
  if ($modeCommand -notmatch 'node_modules[\\/]next[\\/]dist[\\/]bin[\\/]next"?\s+(dev|start)(?:\s|$)' -or $Matches[1] -ne $expectedMode) {
    throw 'Existing service mode differs or cannot be verified. Choose -Port or stop the existing service first.'
  }
  if (-not (Wait-AppReady $owners[0])) { throw "Existing BrickVision service is not ready: $url" }
  Write-Output "BrickVision already running: $url (PID $($owners[0])); reusing the service."
  if (-not $NoBrowser) { Start-Process $url }
  return
}

$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCommand) { throw 'Node.js is missing. Install Node.js 22.12 or later.' }
$nodeExecutable = $nodeCommand.Source
$package = Get-Content -LiteralPath (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json
$minimum = [version]'22.12.0'
if ($package.engines.node -match '>=(\d+\.\d+\.\d+)') { $minimum = [version]$Matches[1] }
$nodeVersion = & $nodeExecutable --version
if ($nodeVersion -notmatch '^v(\d+\.\d+\.\d+)' -or [version]$Matches[1] -lt $minimum) { throw "Node.js $minimum or later is required; found $nodeVersion." }
$nextEntry = Join-Path $projectRoot 'node_modules/next/dist/bin/next'
if (-not (Test-Path -LiteralPath $nextEntry -PathType Leaf)) { throw "Dependencies are missing. Run npm ci in $projectRoot first." }
New-Item -ItemType Directory -Path $devOutput -Force | Out-Null

if ($Production) {
  $fingerprint = Get-BuildFingerprint
  $buildIdPath = Join-Path $projectRoot '.next/BUILD_ID'
  $stampPath = Join-Path $devOutput 'launcher-build.json'
  $stamp = $null
  try { $stamp = Get-Content -LiteralPath $stampPath -Raw -ErrorAction Stop | ConvertFrom-Json } catch { Write-Verbose 'No valid build stamp.' }
  $buildId = if (Test-Path -LiteralPath $buildIdPath) { (Get-Content -LiteralPath $buildIdPath -Raw).Trim() } else { '' }
  if ($Rebuild -or -not $buildId -or $stamp.fingerprint -ne $fingerprint -or $stamp.buildId -ne $buildId) {
    $npmCommand = Get-Command npm.cmd -ErrorAction Stop
    Write-Output 'Building the current BrickVision source...'
    Push-Location $projectRoot
    try {
      & $npmCommand.Source run build
      if ($LASTEXITCODE -ne 0) { throw "Production build failed (exit $LASTEXITCODE); server was not started." }
    } finally { Pop-Location }
    if (-not (Test-Path -LiteralPath $buildIdPath)) { throw 'Build completed without a BUILD_ID; server was not started.' }
    $stamp = @{ fingerprint = $fingerprint; buildId = (Get-Content -LiteralPath $buildIdPath -Raw).Trim() }
    [IO.File]::WriteAllText($stampPath, ($stamp | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
  }
}

$quotedNextEntry = '"' + $nextEntry + '"'
$serverArgs = if ($Production) { @($quotedNextEntry, 'start', '-p', $Port) } else { @($quotedNextEntry, 'dev', '--webpack', '-p', $Port) }
$logPrefix = Join-Path $devOutput ("server-$Port-" + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$serverProcess = $null
try {
  $serverProcess = Start-Process -FilePath $nodeExecutable -ArgumentList $serverArgs -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput "$logPrefix.stdout.log" -RedirectStandardError "$logPrefix.stderr.log" -PassThru
  if (-not (Wait-AppReady $serverProcess.Id)) { throw "Server failed to become ready in $TimeoutSeconds seconds. Logs: $logPrefix.*.log" }
  Write-Output "BrickVision ready: $url (PID $($serverProcess.Id))"
  if (-not $NoBrowser) { Start-Process $url }
} catch {
  $failure = $_
  if ($serverProcess) {
    $serverProcess.Refresh()
    if (-not $serverProcess.HasExited) {
      try { & taskkill.exe /PID $serverProcess.Id /T /F 2>$null | Out-Null } catch { Write-Verbose $_ }
    }
  }
  throw $failure
}
