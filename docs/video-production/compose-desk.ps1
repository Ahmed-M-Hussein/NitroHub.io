$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=(Resolve-Path "$PSScriptRoot/../..").Path
$assets=Join-Path $root 'output/nitrohub-film/assets'
foreach($scene in @('00','01','08')) {
 $photo=[Drawing.Image]::FromFile((Join-Path $assets 'developer.png'))
 $b=New-Object Drawing.Bitmap($photo.Width,$photo.Height)
 $g=[Drawing.Graphics]::FromImage($b)
 $g.InterpolationMode='HighQualityBicubic';$g.TextRenderingHint='AntiAliasGridFit'
 $g.DrawImage($photo,0,0,$photo.Width,$photo.Height)
 $win=[Drawing.Image]::FromFile((Join-Path $assets 'profiles-raw.png'))
 $ipad=[Drawing.Image]::FromFile((Join-Path $root 'assets/media/shot-home.jpg'))
 $ai=[Drawing.Image]::FromFile((Join-Path $root 'assets/media/shot-agents.jpg'))
 # Locked screenshot plates are mapped onto the blank screens of the generated desk photograph.
 $g.DrawImage($win,[Drawing.Point[]]@([Drawing.Point]::new(440,347),[Drawing.Point]::new(877,338),[Drawing.Point]::new(440,602)),[Drawing.Rectangle]::new(280,150,1080,600),[Drawing.GraphicsUnit]::Pixel)
 $g.DrawImage($ai,[Drawing.Point[]]@([Drawing.Point]::new(906,335),[Drawing.Point]::new(1384,318),[Drawing.Point]::new(906,604)),[Drawing.Rectangle]::new(0,102,1100,500),[Drawing.GraphicsUnit]::Pixel)
 $g.DrawImage($ipad,[Drawing.Point[]]@([Drawing.Point]::new(1415,538),[Drawing.Point]::new(1633,539),[Drawing.Point]::new(1373,719)),[Drawing.Rectangle]::new(0,102,1100,890),[Drawing.GraphicsUnit]::Pixel)
 $shade=New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(185,4,10,18))
 $g.FillRectangle($shade,0,0,$b.Width,120);$g.FillRectangle($shade,0,780,$b.Width,161)
 $font=New-Object Drawing.Font('Segoe UI',46,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
 $small=New-Object Drawing.Font('Segoe UI',19,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
 $title=@{'00'='You came here to build.';'01'='Meet NitroHub.';'08'='More room to think.'}[$scene]
 $g.DrawString($title,$font,[Drawing.Brushes]::White,80,805)
 $g.DrawString('N I T R O D E C K   /   MAKE ROOM TO BUILD',$small,[Drawing.Brushes]::White,80,50)
 $g.DrawString('Actual product captures · cinematic screen composition',$small,[Drawing.Brushes]::White,80,880)
 $b.Save((Join-Path $assets "$scene.png"),[Drawing.Imaging.ImageFormat]::Png)
 $font.Dispose();$small.Dispose();$shade.Dispose();$g.Dispose();$b.Dispose();$photo.Dispose();$win.Dispose();$ipad.Dispose();$ai.Dispose()
}
Write-Output 'Composited real NitroHub screens into three cinematic desk shots.'
