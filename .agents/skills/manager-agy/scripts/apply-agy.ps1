# Chép CÁC FILE ĐÃ DUYỆT từ bản sao của agy vào dự án thật. Chỉ chạy sau khi quản lý đã đọc diff.
#
#   powershell -ExecutionPolicy Bypass -File .agents\skills\manager-agy\scripts\apply-agy.ps1 -Files src\a.tsx,src\b.ts
#
# Chỉ chép đúng các file được liệt kê (không bao giờ chép cả thư mục). Từ chối file nhạy cảm hoặc đường dẫn ra ngoài dự án.
param(
  [Parameter(Mandatory = $true)][string[]]$Files
)
$ErrorActionPreference = 'Stop'
$Real = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')).Path
$Sandbox = Join-Path (Split-Path $Real -Parent) 'agy-sandbox\homepage'
if (-not (Test-Path $Sandbox)) { throw "Chưa có sandbox." }

$blocked = @('^\.env', '\.pem$', '\.key$', 'serviceAccount', '^credential', '^\.git\\', '^node_modules\\', '^firebase\.json$', '^firestore\.rules$', '^storage\.rules$', '^functions\\index\.js$')
foreach ($rel in $Files) {
  $rel = $rel.Trim().TrimStart('\', '/')
  if ($rel -match '\.\.') { throw "Từ chối đường dẫn: $rel" }
  foreach ($pat in $blocked) {
    if ($rel -imatch $pat) { throw "Từ chối $rel : file cấu hình/bảo mật/hạ tầng chỉ được sửa tay sau khi quản lý tự xem kỹ." }
  }
  $src = Join-Path $Sandbox $rel
  $dst = Join-Path $Real $rel
  if (-not (Test-Path $src)) { throw "Không thấy trong sandbox: $rel" }
  New-Item -ItemType Directory -Force (Split-Path $dst -Parent) | Out-Null
  Copy-Item $src $dst -Force
  Write-Host "Đã chép: $rel"
}
Write-Host "Xong. Hãy chạy kiểm tra (tsc, test) trong dự án thật trước khi coi là hoàn tất."
