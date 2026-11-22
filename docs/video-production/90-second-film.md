# NitroHub — Make Room to Build

Production brief: 90 seconds, 1920 × 1080, 16:9, English narration. Audience: individual developers and development teams. Tone: cinematic, emotional, professional.

## Story and timing

| Time | Picture and action | Narration |
| --- | --- | --- |
| 00–10 | The same developer at a desk. Tight shots: eyes, keyboard, switching windows, interrupted concentration. Muted light and restrained sound. No invented NitroHub UI. | You had an idea. Then came the switching. The repeated steps. The small interruptions that pull you away from building. |
| 10–20 | The developer places an iPad beside the computer. Real NitroHub Home screenshot composited onto its screen. Camera settles; lighting warms. | Meet NitroHub. Turn your iPad into a programmable control deck for your Mac or Windows computer. |
| 20–35 | Real Apps and control screens. Highlight an existing app tile, animate a tap, then cut to the corresponding application. Show real control changes only when captured. | Keep your everyday apps and controls within reach. Move between tools with purpose, and build a workspace around the way you work. |
| 35–50 | Real Home and Queue screens. Tap the existing Build and ship tile; transition to the actual queue screenshot. Highlight Typecheck, Test, and Build in order without changing their displayed states. | Put repeated steps into a workflow. Start the sequence, follow its progress, and see what needs attention without losing the bigger picture. |
| 50–62 | Real Share screens on iPad and both desktop platforms. Use harmless demo files. Show source, destination, confirmation, then the transferred file. | When work moves between computers, bring your files along. Transfer through your tablet, with the destination and result in view. |
| 62–77 | Real AI assistant conversation and approval controls. Close-ups highlight the request, proposed fix, and approval. Never fabricate a successful result. | Keep AI assistance close to your work. Ask for help, review the proposal, and stay in control of the next step. |
| 77–84 | Return to the same developer, now focused. Wider desk shot with actual NitroHub screens on iPad, Mac and Windows. Brief team collaboration cut. | For your own projects, and the work you build together. Less friction. More room to think. |
| 84–90 | Hero shot with real screen composite. NitroHub logo, then a clean end card and the full website URL. Music resolves. | NitroHub. Make room to build. Explore NitroHub today. |

End card: https://ahmed-m-hussein.github.io/NitroDeck.io/

## Screen treatment

Use source screenshots as locked screen plates in the final edit. Generate cinematic surroundings separately. Composite the actual screen plates afterward; do not ask a generative video model to redraw interface text, invent controls, or animate UI states. Animate camera movement, taps, highlights, and transitions over the plates. Preserve aspect ratios and readable text. Use cuts between real captures to demonstrate changes.

## Asset audit

- `assets/media/shot-home.jpg`: real iPad Home screen; usable after excluding the device name and status bar from the composition.
- `assets/media/shot-queue.jpg`: real workflow queue; contains names and run identifiers. Crop or mask those areas in production copies. Preserve visible statuses; the screenshot is not a completed successful run.
- `assets/media/shot-ai.jpg`: real iPad assistant conversation and approval controls. Demo project path appears; crop it. A verification failure is visible, so do not imply that the fix succeeded.
- `assets/media/agent-windows-profiles.jpg`: real Windows profile editor; useful as supporting setup footage, not proof of app switching.
- `assets/media/agent-windows-ai.jpg`: real Windows assistant setup. Do not imply that every listed assistant is connected or available on every platform.
- `assets/media/shot-devices.jpg`: contains device names and network addresses; exclude from the final film unless redacted.
- Missing captures: actual Apps/control interaction, actual Share/file transfer, and a current Mac agent screen. Capture these before the final screen edit. Do not substitute invented interfaces.

## Exclusions and verification

Exclude credentials, tokens, pairing QR codes, network addresses, personal names, private files, customer data, private source code, account identifiers and notifications. Use harmless demonstration projects and files. Keep NitroHub branding. Show third-party marks only when naturally present in the real interface and relevant to the demonstrated integration; imply no endorsement.

Do not claim measured time savings, instant performance, universal feature parity, autonomous success, or security guarantees. Verify the final film is exactly 90 seconds, each product screen comes from a real capture, overlays are readable, narration matches visible behavior, and audio has no clipping. Review the beginning, every transition, every screen close-up and the end card before delivery.

## Current production dependency

Runway was discovered as an available external video provider, but its connection is not confirmed. Cinematic footage and narration have not been generated. This brief is a production artifact, not a finished video.
