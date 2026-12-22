"""Render source clips with Shotcut's bundled FFmpeg and assemble an editable MLT timeline."""
import array
import json
import math
from pathlib import Path
import subprocess
import wave
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/nitrohub-film'
ASSETS = OUT / 'assets'
BIN = ROOT / '.video-tools/Shotcut'
SCENES = json.loads((OUT / 'scenes.json').read_text(encoding='utf-8-sig'))
FPS = 24

def run(args):
    result = subprocess.run([str(a) for a in args], capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(result.stderr[-5000:])
    return result

def probe(path):
    return json.loads(run([BIN/'ffprobe.exe', '-v', 'error', '-show_format', '-show_streams', '-of', 'json', path]).stdout)

def score():
    # Original synthesized underscore; no third-party music or licensing dependency.
    rate = 24000
    with wave.open(str(ASSETS/'score.wav'), 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(rate)
        chords = [(130.81,164.81,196), (110,130.81,164.81), (87.31,130.81,174.61), (98,146.83,196)]
        for second in range(90):
            buf = array.array('h')
            for n in range(rate):
                t = second+n/rate
                fade = min(1, t/3, (90-t)/4)
                chord = chords[int(t//8)%4]
                pad = sum(math.sin(2*math.pi*hz*t + .15*math.sin(t*.4)) for hz in chord)/3
                beat = math.exp(-((t%0.75)*14))*math.sin(2*math.pi*55*t)
                sparkle = math.sin(2*math.pi*chord[int(t*2)%3]*4*t)*math.exp(-((t%1.5)*5))
                buf.append(int(32767*fade*(.04*pad+.035*beat+.012*sparkle)))
            f.writeframes(buf.tobytes())

def prop(parent, name, value):
    ET.SubElement(parent, 'property', name=name).text = str(value)

def project():
    m = ET.Element('mlt', producer='tractor', version='7.32.0')
    ET.SubElement(m, 'profile', description='HD 1080p24', width='1920', height='1080', frame_rate_num='24', frame_rate_den='1', progressive='1', sample_aspect_num='1', sample_aspect_den='1', display_aspect_num='16', display_aspect_den='9', colorspace='709')
    p = ET.SubElement(m,'producer', id='black')
    prop(p,'resource','0'); prop(p,'mlt_service','color'); prop(p,'mlt_image_format','rgba')
    bg=ET.SubElement(m,'playlist',id='background'); ET.SubElement(bg,'entry',producer='black', **{'in':'0','out':'2159'})
    for i,s in enumerate(SCENES):
        p=ET.SubElement(m,'chain',id=f'clip{i}',out=str(s['duration']*FPS-1))
        prop(p,'resource',f'assets/{i:02}.mp4'); prop(p,'mlt_service','avformat'); prop(p,'shotcut:producer',1)
        prop(p,'shotcut:caption',s['sub'])
    pl=ET.SubElement(m,'playlist',id='video')
    prop(pl,'shotcut:name','V1 · Make Room to Build')
    for i,s in enumerate(SCENES):
        ET.SubElement(pl,'entry',producer=f'clip{i}', **{'in':'0','out':str(s['duration']*FPS-1)})
    tr=ET.SubElement(m,'tractor',id='tractor', **{'shotcut':'1','in':'0','out':'2159'})
    prop(tr,'shotcut:name','Timeline'); prop(tr,'shotcut:projectAudioChannels',2)
    ET.SubElement(tr,'track',producer='background'); ET.SubElement(tr,'track',producer='video')
    mix=ET.SubElement(tr,'transition', **{'in':'0','out':'2159'})
    for name,value in [('mlt_service','mix'),('a_track',0),('b_track',1),('always_active',1),('sum',1)]: prop(mix,name,value)
    ET.indent(m)
    ET.ElementTree(m).write(OUT/'NitroHub.mlt',encoding='utf-8',xml_declaration=True)

def main():
    assert sum(s['duration'] for s in SCENES)==90
    score()
    offset=0
    for i,s in enumerate(SCENES):
        dst=ASSETS/f'{i:02}.mp4'
        duration=s['duration']
        voice=ASSETS/f'{i:02}-voice.wav'
        voice_length=float(probe(voice)['format']['duration'])
        speed=max(1,voice_length/(duration-.7))
        # Gentle motion preserves screen content; highlight overlays do not claim a changed UI state.
        zoom=f"scale=2048:1152,zoompan=z='1+0.025*on/{duration*FPS}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=24"
        vf=zoom+f',fade=t=in:st=0:d=0.25,fade=t=out:st={duration-.3}:d=0.3'
        if i in (2,4,5,7):
            x,y,w,h={2:(847,570,100,115),4:(894,255,238,240),5:(1090,342,530,80),7:(1000,776,600,80)}[i]
            vf+=f",drawbox=x={x}:y={y}:w={w}:h={h}:color=0x78dbed@0.85:t=3:enable='between(t,2,3)+between(t,4,4.6)'"
        audio=f'[1:a]atempo={speed:.5f},adelay=250|250,apad,atrim=duration={duration},volume=1.25[v];[2:a]volume=0.65[m];[v][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]'
        run([BIN/'ffmpeg.exe','-y','-hide_banner','-loglevel','error','-loop','1','-framerate',FPS,'-i',ASSETS/f'{i:02}.png','-i',voice,'-ss',offset,'-i',ASSETS/'score.wav','-vf',vf,'-filter_complex',audio,'-map','0:v','-map','[a]','-t',duration,'-r',FPS,'-c:v','libx264','-preset','fast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-ar','48000','-ac','2',dst])
        assert abs(float(probe(dst)['format']['duration'])-duration)<.1
        print(f'Rendered scene {i+1}/10',flush=True)
        offset+=duration
    project()
    print('Shotcut timeline ready.',flush=True)

if __name__=='__main__': main()
