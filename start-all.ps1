# CYBER SHIELD AI - One-Click Local Startup Script (OWASP ZAP Daemon + Node.js Server)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$jreExe = "$env:LOCALAPPDATA\Programs\jre17\bin\java.exe"
$zapDir = "$env:LOCALAPPDATA\Programs\zap"
$zapJar = "$zapDir\zap-2.17.1.jar"
$nodeExe = "$env:LOCALAPPDATA\Programs\nodejs\node.exe"
$envFile = "$root\backend\.env"

if (Test-Path $envFile) {
  Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([^#=]+?)\s*=\s*(.+?)\s*$') {
      [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process')
    }
  }
}

$zapKey = $env:ZAP_API_KEY
if ((Test-Path $jreExe) -and (Test-Path $zapJar)) {
  Write-Host "Starting OWASP ZAP 2.17.1 daemon on 127.0.0.1:8080..."
  Start-Process -FilePath $jreExe -WorkingDirectory $zapDir -WindowStyle Hidden -ArgumentList @(
    '-Xmx512m',
    '-jar', $zapJar,
    '-daemon',
    '-host', '127.0.0.1',
    '-port', '8080',
    '-config', "api.key=$zapKey",
    '-config', 'api.addrs.addr.name=127\.0\.0\.1',
    '-config', 'api.addrs.addr.regex=true'
  )
} else {
  Write-Warning "Portable JRE 17 or OWASP ZAP JAR not found; starting server without ZAP."
}

Write-Host "Starting CYBER SHIELD AI backend on http://localhost:5000..."
Set-Location "$root\backend"
& $nodeExe src/server.js
