$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Speech
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$out = Join-Path $root 'output/nitrohub-film'
$assets = Join-Path $out 'assets'
New-Item -ItemType Directory -Force $assets | Out-Null
$scenes = @(
 @{duration=8; title='You came here\nto build.'; sub='Not to keep switching.'; image='shot-git.jpg'; voice='You had an idea. Then came the switching. The repeated steps. The small interruptions that pull you away from building.'},
 @{duration=7; title='Make room\nfor focus.'; sub='Meet NitroHub.'; image='shot-home.jpg'; voice='Meet NitroHub. Your iPad becomes a programmable control deck for your Mac or Windows computer.'},
 @{duration=10; title='Your tools.\nWithin reach.'; sub='APPS AND CONTROL'; image='profiles-raw.png'; voice='Keep your everyday apps and controls within reach. Bring your editor, browser, and communication tools into a workspace built around the way you work.'},
 @{duration=10; title='A workspace\nthat fits you.'; sub='CUSTOM PROFILES'; image='agent-windows-profiles.jpg'; voice='Arrange your controls into profiles. Give each task its own space. Keep the shortcuts you use close, so your attention stays with the problem.'},
 @{duration=10; title='One workflow.\nClear next steps.'; sub='WORKFLOWS'; image='shot-home.jpg'; voice='Put repeated steps into a workflow. Start your build sequence from the deck, then follow the work without rebuilding the routine in your head.'},
 @{duration=10; title='See the work.\nKeep the context.'; sub='WORKFLOW QUEUE'; image='shot-queue.jpg'; voice='Follow the queue as steps run. See what is waiting, what is running, and what needs attention. Keep the bigger picture in view.'},
 @{duration=10; title='Your files.\nAcross your setup.'; sub='FILE TRANSFER'; image='diagram'; voice='When your work moves between computers, bring your files along. NitroHub routes transfers through your tablet. Choose the source and destination, then follow the result.'},
 @{duration=10; title='Ask. Review.\nStay in control.'; sub='AI ASSISTANTS'; image='shot-ai.jpg'; voice='Keep AI assistance close to your work. Ask for help, review the proposed change, and decide what happens next. Your judgment stays part of the process.'},
 @{duration=8; title='More room\nto think.'; sub='FOR SOLO DEVELOPERS AND TEAMS'; image='agent-windows-ai.jpg'; voice='For your own projects, and the work you build together. Connect your tools. Shape your workflow. Make room for the work that matters.'},
 @{duration=7; title='NitroHub.'; sub='MAKE ROOM TO BUILD'; image='end'; voice='NitroHub. Make room to build. Explore NitroHub today.'}
)
$white = [Drawing.ColorTranslator]::FromHtml('#edf4ff')
$cyan = [Drawing.ColorTranslator]::FromHtml('#78dbed')
$muted = [Drawing.ColorTranslator]::FromHtml('#9dafc8')
function Text($g,$text,$size,$x,$y,$color) {
 $font = New-Object Drawing.Font('Segoe UI',$size,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
 $brush = New-Object Drawing.SolidBrush($color)
 $g.DrawString($text,$font,$brush,[single]$x,[single]$y)
 $font.Dispose(); $brush.Dispose()
}
function Box($g,$x,$y,$w,$h,$color) {
 $b=New-Object Drawing.SolidBrush([Drawing.ColorTranslator]::FromHtml($color)); $g.FillRectangle($b,$x,$y,$w,$h); $b.Dispose()
}
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.SelectVoice('Microsoft Zira Desktop'); $synth.Rate=1
for($i=0;$i -lt $scenes.Count;$i++) {
 $s=$scenes[$i]; $id=('{0:d2}' -f $i)
 $bmp=New-Object Drawing.Bitmap(1920,1080)
 $g=[Drawing.Graphics]::FromImage($bmp)
 $g.SmoothingMode='AntiAlias'; $g.InterpolationMode='HighQualityBicubic'; $g.TextRenderingHint='AntiAliasGridFit'
 $bg=New-Object Drawing.Drawing2D.LinearGradientBrush([Drawing.Point]::new(0,0),[Drawing.Point]::new(1920,1080),[Drawing.ColorTranslator]::FromHtml('#07101d'),[Drawing.ColorTranslator]::FromHtml('#142a3e'))
 $g.FillRectangle($bg,0,0,1920,1080)
 Box $g 100 170 70 4 '#78dbed'
 Text $g 'N I T R O D E C K' 24 100 80 $white
 Text $g $s.sub 22 100 220 $cyan
 Text $g ($s.title.Replace('\n',"`n")) 76 94 310 $white
 Text $g ('{0:d2} / 10' -f ($i+1)) 21 100 955 $muted
 Text $g 'MAKE ROOM TO BUILD' 20 100 900 $muted
 if($s.image -eq 'diagram') {
  foreach($n in 0..2) {
   $x=790+$n*340
   Box $g $x 400 290 200 '#24394f'; Box $g ($x+12) 412 266 160 '#101d2c'
   $label=@('Mac','iPad','Windows')[$n]; Text $g $label 30 ($x+25) 620 $white
   if($n -lt 2) {Text $g '→' 50 ($x+294) 465 $cyan}
  }
  Text $g 'Files move through your tablet' 28 790 740 $white
  Text $g 'Feature explanation · not a product screen' 20 790 800 $muted
 } elseif($s.image -eq 'end') {
  Text $g 'Your workflow. At your fingertips.' 40 800 410 $white
  Text $g 'Explore NitroHub' 34 800 535 $cyan
  Text $g 'ahmed-m-hussein.github.io/' 30 800 620 $white
  Text $g 'NitroDeck.io/' 30 800 666 $white
 } else {
  $path=Join-Path $root ('assets/media/'+$s.image)
  if($s.image -eq 'profiles-raw.png') {$path=Join-Path $assets $s.image}
  $im=[Drawing.Image]::FromFile($path)
  # Source screenshots remain unchanged. Crop status bars, device names and personal identifiers from production plates.
  $src=[Drawing.Rectangle]::new(0,0,$im.Width,$im.Height)
  if($s.image -eq 'shot-home.jpg') {$src=[Drawing.Rectangle]::new(0,96,1100,890)}
  if($s.image -eq 'shot-git.jpg') {$src=[Drawing.Rectangle]::new(0,100,$im.Width,900)}
  if($s.image -eq 'shot-queue.jpg') {$src=[Drawing.Rectangle]::new(350,285,740,640)}
  if($s.image -eq 'shot-ai.jpg') {$src=[Drawing.Rectangle]::new(360,110,730,810)}
  if($s.image -eq 'profiles-raw.png') {$src=[Drawing.Rectangle]::new(280,150,1080,430)}
  $scale=[Math]::Min(1000.0/$src.Width,760.0/$src.Height)
  $w=[int]($src.Width*$scale); $h=[int]($src.Height*$scale); $x=830+(1000-$w)/2; $y=190+(760-$h)/2
  Box $g ($x-18) ($y-18) ($w+36) ($h+36) '#070c13'
  $g.DrawImage($im,[Drawing.Rectangle]::new($x,$y,$w,$h),$src,[Drawing.GraphicsUnit]::Pixel)
  Text $g 'ACTUAL NITROHUB CAPTURE' 18 830 995 $muted
  $im.Dispose()
 }
 $bmp.Save((Join-Path $assets "$id.png"),[Drawing.Imaging.ImageFormat]::Png)
 $g.Dispose();$bmp.Dispose();$bg.Dispose()
 $synth.SetOutputToWaveFile((Join-Path $assets "$id-voice.wav"));$synth.Speak($s.voice);$synth.SetOutputToNull()
}
$synth.Dispose()
$scenes | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $out 'scenes.json') -Encoding utf8
if(($scenes | Measure-Object duration -Sum).Sum -ne 90){throw 'Timeline must be exactly 90 seconds'}
Write-Output 'Created 10 scene plates and narration tracks.'
