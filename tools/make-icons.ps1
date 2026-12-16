# Genereert de PNG-iconen voor de PWA (Windows PowerShell, System.Drawing).
# Gebruik: powershell -File tools/make-icons.ps1
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'icons'

function New-Icon([int]$size, [string]$file, [bool]$maskable) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'
  $s = $size / 512.0
  $rect = New-Object System.Drawing.Rectangle 0, 0, $size, $size

  # Lucht (verticale gradient)
  $sky = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(26,11,46)), ([System.Drawing.Color]::FromArgb(255,94,138)), 90
  $blend = New-Object System.Drawing.Drawing2D.ColorBlend 3
  $blend.Colors = @([System.Drawing.Color]::FromArgb(26,11,46), [System.Drawing.Color]::FromArgb(91,26,107), [System.Drawing.Color]::FromArgb(255,94,138))
  $blend.Positions = @(0.0, 0.55, 1.0)
  $sky.InterpolationColors = $blend
  if ($maskable) { $g.FillRectangle($sky, $rect) } else {
    $r = 96 * $s; $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc(0,0,2*$r,2*$r,180,90); $path.AddArc($size-2*$r,0,2*$r,2*$r,270,90)
    $path.AddArc($size-2*$r,$size-2*$r,2*$r,2*$r,0,90); $path.AddArc(0,$size-2*$r,2*$r,2*$r,90,90); $path.CloseFigure()
    $g.FillPath($sky, $path); $g.SetClip($path)
  }
  # Maskable: inhoud schalen naar veilige zone (80%)
  $k = if ($maskable) { 0.8 } else { 1.0 }
  $off = (1 - $k) * $size / 2
  function T([double]$v) { return $off + $v * $s * $k }
  function L([double]$v) { return $v * $s * $k }

  $sunRect = New-Object System.Drawing.RectangleF (T 126), (T 170), (L 260), (L 260)
  $sun = New-Object System.Drawing.Drawing2D.LinearGradientBrush $sunRect, ([System.Drawing.Color]::FromArgb(255,211,110)), ([System.Drawing.Color]::FromArgb(255,79,163)), 90
  $g.FillEllipse($sun, $sunRect)
  $dark = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(26,11,46))
  foreach ($b in @(@(320,10), @(350,14), @(384,18))) { $g.FillRectangle($dark, (T 100), (T $b[0]), (L 312), (L $b[1])) }
  $night = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(11,6,20))
  if ($maskable) { $g.FillRectangle($night, 0, (T 430), $size, $size) } else { $g.FillRectangle($night, 0, (T 430), $size, (L 82)) }

  $font = New-Object System.Drawing.Font 'Arial Black', ([float](L 110)), ([System.Drawing.FontStyle]::Italic), ([System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat; $fmt.Alignment = 'Center'
  $tp = New-Object System.Drawing.Drawing2D.GraphicsPath
  $tp.AddString('VF', $font.FontFamily, [int]$font.Style, $font.Size, (New-Object System.Drawing.PointF (T 256), (T 58)), $fmt)
  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(51,230,255)), ([float](L 10))
  $g.DrawPath($pen, $tp); $g.FillPath([System.Drawing.Brushes]::White, $tp)

  $bmp.Save((Join-Path $out $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

New-Icon 192 'icon-192.png' $false
New-Icon 512 'icon-512.png' $false
New-Icon 512 'icon-maskable-512.png' $true
New-Icon 180 'apple-touch-icon.png' $true
Write-Output "Iconen geschreven naar $out"
