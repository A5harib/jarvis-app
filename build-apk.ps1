# Builds a release APK locally, no EAS queue.
# Requires JDK 17 and the Android SDK (platform 35 + build-tools).
# Usage: powershell -ExecutionPolicy Bypass -File .\build-apk.ps1

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

# The Android SDK location is not discoverable from the JDK, so check it up front
# rather than letting Gradle fail several minutes into the build.
if (-not $env:ANDROID_HOME) {
    $guess = "$env:LOCALAPPDATA\Android\Sdk"
    if (Test-Path $guess) {
        $env:ANDROID_HOME = $guess
        Write-Host "ANDROID_HOME not set; using $guess"
    } else {
        throw "ANDROID_HOME is not set and no SDK found at $guess"
    }
}

if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    throw "java not found on PATH. Install JDK 17 and reopen the terminal."
}

Write-Host "`n=== Generating native project ===" -ForegroundColor Cyan
npx expo prebuild -p android --clean
if ($LASTEXITCODE -ne 0) { throw "prebuild failed" }

Write-Host "`n=== Building release APK ===" -ForegroundColor Cyan
Set-Location android
.\gradlew.bat assembleRelease
if ($LASTEXITCODE -ne 0) { throw "gradle build failed" }
Set-Location $PSScriptRoot

$apk = "android\app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $apk)) { throw "build reported success but $apk is missing" }

$size = [math]::Round((Get-Item $apk).Length / 1MB, 1)
Write-Host "`nAPK ready: $apk ($size MB)" -ForegroundColor Green
Write-Host "Install with: adb install -r $apk"
