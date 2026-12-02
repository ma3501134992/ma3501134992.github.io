# 用 Windows 自带 OCR 扫描材料图片，自动定位证件号 / 学号 / 手机号并涂黑
# 必须在 Windows PowerShell 5.1 下运行（WinRT 只在 5.1 可用）
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\ocr-redact.ps1

param(
  [string]$Src = 'E:\Code\个人主页\.preview\docx-media',
  [string]$Dst = 'E:\Code\个人主页\assets\img\materials',
  [string]$Temp = (Join-Path $env:TEMP 'ocr-work'),
  [int]$OcrMax = 2400,
  [int]$WebMax = 1200,
  [int]$Quality = 80
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing

$ifaceName = 'IAsyncOperation' + [char]0x60 + '1'
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq $ifaceName })[0]

function Await($op, $type) {
  $m = $asTaskGeneric.MakeGenericMethod($type)
  $task = $m.Invoke($null, @($op))
  $task.Wait(-1) | Out-Null
  $task.Result
}

[Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime] | Out-Null

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $engine) { throw 'OCR 引擎不可用' }

New-Item -ItemType Directory -Force -Path $Dst, $Temp | Out-Null

# 需要涂黑的号码形态
$patterns = @(
  '^\d{17}[\dXx]$',      # 18 位身份证
  '^\d{15}$',            # 旧版 15 位身份证
  '^1[3-9]\d{9}$',       # 手机号
  '^2424020022$'         # 学号
)

function Test-Sensitive([string]$text) {
  $t = ($text -replace '[\s\.\-]', '').Trim()
  foreach ($p in $patterns) { if ($t -match $p) { return $true } }
  return $false
}

$report = @()
$files = Get-ChildItem $Src -File | Sort-Object Name
Write-Output ("开始处理 " + $files.Count + " 张")

foreach ($f in $files) {
  $work = Join-Path $Temp ('w_' + $f.BaseName + '.png')
  $img = [System.Drawing.Image]::FromFile($f.FullName)
  try {
    $scale = [Math]::Min(1.0, $OcrMax / [Math]::Max($img.Width, $img.Height))
    $w = [int]($img.Width * $scale); $h = [int]($img.Height * $scale)
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($img, 0, 0, $w, $h)
    $g.Dispose()
    $bmp.Save($work, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()

    # OCR
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($work)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $sb = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $res = Await ($engine.RecognizeAsync($sb)) ([Windows.Media.Ocr.OcrResult])
    $stream.Dispose()

    # 收集要遮的矩形：逐个词匹配，避免整行拼接把邮箱/编号凑成号码
    $boxes = @()
    foreach ($line in @($res.Lines)) {
      if ($line.Text -match '@') { continue }        # 邮箱地址行直接跳过
      $words = @($line.Words)
      $marked = @{}
      for ($i = 0; $i -lt $words.Count; $i++) {
        $acc = ''
        for ($j = $i; $j -lt [Math]::Min($i + 3, $words.Count); $j++) {
          $acc += ($words[$j].Text -replace '[\s\.\-]', '')
          if (Test-Sensitive $acc) {
            for ($k = $i; $k -le $j; $k++) { $marked[$k] = $true }
            break
          }
        }
      }
      foreach ($k in $marked.Keys) {
        $r = $words[$k].BoundingRect
        $boxes += , @($r.X, $r.Y, $r.Width, $r.Height)
      }

      # 标签规则：出现「联系方式 / 联系电话 / 身份证号」等，把标签右侧到页边整段涂黑
      # 手写号码 OCR 认不出来，只能整段遮
      $lineFlat = (($words | ForEach-Object { $_.Text }) -join '') -replace '\s', ''
      if ($lineFlat -match '(联系方式|联系电话|身份证号|手机号码)') {
        $xs = @(); $ys = @()
        foreach ($word in $words) {
          $r = $word.BoundingRect
          $xs += [double]$r.X
          $ys += [double]$r.Y
          $ys += [double]($r.Y + $r.Height)
        }
        $minX = ($xs | Measure-Object -Minimum).Minimum
        $minY = ($ys | Measure-Object -Minimum).Minimum
        $maxY = ($ys | Measure-Object -Maximum).Maximum
        $boxes += , @(($minX - 8), ($minY - 6), ([Math]::Max(60, $w - $minX + 8)), ($maxY - $minY + 12))
      }
    }

    # 涂黑后输出
    $img2 = [System.Drawing.Image]::FromFile($work)
    $bmp2 = New-Object System.Drawing.Bitmap($img2.Width, $img2.Height)
    $g2 = [System.Drawing.Graphics]::FromImage($bmp2)
    $g2.DrawImage($img2, 0, 0, $img2.Width, $img2.Height)
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::Black)
    foreach ($b in $boxes) {
      $pad = 4
      $g2.FillRectangle($brush, [int]($b[0] - $pad), [int]($b[1] - $pad),
        [int]($b[2] + 2 * $pad), [int]($b[3] + 2 * $pad))
    }
    $g2.Dispose()

    # 缩放到网页尺寸并保存
    $scale2 = [Math]::Min(1.0, $WebMax / [Math]::Max($bmp2.Width, $bmp2.Height))
    $ow = [int]($bmp2.Width * $scale2); $oh = [int]($bmp2.Height * $scale2)
    $outBmp = New-Object System.Drawing.Bitmap($ow, $oh)
    $g3 = [System.Drawing.Graphics]::FromImage($outBmp)
    $g3.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g3.DrawImage($bmp2, 0, 0, $ow, $oh)
    $g3.Dispose()

    $outPath = Join-Path $Dst ($f.BaseName + '.jpg')
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
    $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
    $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, $Quality)
    $outBmp.Save($outPath, $codec, $encParams)
    $outBmp.Dispose(); $bmp2.Dispose(); $img2.Dispose()

    $report += [pscustomobject]@{
      file = $f.Name; out = ($f.BaseName + '.jpg'); masked = $boxes.Count
    }
    if ($boxes.Count -gt 0) {
      Write-Output ('  ' + $f.Name + ' 遮蔽 ' + $boxes.Count + ' 处')
    }
  } finally {
    $img.Dispose()
    Remove-Item $work -Force -ErrorAction SilentlyContinue
  }
}

$report | ConvertTo-Json -Depth 3 | Set-Content (Join-Path $Dst '..\redact-report.json') -Encoding UTF8
$total = ($report | Measure-Object -Property masked -Sum).Sum
Write-Output ('完成：' + $report.Count + ' 张，累计遮蔽 ' + $total + ' 处')
