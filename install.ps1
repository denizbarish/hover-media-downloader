# Hover Media Downloader installer. No admin rights needed. Run again to update.
# To uninstall: install.ps1 -Uninstall
param(
  [string]$Target = (Join-Path $env:USERPROFILE 'HoverMediaDownloader'),
  [switch]$Uninstall
)
$ErrorActionPreference = 'Stop'
$Tr = (Get-UICulture).TwoLetterISOLanguageName -eq 'tr'
function Get-Text($En, $TrText) { if ($Tr) { $TrText } else { $En } }
$Ad = 'com.hover_media_downloader.helper'
$Kayitlar = @(
  "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$Ad",
  "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$Ad",
  "HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\$Ad",
  "HKCU:\Software\Chromium\NativeMessagingHosts\$Ad"
)

if ($Uninstall) {
  foreach ($k in $Kayitlar) { if (Test-Path $k) { Remove-Item $k -Recurse } }
  Write-Host (Get-Text "Uninstalled. Remove the extension on chrome://extensions, then you can delete this folder: $Target" "Kayıtlar silindi. Eklentiyi chrome://extensions sayfasından kaldırın, sonra şu klasörü silebilirsiniz: $Target")
  return
}

$Node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $Node) { throw (Get-Text 'Node.js was not found. Install Node.js 22 or later first: https://nodejs.org' 'Node.js bulunamadı. Önce Node.js 22 ya da üstünü kurun: https://nodejs.org') }
if ([int]((& $Node --version) -replace '^v(\d+).*', '$1') -lt 22) { throw (Get-Text 'Node.js 22 or later is required.' 'Node.js 22 ya da üstü gerekiyor.') }

New-Item -ItemType Directory -Force $Target | Out-Null
foreach ($klasor in 'extension', 'helper') {
  robocopy (Join-Path $PSScriptRoot $klasor) (Join-Path $Target $klasor) /E /XD (Join-Path $PSScriptRoot 'helper\bin') /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw (Get-Text "Could not copy $klasor. Close Chrome and try again." "$klasor kopyalanamadı. Chrome'u kapatıp yeniden deneyin.") }
}

# yt-dlp ve ffmpeg depoda yoktur; eksikse resmi sürümlerinden indirilir, SHA-256 özetleri denetlenir.
$Yardimci = Join-Path $Target 'helper'
Write-Host (Get-Text 'Checking yt-dlp and ffmpeg (about 235 MB is downloaded the first time)...' 'yt-dlp ve ffmpeg denetleniyor (ilk kurulumda yaklaşık 235 MB indirilir)...')
& $Node (Join-Path $Yardimci 'tools.mjs')
if ($LASTEXITCODE -ne 0) { throw (Get-Text 'Could not install yt-dlp or ffmpeg. Check your internet connection and try again.' 'yt-dlp ya da ffmpeg kurulamadı. İnternet bağlantınızı denetleyip yeniden deneyin.') }

$Utf8 = New-Object System.Text.UTF8Encoding $false
$Indirilenler = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path
[IO.File]::WriteAllText((Join-Path $Yardimci 'config.json'), (@{ folder = $Indirilenler } | ConvertTo-Json), $Utf8)

# chcp, cmd'nin Türkçe karakterli kullanıcı yollarını doğru okuması için.
$Bat = Join-Path $Yardimci 'bridge.bat'
[IO.File]::WriteAllText($Bat, "@echo off`r`nchcp 65001 >nul`r`n`"$Node`" `"%~dp0bridge.mjs`"`r`n", $Utf8)

# Eklenti kimliği, manifest'teki açık anahtarın SHA-256 özetinden türetilir.
$Manifest = [IO.File]::ReadAllText((Join-Path $Target 'extension\manifest.json')) | ConvertFrom-Json
$Ozet = [Security.Cryptography.SHA256]::Create().ComputeHash([Convert]::FromBase64String($Manifest.key))
$Kimlik = -join ($Ozet[0..15] | ForEach-Object { [char](97 + ($_ -shr 4)); [char](97 + ($_ -band 15)) })

$Tanim = Join-Path $Yardimci "$Ad.json"
[IO.File]::WriteAllText($Tanim, (@{
  name = $Ad; description = 'Hover Media Downloader helper'; path = $Bat; type = 'stdio'
  allowed_origins = @("chrome-extension://$Kimlik/")
} | ConvertTo-Json), $Utf8)
foreach ($k in $Kayitlar) { New-Item $k -Force -Value $Tanim | Out-Null }

$Eklenti = Join-Path $Target 'extension'
Write-Host (Get-Text "Installed: $Target" "Kuruldu: $Target")
Write-Host (Get-Text "Open chrome://extensions, turn on Developer mode, click Load unpacked and select: $Eklenti" "chrome://extensions sayfasında Geliştirici modu'nu açın, Paketlenmemiş öğe yükle ile şu klasörü seçin: $Eklenti")
