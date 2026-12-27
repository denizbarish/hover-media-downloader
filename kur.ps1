# Medya İndirici kurulumu. Yönetici izni gerekmez. Güncelleme için yeniden çalıştırın.
# Kaldırmak için: kur.ps1 -Kaldir
param(
  [string]$Hedef = (Join-Path $env:USERPROFILE 'MedyaIndirici'),
  [switch]$Kaldir
)
$ErrorActionPreference = 'Stop'
$Ad = 'com.medya_indirici.yardimci'
$Kayitlar = @(
  "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$Ad",
  "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$Ad",
  "HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\$Ad",
  "HKCU:\Software\Chromium\NativeMessagingHosts\$Ad"
)

if ($Kaldir) {
  foreach ($k in $Kayitlar) { if (Test-Path $k) { Remove-Item $k -Recurse } }
  Write-Host "Kayıtlar silindi. Eklentiyi chrome://extensions sayfasından kaldırın, sonra şu klasörü silebilirsiniz: $Hedef"
  return
}

$Node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $Node) { throw 'Node.js bulunamadı. Önce Node.js 22 ya da üstünü kurun.' }
if ([int]((& $Node --version) -replace '^v(\d+).*', '$1') -lt 22) { throw 'Node.js 22 ya da üstü gerekiyor.' }

New-Item -ItemType Directory -Force $Hedef | Out-Null
foreach ($klasor in 'eklenti', 'yardimci') {
  robocopy (Join-Path $PSScriptRoot $klasor) (Join-Path $Hedef $klasor) /E /XD (Join-Path $PSScriptRoot 'yardimci\bin') /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "$klasor kopyalanamadı. Chrome'u kapatıp yeniden deneyin." }
}

# yt-dlp ve ffmpeg depoda yoktur; eksikse resmi sürümlerinden indirilir, SHA-256 özetleri denetlenir.
$Yardimci = Join-Path $Hedef 'yardimci'
& $Node (Join-Path $Yardimci 'araclar.mjs')
if ($LASTEXITCODE -ne 0) { throw 'yt-dlp ya da ffmpeg kurulamadı. İnternet bağlantınızı denetleyip yeniden deneyin.' }

$Utf8 = New-Object System.Text.UTF8Encoding $false
$Indirilenler = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path
[IO.File]::WriteAllText((Join-Path $Yardimci 'ayar.json'), (@{ klasor = $Indirilenler } | ConvertTo-Json), $Utf8)

# chcp, cmd'nin Türkçe karakterli kullanıcı yollarını doğru okuması için.
$Bat = Join-Path $Yardimci 'kopru.bat'
[IO.File]::WriteAllText($Bat, "@echo off`r`nchcp 65001 >nul`r`n`"$Node`" `"%~dp0kopru.mjs`"`r`n", $Utf8)

# Eklenti kimliği, manifest'teki açık anahtarın SHA-256 özetinden türetilir.
$Manifest = [IO.File]::ReadAllText((Join-Path $Hedef 'eklenti\manifest.json')) | ConvertFrom-Json
$Ozet = [Security.Cryptography.SHA256]::Create().ComputeHash([Convert]::FromBase64String($Manifest.key))
$Kimlik = -join ($Ozet[0..15] | ForEach-Object { [char](97 + ($_ -shr 4)); [char](97 + ($_ -band 15)) })

$Tanim = Join-Path $Yardimci "$Ad.json"
[IO.File]::WriteAllText($Tanim, (@{
  name = $Ad; description = 'Medya İndirici yardımcısı'; path = $Bat; type = 'stdio'
  allowed_origins = @("chrome-extension://$Kimlik/")
} | ConvertTo-Json), $Utf8)
foreach ($k in $Kayitlar) { New-Item $k -Force -Value $Tanim | Out-Null }

Write-Host "Kuruldu: $Hedef"
Write-Host "Chrome'da chrome://extensions sayfasını açın, Geliştirici modu'nu açıp"
Write-Host "Paketlenmemiş öğe yükle ile şu klasörü seçin: $(Join-Path $Hedef 'eklenti')"
