# LEEWAY HEADER — DO NOT REMOVE
# Restores the authenticated MCP listener and the two existing Tailscale Funnel paths.
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$entrypoint = Join-Path $PSScriptRoot 'start-local-zitadel-relay-ingress.mjs'
$relayStartup = 'C:\Users\Leona\.codex\leeway\device-bridge-controller-zitadel-ingress\operator\Start-LeeWayWorkstationRelay.ps1'
$tailscale = 'C:\Program Files\Tailscale\tailscale.exe'
$node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$logRoot = Join-Path $PSScriptRoot 'logs'
$stdout = Join-Path $logRoot 'local-zitadel-relay-ingress.stdout.log'
$stderr = Join-Path $logRoot 'local-zitadel-relay-ingress.stderr.log'

foreach ($required in @($entrypoint, $relayStartup, $tailscale)) {
  if (-not (Test-Path -LiteralPath $required -PathType Leaf)) {
    throw "LEEWAY_LOCAL_INGRESS_DEPENDENCY_MISSING:$required"
  }
}

foreach ($name in @('LEEWAY_OIDC_ISSUER','LEEWAY_OIDC_OWNER_SUB','LEEWAY_MCP_PROJECT_ID','LEEWAY_DEVICE_BRIDGE_OWNER_TOKEN')) {
  if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name, 'User'))) {
    throw "LEEWAY_LOCAL_INGRESS_USER_BINDING_MISSING:$name"
  }
}

New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
& $relayStartup
if (-not (Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 8008 -State Listen -ErrorAction SilentlyContinue)) {
  throw 'LEEWAY_SOVEREIGN_RELAY_8008_NOT_READY'
}

$env:LEEWAY_MCP_RESOURCE = 'https://agent-lee.tailb186e7.ts.net/mcp'
$env:LEEWAY_MCP_AUDIENCE = $env:LEEWAY_MCP_RESOURCE
$env:LEEWAY_DEVICE_BRIDGE_HTTP_PORT = '4271'
$env:LEEWAY_LOCAL_RELAY_MCP_URL = 'http://127.0.0.1:8008/mcp'

if (Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 4271 -State Listen -ErrorAction SilentlyContinue) {
  throw 'LEEWAY_LOCAL_INGRESS_4271_ALREADY_BOUND'
}

$child = Start-Process -FilePath $node -ArgumentList ('"{0}"' -f $entrypoint) `
  -WorkingDirectory (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) `
  -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr

try {
  $deadline = (Get-Date).AddSeconds(15)
  do {
    if ($child.HasExited) { throw "LEEWAY_LOCAL_INGRESS_CHILD_EXIT:$($child.ExitCode)" }
    Start-Sleep -Milliseconds 250
    $listener = Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 4271 -State Listen -ErrorAction SilentlyContinue
  } until ($listener -or (Get-Date) -ge $deadline)
  if (-not $listener) { throw 'LEEWAY_LOCAL_INGRESS_4271_NOT_READY' }

  $ready = Invoke-WebRequest -Uri 'http://127.0.0.1:4271/readyz' -SkipHttpErrorCheck -TimeoutSec 5
  if ($ready.StatusCode -ne 200) { throw "LEEWAY_LOCAL_INGRESS_READY_FAILED:$($ready.StatusCode)" }

  & $tailscale funnel --bg 4271 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "LEEWAY_FUNNEL_ROOT_BIND_FAILED:$LASTEXITCODE" }
  & $tailscale funnel --bg --set-path /api/device-relay 8008 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "LEEWAY_FUNNEL_RELAY_BIND_FAILED:$LASTEXITCODE" }

  $child.WaitForExit()
  throw "LEEWAY_LOCAL_INGRESS_CHILD_EXIT:$($child.ExitCode)"
} finally {
  if ($null -ne $child -and -not $child.HasExited) {
    $child.Kill()
    [void]$child.WaitForExit(5000)
  }
}
