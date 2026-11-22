$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -Path "$PSScriptRoot/MotionFilm.cs" -ReferencedAssemblies 'System.Drawing.Common','System.Drawing.Primitives','System.Diagnostics.Process','System.ComponentModel.Primitives','System.Runtime.InteropServices','System.Console','System.Runtime','System.Collections','System.Private.Windows.Core','System.Private.Windows.GdiPlus'
[MotionFilm]::Render((Resolve-Path "$PSScriptRoot/../..").Path)


