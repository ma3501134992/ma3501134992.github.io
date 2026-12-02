# 通过 GitHub Git Database API 批量提交文件（github.com:443 不通时的备用通道）
# 用法：powershell -File tools/api-push.ps1 -Paths @('index.html','assets/css/main.css')

param(
  [string[]]$Paths,
  [string]$ListFile,
  [string]$Message = '更新站点',
  [string]$Owner = 'ma3501134992',
  [string]$Repo = 'ma3501134992.github.io',
  [string]$Root = 'E:\Code\个人主页'
)

$ErrorActionPreference = 'Stop'

if ($ListFile -and (Test-Path $ListFile)) {
  $Paths = Get-Content $ListFile -Encoding UTF8 | Where-Object { $_.Trim() -ne '' }
}

$in = "protocol=https`nhost=github.com`n`n"
$raw = $in | git -c credential.helper=manager credential fill 2>&1
$tok = (($raw | Select-String '^password=').ToString() -replace '^password=','')
if (-not $tok) { throw '取不到 GitHub 凭据' }

$H = @{ Authorization = "Bearer $tok"; Accept = 'application/vnd.github+json'; 'User-Agent' = 'dsh-deploy' }
$api = "https://api.github.com/repos/$Owner/$Repo"

$head = (Invoke-RestMethod "$api/git/ref/heads/main" -Headers $H -TimeoutSec 30).object.sha
$base = Invoke-RestMethod "$api/git/commits/$head" -Headers $H -TimeoutSec 30
Write-Output ("远端 HEAD: " + $head)

$tree = @()
$n = 0
foreach ($f in $Paths) {
  $p = Join-Path $Root ($f -replace '/', '\')
  if (-not (Test-Path $p)) { Write-Output ("  跳过（不存在）: " + $f); continue }
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($p))
  $body = @{ content = $b64; encoding = 'base64' } | ConvertTo-Json -Compress
  $blob = Invoke-RestMethod "$api/git/blobs" -Method Post -Headers $H -Body $body -ContentType 'application/json' -TimeoutSec 120
  $tree += @{ path = $f; mode = '100644'; type = 'blob'; sha = $blob.sha }
  $n++
  if ($n % 20 -eq 0) { Write-Output ("  已上传 $n 个") }
}
Write-Output ("共上传 " + $n + " 个文件")

$tb = @{ base_tree = $base.tree.sha; tree = $tree } | ConvertTo-Json -Depth 8 -Compress
$newTree = Invoke-RestMethod "$api/git/trees" -Method Post -Headers $H -Body $tb -ContentType 'application/json' -TimeoutSec 120

$cb = @{ message = $Message; tree = $newTree.sha; parents = @($head) } | ConvertTo-Json -Compress
$commit = Invoke-RestMethod "$api/git/commits" -Method Post -Headers $H -Body $cb -ContentType 'application/json' -TimeoutSec 120

$pb = @{ sha = $commit.sha; force = $false } | ConvertTo-Json -Compress
$upd = Invoke-RestMethod "$api/git/refs/heads/main" -Method Patch -Headers $H -Body $pb -ContentType 'application/json' -TimeoutSec 60
Write-Output ("main -> " + $upd.object.sha)
