Add-Type -AssemblyName System.Drawing

$demoDir = "d:\EXAMS\sem 7\Roadsense\demo-data"
if (-not (Test-Path $demoDir)) {
    New-Item -ItemType Directory -Path $demoDir | Out-Null
}

function Create-RoadImage {
    param(
        [string]$FilePath,
        [string]$Title,
        [string]$Subtitle,
        [System.Drawing.Color]$BgColor,
        [bool]$DrawPothole = $false,
        [bool]$IsBlur = $false
    )

    $width = 640
    $height = 480
    $bmp = New-Object System.Drawing.Bitmap($width, $height)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

    # Background (Road asphalt surface)
    $bgBrush = New-Object System.Drawing.SolidBrush($BgColor)
    $g.FillRectangle($bgBrush, 0, 0, $width, $height)

    # Road perspective lines (lane markings)
    if (-not $IsBlur) {
        $yellowPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(234, 179, 8), 6)
        $yellowPen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
        $g.DrawLine($yellowPen, 320, 180, 320, 480)

        $whitePen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 4)
        $g.DrawLine($whitePen, 100, 180, 20, 480)
        $g.DrawLine($whitePen, 540, 180, 620, 480)
    }

    # Defect simulation
    if ($DrawPothole) {
        # Pothole outer cavity
        $potholePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(30, 41, 59), 4)
        $potholeBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(15, 23, 42))
        $g.FillEllipse($potholeBrush, 220, 260, 200, 100)
        $g.DrawEllipse($potholePen, 220, 260, 200, 100)

        # Broken asphalt edge details
        $innerBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(2, 6, 23))
        $g.FillEllipse($innerBrush, 260, 280, 120, 50)
    }

    # Overlay banner at bottom for clean visual identification
    $bannerBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(200, 15, 23, 42))
    $g.FillRectangle($bannerBrush, 0, 390, $width, 90)

    $titleFont = New-Object System.Drawing.Font("Arial", 16, [System.Drawing.FontStyle]::Bold)
    $subFont = New-Object System.Drawing.Font("Arial", 11, [System.Drawing.FontStyle]::Regular)
    $whiteBrush = [System.Drawing.Brushes]::White
    $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(56, 189, 248))

    $g.DrawString($Title, $titleFont, $accentBrush, 20, 402)
    $g.DrawString($Subtitle, $subFont, $whiteBrush, 20, 438)

    $g.Dispose()
    $bmp.Save($FilePath, [System.Drawing.Imaging.ImageFormat]::Jpeg)
    $bmp.Dispose()
}

# 1. Pothole with GPS (base image)
Create-RoadImage -FilePath "$demoDir\demo-pothole-with-gps.jpg" `
    -Title "RoadSense Demo: Pothole Defect" `
    -Subtitle "SAS Nagar (Mohali), Sector 62 · EXIF GPS Tagged: 30.7046° N, 76.7179° E" `
    -BgColor ([System.Drawing.Color]::FromArgb(71, 85, 105)) `
    -DrawPothole $true

# 2. Clean Road
Create-RoadImage -FilePath "$demoDir\demo-clean-road.jpg" `
    -Title "RoadSense Demo: Clean & Intact Road" `
    -Subtitle "Undamaged smooth pavement surface · No defect detected" `
    -BgColor ([System.Drawing.Color]::FromArgb(51, 65, 85)) `
    -DrawPothole $false

# 3. Pothole No GPS
Create-RoadImage -FilePath "$demoDir\demo-pothole-no-gps.jpg" `
    -Title "RoadSense Demo: Pothole (No Embedded GPS)" `
    -Subtitle "Defect visible · EXIF GPS absent · Requires unrouted path or manual device fallback" `
    -BgColor ([System.Drawing.Color]::FromArgb(71, 85, 105)) `
    -DrawPothole $true

# 4. Poor Quality
Create-RoadImage -FilePath "$demoDir\demo-poor-quality.jpg" `
    -Title "RoadSense Demo: Low Optical Quality" `
    -Subtitle "Blurred / Underexposed · Quality Rejected · Review Required" `
    -BgColor ([System.Drawing.Color]::FromArgb(30, 41, 59)) `
    -IsBlur $true

Write-Host "Base demo images generated in $demoDir successfully."
