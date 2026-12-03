$ErrorActionPreference = 'SilentlyContinue'
$url = 'http://127.0.0.1:3201/api/local-review/session'
for ($attempt = 0; $attempt -lt 90; $attempt++) {
  try {
    $response = Invoke-WebRequest -Uri $url -MaximumRedirection 0 -TimeoutSec 2
    if ($response.StatusCode -in 200, 307) { Start-Process $url; exit 0 }
  } catch {
    $status = $_.Exception.Response.StatusCode.value__
    if ($status -eq 307) { Start-Process $url; exit 0 }
  }
  Start-Sleep -Seconds 1
}
