# Giao một việc cho agy (Antigravity CLI, mô hình Gemini) làm trong BẢN SAO của dự án.
# Quản lý (Claude) viết file brief -> chạy script này -> đọc diff -> tự quyết định chép gì vào dự án thật.
#
#   powershell -ExecutionPolicy Bypass -File .agents\skills\manager-agy\scripts\delegate-agy.ps1 -Task brief.md [-Mode plan|accept-edits|auto] [-Model id] [-Effort medium] [-Timeout 20m] [-NoSync]
#
# An toàn:
#  - agy chỉ chạy trong ..\agy-sandbox\homepage (bản sao), KHÔNG chạy trong dự án thật.
#  - Bản sao không có .env, khóa, file nhạy cảm, node_modules, .git, dist.
#  - Không dùng --dangerously-skip-permissions.
#  - Script KHÔNG chép gì ngược vào dự án thật. Việc đó do apply-agy.ps1, sau khi quản lý đã xem diff.
param(
  [Parameter(Mandatory = $true)][string]$Task,
  [ValidateSet('plan', 'accept-edits', 'auto')][string]$Mode = 'accept-edits',
  [string]$Model = '',
  [string]$Effort = 'medium',
  [string]$Timeout = '20m',
  [switch]$NoSync
)
$ErrorActionPreference = 'Stop'

$Real = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
$SandboxRoot = Join-Path (Split-Path $Real -Parent) 'agy-sandbox'
$Sandbox = Join-Path $SandboxRoot 'homepage'
$Agy = Join-Path $env:LOCALAPPDATA 'agy\bin\agy.exe'
$Skill = Join-Path $Real '.agents\skills\manager-agy'

if (-not (Test-Path $Agy)) { throw "Không thấy agy tại $Agy. Cài Antigravity CLI trước." }
if (-not (Test-Path $Task)) { throw "Không thấy file brief: $Task" }
if ($Sandbox -eq $Real -or -not $Sandbox.EndsWith('agy-sandbox\homepage')) { throw "Đường dẫn sandbox bất thường: $Sandbox" }

# Thư mục/file KHÔNG đưa vào bản sao (bí mật, nặng, không cần thiết)
$XD = @('node_modules', 'dist', '.git', '.vite', 'ldp-preview', 'active_fox_seo_proposal.files', 'blog-drafts', '.claude', '.cs-wizard')
$XF = @('.env', '.env.*', '*.pem', '*.key', 'serviceAccount*.json', 'credential*', 'Credential*', '*.pdf', '*.xlsx', '*.doc', 'firebase-debug.log',
        '*.glb', '*.gltf', '*.webm', '*.mp4', '*.mov', '*.jpg', '*.jpeg', '*.png', '*.webp', '*.gif', '*.psd')
# Chỉ để so sánh (file do script tạo trong bản sao)
$XF_COMPARE = $XF + @('AGENTS.md', 'GEMINI.md', 'TASK.md')

New-Item -ItemType Directory -Force $Sandbox | Out-Null

if (-not $NoSync) {
  Write-Host "Đồng bộ bản sao (dự án thật -> sandbox)..."
  # /MIR chỉ áp dụng cho SANDBOX (đích). Dự án thật chỉ được đọc.
  & robocopy $Real $Sandbox /MIR /XD @XD /XF @XF /NFL /NDL /NJH /NJS /NP /R:1 /W:1 | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy báo lỗi ($LASTEXITCODE)" }
  # Chỉ lấy phần danh mục (JSON) của blog-drafts để agy biết ảnh/bài đã có; không lấy ảnh hay bài
  $cat = Join-Path $Real 'blog-drafts\_catalog'
  if (Test-Path $cat) {
    & robocopy $cat (Join-Path $Sandbox 'blog-drafts\_catalog') *.json /NFL /NDL /NJH /NJS /NP /R:1 /W:1 | Out-Null
  }
}

# Quy tắc cố định cho agy + brief của lần này
Copy-Item (Join-Path $Skill 'agents-rules.md') (Join-Path $Sandbox 'AGENTS.md') -Force
Copy-Item (Join-Path $Skill 'agents-rules.md') (Join-Path $Sandbox 'GEMINI.md') -Force
Copy-Item $Task (Join-Path $Sandbox 'TASK.md') -Force

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Run = Join-Path $SandboxRoot "_runs\$Stamp"
New-Item -ItemType Directory -Force $Run | Out-Null
Copy-Item $Task (Join-Path $Run 'brief.md')

$Prompt = 'Bạn là người thực thi. Đọc AGENTS.md rồi TASK.md ở thư mục gốc và làm đúng theo TASK.md, tuân thủ mọi quy tắc trong AGENTS.md. Không chạy lệnh shell, chỉ dùng công cụ đọc và ghi file. Khi xong, LUÔN in báo cáo ngắn gồm danh sách file đã sửa hoặc tạo, cách bạn đã tự kiểm tra, và mọi điểm bạn chưa chắc, kể cả khi có việc không làm được.'
$ArgList = @('--print', "`"$Prompt`"", '--mode', $Mode, '--effort', $Effort, '--print-timeout', $Timeout)
if ($Model) { $ArgList += @('--model', $Model) }

Write-Host "Chạy agy (mode=$Mode, effort=$Effort, timeout=$Timeout) trong $Sandbox ..."
$outFile = Join-Path $Run 'agy-output.txt'
$errFile = Join-Path $Run 'agy-stderr.txt'
$proc = Start-Process -FilePath $Agy -ArgumentList $ArgList -WorkingDirectory $Sandbox -NoNewWindow -PassThru `
  -RedirectStandardOutput $outFile -RedirectStandardError $errFile
$null = $proc.Handle   # giữ handle để đọc được mã thoát sau khi tiến trình kết thúc
# Giới hạn cứng phía script (cộng thêm 2 phút so với timeout của agy)
$mins = 20
if ($Timeout -match '^(\d+)m$') { $mins = [int]$Matches[1] } elseif ($Timeout -match '^(\d+)h$') { $mins = 60 * [int]$Matches[1] }
if (-not $proc.WaitForExit(($mins + 2) * 60 * 1000)) {
  try { $proc.Kill() } catch { }
  Write-Host "agy quá thời gian, đã dừng."
}
$code = -1
if ($proc.HasExited) { $proc.WaitForExit(); $proc.Refresh(); $code = $proc.ExitCode }

# Liệt kê thay đổi: file khác nhau giữa sandbox và dự án thật (chỉ LIỆT KÊ, không chép)
$cmp = & robocopy $Sandbox $Real /MIR /L /XD @XD '_runs' /XF @XF_COMPARE /NJH /NJS /NDL /NP /FP /NS /NC /R:0 /W:0
$changed = @()
foreach ($line in $cmp) {
  $t = $line.Trim()
  if (-not $t) { continue }
  $isExtra = $t -like '*EXTRA File*' -or $t -like '*Extra File*'
  $path = ($t -replace '^\*?EXTRA File\s*', '' -replace '^\*?Extra File\s*', '').Trim()
  if ($path.StartsWith($Sandbox, [StringComparison]::OrdinalIgnoreCase)) {
    $changed += [pscustomobject]@{ Kind = 'sửa/tạo'; Rel = $path.Substring($Sandbox.Length).TrimStart('\') }
  } elseif ($path.StartsWith($Real, [StringComparison]::OrdinalIgnoreCase)) {
    $changed += [pscustomobject]@{ Kind = 'agy đã xóa'; Rel = $path.Substring($Real.Length).TrimStart('\') }
  }
}
# Bài viết mới nằm trong blog-drafts (không được đồng bộ vào bản sao, nhưng agy có thể tạo file ở đó):
# chỉ liệt kê file mới/khác trong sandbox, không báo "đã xóa" vì dự án thật có nhiều bài và ảnh mà bản sao không có.
$sbDrafts = Join-Path $Sandbox 'blog-drafts'
if (Test-Path $sbDrafts) {
  $realDrafts = Join-Path $Real 'blog-drafts'
  New-Item -ItemType Directory -Force $realDrafts -ErrorAction SilentlyContinue | Out-Null
  $cmp2 = & robocopy $sbDrafts $realDrafts /E /L /XD '_catalog' /XF '*.jpg' '*.jpeg' '*.png' /NJH /NJS /NDL /NP /FP /NS /NC /R:0 /W:0
  foreach ($line in $cmp2) {
    $t = $line.Trim()
    if ($t -and $t.StartsWith($sbDrafts, [StringComparison]::OrdinalIgnoreCase)) {
      $changed += [pscustomobject]@{ Kind = 'sửa/tạo'; Rel = $t.Substring($Sandbox.Length).TrimStart('\') }
    }
  }
}
$changed | Format-Table -AutoSize | Out-String | Set-Content (Join-Path $Run 'changes.txt') -Encoding UTF8

# Diff chi tiết cho từng file
$diffFile = Join-Path $Run 'changes.diff'
'' | Set-Content $diffFile -Encoding UTF8
foreach ($c in $changed) {
  if ($c.Kind -ne 'sửa/tạo') { continue }
  $a = Join-Path $Real $c.Rel
  $b = Join-Path $Sandbox $c.Rel
  if (-not (Test-Path $a)) { Add-Content $diffFile "### FILE MỚI: $($c.Rel)`n" -Encoding UTF8; Get-Content $b -Raw -ErrorAction SilentlyContinue | Add-Content $diffFile -Encoding UTF8; continue }
  Add-Content $diffFile "### $($c.Rel)" -Encoding UTF8
  & git diff --no-index --no-color -- $a $b 2>$null | Add-Content $diffFile -Encoding UTF8
}

if ((Get-Item $outFile).Length -eq 0) {
  Write-Host ""
  Write-Host "CẢNH BÁO: agy không in báo cáo nào. Lý do (stderr):"
  Get-Content $errFile -Encoding UTF8 -ErrorAction SilentlyContinue | Select-Object -First 5 | ForEach-Object { Write-Host "  $_" }
  Write-Host "  (Các thay đổi bên dưới vẫn có thể đã được ghi, hãy đọc diff cẩn thận.)"
}

Write-Host ""
Write-Host "=== XONG ==="
Write-Host "Mã thoát agy : $code"
Write-Host "Thư mục lần chạy: $Run"
Write-Host "  - agy-output.txt  (báo cáo của agy)"
Write-Host "  - changes.txt     (file đã đổi)"
Write-Host "  - changes.diff    (diff chi tiết)"
Write-Host "Số file đổi    : $($changed.Count)"
$changed | ForEach-Object { Write-Host ("  [{0}] {1}" -f $_.Kind, $_.Rel) }
