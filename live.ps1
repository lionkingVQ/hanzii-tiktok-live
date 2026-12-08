# Lên live TikTok trên Windows bằng TikTok LIVE Studio (bản tương đương ./go_live.sh studio của macOS).
#
#   .\live.ps1 mon-an          → chạy server đọc bình luận của tài khoản TikTok + mở cửa sổ game dọc cho LIVE Studio chụp
#   .\live.ps1 mon-an -Sim     → như trên nhưng khán giả ảo, để canh khung trong LIVE Studio trước khi lên sóng
#   .\live.ps1 mon-an -Stop    → tắt server và cửa sổ game của kênh đó
#
# Kênh: hsk12, giac-ngu, mon-an, con-vat, doi-song. Mỗi kênh một cổng riêng nên chạy được nhiều kênh cùng lúc
# (mỗi kênh cần một tài khoản TikTok riêng: một tài khoản chỉ phát được một phiên live).
#
# Tài khoản TikTok (tên @, KHÔNG cần mật khẩu) đặt trong .env:
#   TIKTOK_USER=ten_mac_dinh
#   TIKTOK_USER_MON_AN=ten_kenh_mon_an     (tuỳ chọn, ưu tiên hơn TIKTOK_USER cho kênh mon-an)
# Đăng nhập LIVE Studio và bấm Go LIVE là việc của người phụ trách tài khoản; script chỉ chạy game và đọc bình luận công khai.
param(
  [Parameter(Mandatory = $true, Position = 0)][ValidateSet('hsk12', 'giac-ngu', 'mon-an', 'con-vat', 'doi-song')][string]$Kenh,
  [switch]$Sim,
  [switch]$Stop,
  [switch]$NoWindow, # chỉ (bật lại) server, không mở / không đóng cửa sổ game
  [string]$User
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force data | Out-Null

$PROG = '--program-order', 'word,zhpinyin,zhnghe,zhnghia'
$CFG = @{
  'hsk12'    = @{ Port = 8788; Args = $PROG + '--level', 'mid', '--word-file', 'data/zh/word-hsk1.json,data/zh/word-hsk2.json' }
  'giac-ngu' = @{ Port = 8801; Args = $PROG + '--topic', 'giac-ngu' }
  'mon-an'   = @{ Port = 8802; Args = $PROG + '--topic', 'mon-an' }
  'con-vat'  = @{ Port = 8803; Args = $PROG + '--topic', 'con-vat' }
  'doi-song' = @{ Port = 8804; Args = $PROG + '--topic', 'doi-song' }
}[$Kenh]
$PORT = $CFG.Port
$PIDFILE = "data/server-$Kenh.pid"
$PROFILE_DIR = Join-Path $PSScriptRoot "data/chrome-$Kenh"

function Stop-Kenh {
  if (Test-Path $PIDFILE) {
    $id = Get-Content $PIDFILE
    # tắt cả cây tiến trình: vòng lặp tự bật lại + node server
    & taskkill.exe /PID $id /T /F 2>&1 | Out-Null
    Remove-Item $PIDFILE -Force
  }
  # cửa sổ game của kênh này (Chrome chạy với profile riêng data/chrome-<kênh>).
  # -NoWindow: giữ cửa sổ game (chỉ bật lại server; LIVE Studio không mất nguồn chụp, trang tự nối lại)
  if ($NoWindow) { return }
  Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*chrome-$Kenh*" } |
    ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {} }
}

if ($Stop) {
  # màn cảm ơn cuối phiên ~20 giây rồi mới tắt
  try { Invoke-RestMethod -Method Post "http://localhost:$PORT/outro" | Out-Null; Start-Sleep -Seconds 20 } catch {}
  Stop-Kenh
  Write-Host "Đã tắt kênh $Kenh."
  exit 0
}

# Đọc .env
$envVars = @{}
if (Test-Path .env) {
  Get-Content .env -Encoding UTF8 | Where-Object { $_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$' } | ForEach-Object {
    $envVars[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
  }
}
# Biến trong .env (EDGE_TTS, EULER_API_KEY, ZH_TALK_ID…) truyền cho server qua biến môi trường của tiến trình
foreach ($k in $envVars.Keys) { if ($envVars[$k]) { [Environment]::SetEnvironmentVariable($k, $envVars[$k], 'Process') } }
$serverArgs = @('server.js', '--port', $PORT) + $CFG.Args
if ($Sim) {
  $serverArgs += '--sim'
} else {
  $key = 'TIKTOK_USER_' + ($Kenh.ToUpper() -replace '-', '_')
  if (-not $User) { $User = $envVars[$key] }
  if (-not $User) { $User = $envVars['TIKTOK_USER'] }
  if (-not $User) { throw "Thiếu tài khoản TikTok: đặt $key hoặc TIKTOK_USER trong .env, hoặc chạy .\live.ps1 $Kenh -User <ten_tiktok>" }
  $serverArgs += '--user', $User.TrimStart('@')
}

Stop-Kenh
# Server tự bật lại nếu chết giữa live (lần bật lại có --autostart để lượt mới tự chạy)
$loop = @"
Set-Location '$PSScriptRoot'
`$extra = ''
while (`$true) {
  # cmd ghi log nguyên byte UTF-8 (chuyển hướng của PowerShell 5.1 ghi thành UTF-16)
  cmd.exe /c "node $($serverArgs -join ' ') `$extra >> data\server-$Kenh.log 2>&1"
  `$extra = '--autostart'
  Start-Sleep -Seconds 2
}
"@
# -EncodedCommand: giữ nguyên dấu ngoặc trong vòng lặp (truyền thẳng -Command thì dấu ngoặc kép bị bỏ)
$enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($loop))
$p = Start-Process powershell -ArgumentList '-NoProfile', '-WindowStyle', 'Hidden', '-EncodedCommand', $enc -WindowStyle Hidden -PassThru
$p.Id | Set-Content $PIDFILE

# chờ server lên
for ($i = 0; $i -lt 30; $i++) {
  try { Invoke-WebRequest "http://localhost:$PORT/" -UseBasicParsing -TimeoutSec 1 | Out-Null; break } catch { Start-Sleep -Milliseconds 500 }
}

if ($NoWindow) { Write-Host "Server kênh $Kenh chạy ở http://localhost:$PORT/ (không mở cửa sổ)"; exit 0 }
# Cửa sổ game dọc 9:16 cao bằng màn hình
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Không thấy Google Chrome.' }
Add-Type -AssemblyName System.Windows.Forms
$h = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Height
$w = [int]($h * 9 / 16)
# 3 cờ disable-*: Chrome không giảm khung hình khi cửa sổ bị LIVE Studio che → hình không đứng, tiếng không trễ
Start-Process $chrome -ArgumentList "--user-data-dir=`"$PROFILE_DIR`"", "--app=http://localhost:$PORT/", "--window-size=$w,$h", '--window-position=0,0',
  '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  '--disable-background-timer-throttling', '--no-first-run', '--no-default-browser-check'
Start-Process "http://localhost:$PORT/control"

Write-Host "Kênh $Kenh đang chạy ở cổng $PORT$(if ($Sim) { ' (khán giả ảo)' } else { " — đọc bình luận @$User" })."
Write-Host "Trong TikTok LIVE Studio: thêm nguồn chụp cửa sổ 'Đố từ vựng tiếng Trung · Hanzii', bấm Go LIVE, rồi bấm ▶ Bắt đầu ở màn điều khiển."
Write-Host "Tắt: .\live.ps1 $Kenh -Stop   ·   Log: data/server-$Kenh.log"
