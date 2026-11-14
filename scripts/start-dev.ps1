param([switch]$NoBrowser, [int]$Port = 3000, [int]$TimeoutSeconds = 90, [switch]$Production)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$devOutput = Join-Path $projectRoot 'output'
New-Item -ItemType Directory -Path $devOutput -Force | Out-Null
$url = "http://127.0.0.1:$Port"
$listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($listener) { throw "Port $Port is already in use. Choose another port with -Port." }
$nodeExecutable = (Get-Command node -ErrorAction Stop).Source
$nextEntry = Join-Path $projectRoot 'node_modules/next/dist/bin/next'
if (-not (Test-Path -LiteralPath $nextEntry -PathType Leaf)) { throw 'Run npm ci before starting the app.' }
$quotedNextEntry = '"' + $nextEntry + '"'
$serverArgs = if ($Production) { @($quotedNextEntry, 'start', '-p', $Port) } else { @($quotedNextEntry, 'dev', '--webpack', '-p', $Port) }
$process = Start-Process -FilePath $nodeExecutable -ArgumentList $serverArgs -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $devOutput "server-$Port.stdout.log") -RedirectStandardError (Join-Path $devOutput "server-$Port.stderr.log") -PassThru
$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
while ((Get-Date) -lt $deadline) {
  $process.Refresh()
  if ($process.HasExited) { throw "Server exited with code $($process.ExitCode). Check output/server-$Port.stderr.log." }
  try {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
    if ($response.StatusCode -eq 200 -and $response.Content -match 'BrickVision') {
      Write-Output "BrickVision ready: $url (PID $($process.Id))"
      if (-not $NoBrowser) { Start-Process $url }
      return
    }
  } catch { Write-Verbose $_ }
  Start-Sleep -Milliseconds 500
}
throw "Server did not become ready in $TimeoutSeconds seconds. Check output/server-$Port.*.log; PID $($process.Id)."
