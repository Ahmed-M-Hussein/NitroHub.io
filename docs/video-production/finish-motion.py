"""Package animated scene clips as a Shotcut project and export through its MLT engine."""
import importlib.util
import json
from pathlib import Path
import subprocess

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'output/nitrohub-motion'
BIN=ROOT/'.video-tools/Shotcut'
spec=importlib.util.spec_from_file_location('film',Path(__file__).with_name('render-film.py'))
film=importlib.util.module_from_spec(spec);spec.loader.exec_module(film)
film.OUT=OUT
for i,s in enumerate(film.SCENES):
    dst=OUT/f'assets/{i:02}.mp4'
    film.run([BIN/'ffmpeg.exe','-y','-hide_banner','-loglevel','error','-i',OUT/f'assets/{i:02}-silent.mp4','-i',ROOT/f'output/nitrohub-film/assets/{i:02}.mp4','-map','0:v:0','-map','1:a:0','-c','copy','-t',s['duration'],dst])
    info=film.probe(dst)
    assert abs(float(info['format']['duration'])-s['duration'])<.1
film.project()
(OUT/'scenes.json').write_text(json.dumps(film.SCENES,indent=2),encoding='utf-8')
print('Editable Shotcut motion project ready. Exporting...',flush=True)
with (OUT/'export.log').open('w') as log:
    subprocess.run([str(BIN/'melt.exe'),'NitroHub.mlt','-consumer','avformat:NitroHub-Motion-90s.mp4','vcodec=libx264','crf=18','preset=fast','acodec=aac','ab=192k','pix_fmt=yuv420p','movflags=+faststart','real_time=-4','threads=4'],cwd=OUT,stdout=log,stderr=log,check=True)
info=film.probe(OUT/'NitroHub-Motion-90s.mp4')
assert abs(float(info['format']['duration'])-90)<.05
video=next(s for s in info['streams'] if s['codec_type']=='video')
assert video['width']==1920 and video['height']==1080
(OUT/'validation.json').write_text(json.dumps(info,indent=2),encoding='utf-8')
film.run([BIN/'ffmpeg.exe','-v','error','-i',OUT/'NitroHub-Motion-90s.mp4','-f','null','NUL'])
film.run([BIN/'ffmpeg.exe','-y','-hide_banner','-loglevel','error','-ss','3','-i',OUT/'NitroHub-Motion-90s.mp4','-vf','fps=1/9,scale=480:270,tile=5x2','-frames:v','1',OUT/'contact-sheet.jpg'])
print('Export verified: 90 seconds, 1080p, 10 animated scenes.',flush=True)
