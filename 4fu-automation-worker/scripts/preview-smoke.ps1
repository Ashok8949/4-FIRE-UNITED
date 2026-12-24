param(
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$BaseUrl
)

$ErrorActionPreference = "Stop"
$BaseUrl = $BaseUrl.TrimEnd("/")

# Read the token from the caller's PowerShell session without printing it or
# putting it in command history. Do not pass secrets as script arguments.
$tokenVariable = Get-Variable -Name "previewAdminToken" -Scope 1 -ErrorAction SilentlyContinue
if (-not $tokenVariable -or [string]::IsNullOrWhiteSpace([string]$tokenVariable.Value)) {
    throw "previewAdminToken is not set in the calling PowerShell session. Set it locally using your existing secure process; do not paste it into chat."
}
$token = [string]$tokenVariable.Value

function Invoke-PreviewCheck {
    param(
        [string]$Name,
        [string]$Path,
        [hashtable]$Headers,
        [int[]]$ExpectedStatus
    )

    $uri = $BaseUrl + $Path
    try {
        $response = Invoke-WebRequest -Uri $uri -Method Get -Headers $Headers -UseBasicParsing -TimeoutSec 20
        $status = [int]$response.StatusCode
        $body = [string]$response.Content
    }
    catch {
        $webResponse = $_.Exception.Response
        if (-not $webResponse) {
            Write-Host ("FAIL {0}: request error ({1})" -f $Name, $_.Exception.Message) -ForegroundColor Red
            return $false
        }
        $status = [int]$webResponse.StatusCode
        $reader = New-Object System.IO.StreamReader($webResponse.GetResponseStream())
        try { $body = $reader.ReadToEnd() } finally { $reader.Dispose() }
    }

    if ($ExpectedStatus -notcontains $status) {
        Write-Host ("FAIL {0}: HTTP {1}; expected {2}" -f $Name, $status, ($ExpectedStatus -join "/")) -ForegroundColor Red
        return $false
    }

    if ($status -ge 200 -and $status -lt 300) {
        try {
            $null = $body | ConvertFrom-Json -ErrorAction Stop
        }
        catch {
            Write-Host ("FAIL {0}: HTTP {1}, but response was not valid JSON" -f $Name, $status) -ForegroundColor Red
            return $false
        }
    }

    Write-Host ("PASS {0}: HTTP {1}" -f $Name, $status) -ForegroundColor Green
    return $true
}

$checks = @(
    @{ Name = "Public health"; Path = "/health" },
    @{ Name = "Unauthenticated Telegram status is blocked"; Path = "/api/telegram/status" },
    @{ Name = "Unauthenticated Telegram deliveries are blocked"; Path = "/api/telegram/deliveries?status=all&limit=20" },
    @{ Name = "Unauthenticated tournaments are blocked"; Path = "/api/tournaments?limit=20" },
    @{ Name = "Unauthenticated tournament alerts are blocked"; Path = "/api/tournament-alerts?limit=20" }
)

$passed = 0
$failed = 0
foreach ($check in $checks) {
    $expected = if ($check.Path -eq "/health") { @(200) } else { @(401, 403) }
    if (Invoke-PreviewCheck -Name $check.Name -Path $check.Path -Headers @{} -ExpectedStatus $expected) { $passed++ } else { $failed++ }
}

$authHeaders = @{ Authorization = "Bearer $token" }
$protectedPaths = @(
    @{ Name = "Authenticated Telegram status"; Path = "/api/telegram/status" },
    @{ Name = "Authenticated Telegram delivery history"; Path = "/api/telegram/deliveries?status=all&limit=20" },
    @{ Name = "Authenticated tournament list"; Path = "/api/tournaments?limit=20" },
    @{ Name = "Authenticated tournament alerts"; Path = "/api/tournament-alerts?limit=20" }
)
foreach ($check in $protectedPaths) {
    if (Invoke-PreviewCheck -Name $check.Name -Path $check.Path -Headers $authHeaders -ExpectedStatus @(200)) { $passed++ } else { $failed++ }
}

$token = $null
$authHeaders = $null
Write-Host ""
Write-Host ("Preview smoke test: {0} passed, {1} failed" -f $passed, $failed)
if ($failed -gt 0) { exit 1 }
Write-Host "Read-only checks only. No dispatch, retry, writes, migrations, or live notifications were triggered."
