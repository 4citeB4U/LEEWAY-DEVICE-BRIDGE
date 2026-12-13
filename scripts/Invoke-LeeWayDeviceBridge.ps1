<#
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.OWNER.OAUTH.CLIENT
TAG: LEEWAY.ZITADEL.PKCE.REFRESH_ROTATION.V1
WHAT = Maintain durable owner-authorized Device Bridge access with PKCE, refresh-token rotation, and Windows DPAPI custody.
WHY = Access tokens are intentionally short-lived; durable access requires an encrypted rotating refresh credential, not a permanent bearer token.
WHO = Creator-authorized Windows owner account.
WHERE = scripts/Invoke-LeeWayDeviceBridge.ps1.
WHEN = 2026-11-30.
HOW = Discover the live OAuth contract, reuse or enroll a PKCE refresh grant, rotate it on every renewal, and execute a bounded health probe.
AUTHORITY = Owner OAuth transport only; this does not bypass Zitadel roles, Bridge admission, device policy, Formula, or Veritas.
LICENSE = MIT
#>

[CmdletBinding()]
param(
    [string]$Endpoint = $(
        $value = [Environment]::GetEnvironmentVariable('LEEWAY_MANAGED_MCP_ENDPOINT', 'User')
        if ($value) { $value } else { 'https://site--leeway-device-bridge--x5rlg8jby48d.code.run/mcp' }
    ),
    [string]$Issuer = $(
        $value = [Environment]::GetEnvironmentVariable('LEEWAY_OIDC_ISSUER', 'User')
        if ($value) { $value } else { 'https://leeway-mcp-d3xoxh.us1.zitadel.cloud' }
    ),
    [string]$ClientId = $(
        $value = [Environment]::GetEnvironmentVariable('LEEWAY_VSCODE_OAUTH_CLIENT_ID', 'User')
        if ($value) { $value } else { '397633655821907183' }
    ),
    [string]$ProjectId = $(
        $value = [Environment]::GetEnvironmentVariable('LEEWAY_MCP_PROJECT_ID', 'User')
        if ($value) { $value } else { '397622361785898800' }
    ),
    [string]$RedirectUri = 'http://127.0.0.1:33418/',
    [string]$DeviceId = 'pc-primary',
    [string]$CredentialPath = $(Join-Path $env:LOCALAPPDATA 'LeeWay\DeviceBridge\zitadel-owner-refresh-token.clixml'),
    [switch]$ResetSignIn,
    [switch]$ValidateOnly,
    [switch]$NoBrowser
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Assert-ExactHttpsMcpUri {
    param([Parameter(Mandatory)][string]$Value, [Parameter(Mandatory)][string]$Name)
    try { $uri = [Uri]$Value } catch { throw "${Name}_INVALID" }
    if ($uri.Scheme -ne 'https' -or -not $uri.Host -or $uri.UserInfo -or
        $uri.Query -or $uri.Fragment -or $uri.AbsolutePath -ne '/mcp') {
        throw "${Name}_HTTPS_MCP_REQUIRED"
    }
    return $uri.AbsoluteUri
}

function Assert-ExactHttpsIssuer {
    param([Parameter(Mandatory)][string]$Value)
    try { $uri = [Uri]$Value } catch { throw 'ISSUER_INVALID' }
    if ($uri.Scheme -ne 'https' -or -not $uri.Host -or $uri.UserInfo -or $uri.Query -or $uri.Fragment) {
        throw 'ISSUER_HTTPS_REQUIRED'
    }
    return $uri.AbsoluteUri.TrimEnd('/')
}

function ConvertTo-Base64Url {
    param([Parameter(Mandatory)][byte[]]$Bytes)
    return [Convert]::ToBase64String($Bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

function New-RandomBase64Url {
    param([ValidateRange(16, 128)][int]$ByteCount = 32)
    $bytes = New-Object byte[] $ByteCount
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return ConvertTo-Base64Url $bytes
}

function Get-Sha256Base64Url {
    param([Parameter(Mandatory)][string]$Value)
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        return ConvertTo-Base64Url ($sha.ComputeHash([Text.Encoding]::ASCII.GetBytes($Value)))
    } finally { $sha.Dispose() }
}

function ConvertTo-QueryString {
    param([Parameter(Mandatory)][hashtable]$Values)
    return (($Values.GetEnumerator() | Sort-Object Key | ForEach-Object {
        '{0}={1}' -f [Uri]::EscapeDataString([string]$_.Key), [Uri]::EscapeDataString([string]$_.Value)
    }) -join '&')
}

function Get-OAuthContract {
    param([Parameter(Mandatory)][string]$McpEndpoint, [Parameter(Mandatory)][string]$ExpectedIssuer)
    $endpointUri = [Uri]$McpEndpoint
    $metadataUri = '{0}://{1}/.well-known/oauth-protected-resource/mcp' -f $endpointUri.Scheme, $endpointUri.Authority
    $resourceMetadata = Invoke-RestMethod -Uri $metadataUri -Method Get -TimeoutSec 15
    $resource = Assert-ExactHttpsMcpUri -Value ([string]$resourceMetadata.resource) -Name 'RESOURCE'
    if (@($resourceMetadata.authorization_servers) -notcontains $ExpectedIssuer) {
        throw 'RESOURCE_AUTHORIZATION_SERVER_MISMATCH'
    }
    $discovery = Invoke-RestMethod -Uri ($ExpectedIssuer + '/.well-known/openid-configuration') -Method Get -TimeoutSec 15
    if ([string]$discovery.issuer -ne $ExpectedIssuer) { throw 'OIDC_ISSUER_MISMATCH' }
    foreach ($field in 'authorization_endpoint', 'token_endpoint') {
        $value = [Uri]([string]$discovery.$field)
        if ($value.Scheme -ne 'https' -or $value.Host -ne ([Uri]$ExpectedIssuer).Host) {
            throw ('OIDC_{0}_ORIGIN_MISMATCH' -f $field.ToUpperInvariant())
        }
    }
    if (@($discovery.code_challenge_methods_supported) -notcontains 'S256') {
        throw 'OIDC_PKCE_S256_REQUIRED'
    }
    return [pscustomobject]@{
        Resource = $resource
        AuthorizationEndpoint = [string]$discovery.authorization_endpoint
        TokenEndpoint = [string]$discovery.token_endpoint
        MetadataUri = $metadataUri
    }
}

function Save-RotatingRefreshToken {
    param(
        [Parameter(Mandatory)][string]$Path,
        [Parameter(Mandatory)][string]$RefreshToken,
        [Parameter(Mandatory)][string]$Binding
    )
    $directory = Split-Path -Parent $Path
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
    $secure = ConvertTo-SecureString $RefreshToken -AsPlainText -Force
    $credential = [Management.Automation.PSCredential]::new($Binding, $secure)
    $temporary = $Path + '.new'
    $credential | Export-Clixml -LiteralPath $temporary -Force
    Move-Item -LiteralPath $temporary -Destination $Path -Force
}

function Read-RotatingRefreshToken {
    param([Parameter(Mandatory)][string]$Path, [Parameter(Mandatory)][string]$ExpectedBinding)
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $null }
    try {
        $credential = Import-Clixml -LiteralPath $Path
        if ($credential.UserName -ne $ExpectedBinding) { throw 'TOKEN_BINDING_MISMATCH' }
        return $credential.GetNetworkCredential().Password
    } catch {
        throw 'DPAPI_REFRESH_TOKEN_READ_FAILED'
    }
}

function Invoke-TokenRequest {
    param([Parameter(Mandatory)][string]$TokenEndpoint, [Parameter(Mandatory)][hashtable]$Body)
    try {
        return Invoke-RestMethod -Uri $TokenEndpoint -Method Post -ContentType 'application/x-www-form-urlencoded' -Body $Body -TimeoutSec 30
    } catch {
        $status = $null
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
        throw ('OAUTH_TOKEN_REQUEST_FAILED' + $(if ($status) { "_HTTP_$status" } else { '' }))
    }
}

function Request-InteractivePkceGrant {
    param(
        [Parameter(Mandatory)]$Contract,
        [Parameter(Mandatory)][string]$OAuthClientId,
        [Parameter(Mandatory)][string]$OAuthProjectId,
        [Parameter(Mandatory)][string]$CallbackUri,
        [Parameter(Mandatory)][string]$Scope,
        [switch]$SuppressBrowser
    )
    $redirect = [Uri]$CallbackUri
    if ($redirect.Scheme -ne 'http' -or $redirect.Host -ne '127.0.0.1' -or $redirect.AbsolutePath -ne '/') {
        throw 'LOOPBACK_REDIRECT_URI_REQUIRED'
    }
    $listener = [Net.HttpListener]::new()
    $listener.Prefixes.Add($redirect.AbsoluteUri)
    $state = New-RandomBase64Url 32
    $verifier = New-RandomBase64Url 64
    $challenge = Get-Sha256Base64Url $verifier
    $query = ConvertTo-QueryString @{
        client_id = $OAuthClientId
        redirect_uri = $redirect.AbsoluteUri
        response_type = 'code'
        response_mode = 'query'
        scope = $Scope
        state = $state
        code_challenge = $challenge
        code_challenge_method = 'S256'
        resource = $Contract.Resource
    }
    $authorizationUri = $Contract.AuthorizationEndpoint + '?' + $query
    $listener.Start()
    try {
        Write-Host 'One-time owner enrollment is required. The resulting refresh credential will be DPAPI-encrypted for this Windows account.'
        if ($SuppressBrowser) { Write-Host $authorizationUri } else { Start-Process $authorizationUri }
        $pending = $listener.BeginGetContext($null, $null)
        if (-not $pending.AsyncWaitHandle.WaitOne([TimeSpan]::FromMinutes(5))) {
            throw 'OAUTH_CALLBACK_TIMEOUT'
        }
        $context = $listener.EndGetContext($pending)
        $request = $context.Request
        $response = $context.Response
        $response.StatusCode = 200
        $response.ContentType = 'text/html; charset=utf-8'
        $html = '<!doctype html><meta charset="utf-8"><title>LeeWay Device Bridge</title><h1>LeeWay Device Bridge connected</h1><p>You may close this window.</p>'
        $bytes = [Text.Encoding]::UTF8.GetBytes($html)
        $response.ContentLength64 = $bytes.Length
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
        $response.OutputStream.Close()
        if ($request.QueryString['error']) { throw ('OAUTH_AUTHORIZATION_DENIED_' + $request.QueryString['error']) }
        if ($request.QueryString['state'] -ne $state) { throw 'OAUTH_STATE_MISMATCH' }
        $code = [string]$request.QueryString['code']
        if (-not $code) { throw 'OAUTH_AUTHORIZATION_CODE_MISSING' }
        return Invoke-TokenRequest -TokenEndpoint $Contract.TokenEndpoint -Body @{
            grant_type = 'authorization_code'
            client_id = $OAuthClientId
            code = $code
            redirect_uri = $redirect.AbsoluteUri
            code_verifier = $verifier
        }
    } finally {
        if ($listener.IsListening) { $listener.Stop() }
        $listener.Close()
    }
}

function Request-RefreshGrant {
    param(
        [Parameter(Mandatory)]$Contract,
        [Parameter(Mandatory)][string]$OAuthClientId,
        [Parameter(Mandatory)][string]$RefreshToken,
        [Parameter(Mandatory)][string]$Scope
    )
    return Invoke-TokenRequest -TokenEndpoint $Contract.TokenEndpoint -Body @{
        grant_type = 'refresh_token'
        client_id = $OAuthClientId
        refresh_token = $RefreshToken
        scope = $Scope
    }
}

function Invoke-McpJsonRpc {
    param(
        [Parameter(Mandatory)][string]$McpEndpoint,
        [Parameter(Mandatory)][string]$AccessToken,
        [Parameter(Mandatory)][int]$Id,
        [Parameter(Mandatory)][string]$Method,
        [hashtable]$Params = @{}
    )
    $headers = @{
        Authorization = 'Bearer ' + $AccessToken
        Accept = 'application/json, text/event-stream'
        'MCP-Protocol-Version' = '2025-03-26'
    }
    $body = @{ jsonrpc = '2.0'; id = $Id; method = $Method; params = $Params } | ConvertTo-Json -Depth 12 -Compress
    $result = Invoke-RestMethod -Uri $McpEndpoint -Method Post -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 90
    if ($result.error) { throw ('MCP_JSONRPC_ERROR_' + [string]$result.error.code) }
    return $result.result
}

$Endpoint = Assert-ExactHttpsMcpUri -Value $Endpoint -Name 'ENDPOINT'
$Issuer = Assert-ExactHttpsIssuer -Value $Issuer
if ($ClientId -notmatch '^\d{18,32}$') { throw 'CLIENT_ID_INVALID' }
if ($ProjectId -notmatch '^\d{18,32}$') { throw 'PROJECT_ID_INVALID' }
if ($DeviceId -notmatch '^[A-Za-z0-9_.:@-]{1,128}$') { throw 'DEVICE_ID_INVALID' }

$contract = Get-OAuthContract -McpEndpoint $Endpoint -ExpectedIssuer $Issuer
$scope = 'openid profile offline_access urn:zitadel:iam:org:project:id:{0}:aud urn:zitadel:iam:org:project:roles' -f $ProjectId
$binding = '{0}|{1}|{2}' -f $Issuer, $ClientId, $contract.Resource

if ($ValidateOnly) {
    [pscustomobject]@{
        Status = 'CONFIGURATION_VALID'
        Endpoint = $Endpoint
        Resource = $contract.Resource
        Issuer = $Issuer
        ClientId = $ClientId
        RedirectUri = $RedirectUri
        RefreshRotation = 'REQUIRED'
        CredentialCustody = 'WINDOWS_DPAPI_CURRENT_USER'
    }
    return
}

if ($ResetSignIn -and (Test-Path -LiteralPath $CredentialPath)) {
    Remove-Item -LiteralPath $CredentialPath -Force
}

$tokens = $null
$storedRefreshToken = Read-RotatingRefreshToken -Path $CredentialPath -ExpectedBinding $binding
if ($storedRefreshToken) {
    try {
        $tokens = Request-RefreshGrant -Contract $contract -OAuthClientId $ClientId -RefreshToken $storedRefreshToken -Scope $scope
    } catch {
        Write-Warning 'The stored refresh grant was rejected. A new owner enrollment will be requested.'
    }
}
if (-not $tokens) {
    $tokens = Request-InteractivePkceGrant -Contract $contract -OAuthClientId $ClientId -OAuthProjectId $ProjectId -CallbackUri $RedirectUri -Scope $scope -SuppressBrowser:$NoBrowser
}
if (-not $tokens.access_token) { throw 'OAUTH_ACCESS_TOKEN_MISSING' }
if (-not $tokens.refresh_token) {
    throw 'OAUTH_REFRESH_TOKEN_NOT_ISSUED_ENABLE_REFRESH_TOKEN_IN_ZITADEL_AND_RECONNECT'
}
Save-RotatingRefreshToken -Path $CredentialPath -RefreshToken ([string]$tokens.refresh_token) -Binding $binding

$null = Invoke-McpJsonRpc -McpEndpoint $Endpoint -AccessToken ([string]$tokens.access_token) -Id 1 -Method 'initialize' -Params @{
    protocolVersion = '2025-03-26'
    capabilities = @{}
    clientInfo = @{ name = 'leeway-powershell-owner-client'; version = '1.0.0' }
}
$tools = Invoke-McpJsonRpc -McpEndpoint $Endpoint -AccessToken ([string]$tokens.access_token) -Id 2 -Method 'tools/list'
if (@($tools.tools.name) -notcontains 'device_health') { throw 'MCP_DEVICE_HEALTH_TOOL_MISSING' }
$health = Invoke-McpJsonRpc -McpEndpoint $Endpoint -AccessToken ([string]$tokens.access_token) -Id 3 -Method 'tools/call' -Params @{
    name = 'device_health'
    arguments = @{ deviceId = $DeviceId; arguments = @{} }
}
if ($health.isError -or -not $health.content -or -not $health.content[0].text) { throw 'MCP_DEVICE_HEALTH_FAILED' }
$evidence = $health.content[0].text | ConvertFrom-Json
if (-not $evidence.ok -or $evidence.result.deviceId -ne $DeviceId -or $evidence.receipt.outcome -ne 'PASS') {
    throw 'MCP_DEVICE_HEALTH_EVIDENCE_INVALID'
}

[pscustomobject]@{
    Status = 'DURABLE_OWNER_CONNECTION_PASS'
    Endpoint = $Endpoint
    Resource = $contract.Resource
    DeviceId = $DeviceId
    DeviceStatus = $evidence.result.status
    RelayConnection = $evidence.result.relayConnection
    ReceiptId = $evidence.receipt.id
    RefreshRotation = 'ENABLED'
    CredentialCustody = 'WINDOWS_DPAPI_CURRENT_USER'
    CredentialPath = $CredentialPath
    Formula = 'NOT_EXECUTED'
    IndependentVeritas = 'NOT_EXECUTED'
}
