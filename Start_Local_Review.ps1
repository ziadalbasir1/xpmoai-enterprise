$ErrorActionPreference = 'Stop'
$appRoot = Join-Path $PSScriptRoot 'app'
$port = 3201
if (-not (Test-Path -LiteralPath (Join-Path $appRoot 'package.json'))) { throw "Enterprise app folder not found: $appRoot" }
if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) {
  $existingReview = $false
  try { $response = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/local-review/session" -MaximumRedirection 0 -TimeoutSec 3; $existingReview = $response.StatusCode -eq 307 }
  catch { $existingReview = $_.Exception.Response.StatusCode.value__ -eq 307 }
  if (-not $existingReview) { throw "Port $port is in use by another service. No process was stopped or changed." }
  Start-Process "http://127.0.0.1:$port/api/local-review/session"
  Write-Output 'Opened the existing isolated XPMOAI local review session.'
  exit 0
}

# Keep this review instance separate from any inherited P6, ERP, Bridge, or database configuration.
Get-ChildItem Env: | Where-Object { $_.Name -match '^(DB_|DATABASE_URL|MYSQL|P6_|BRIDGE_|ERP_|SQLSERVER_|LIVE_P6|PRISMA)' } | ForEach-Object { Remove-Item -LiteralPath "Env:$($_.Name)" }
$bytes = [byte[]]::new(48)
$generator = [Security.Cryptography.RandomNumberGenerator]::Create()
$generator.GetBytes($bytes)
$generator.Dispose()
$env:APP_ENV = 'development'
$env:XPMOAI_LOCAL_REVIEW = '1'
$env:NEXTAUTH_URL = "http://127.0.0.1:$port"
$env:NEXTAUTH_SECRET = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')

Write-Output "Starting the isolated local review app at http://127.0.0.1:$port"
Write-Output 'It uses a temporary reviewer session and synthetic local records. It does not connect to P6, ERP, Bridge, or a database.'
Write-Output 'Keep this window open while reviewing. Press Ctrl+C here to stop the review server.'
$waitScript = Join-Path $PSScriptRoot 'Wait_Open_Local_Review.ps1'
Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $waitScript) -WindowStyle Hidden | Out-Null
Push-Location $appRoot
try { npm run dev -- --hostname 127.0.0.1 --port $port }
finally { Pop-Location }
