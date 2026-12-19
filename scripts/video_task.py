"""Download public posts only. Keep provider keys and browser cookies out of the worker."""
import json, os, re, subprocess, sys, tempfile, shutil
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "out"
sys.path[:0] = [str(CACHE / "asr"), str(CACHE / "media")]


def identify(url):
    u = urlsplit(url)
    if u.scheme != 'https' or u.query or u.fragment:
        raise ValueError('URL no permitida')
    for host, pattern, platform in [
        ('www.instagram.com', r'/(?:reels?|p)/([A-Za-z0-9_-]{5,32})/?', 'Instagram'),
        ('www.tiktok.com', r'/@[\w.-]+/video/(\d{10,24})/?', 'TikTok')
    ]:
        match = re.fullmatch(pattern, u.path)
        if u.netloc == host and match:
            return platform + '-' + match[1]
    raise ValueError('Se necesita una publicación individual de TikTok o Instagram')


def probe(path):
    info = json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(path)]))
    video = next(s for s in info['streams'] if s['codec_type']=='video')
    audio = next(s for s in info['streams'] if s['codec_type']=='audio')
    if min(float(s['duration']) for s in (audio,video)) <= 0:
        raise ValueError('Audio o video vacío')
    return video


def stamp(seconds):
    mins, ms = divmod(round(seconds*1000),60000)
    return f'{mins//60:02}:{mins%60:02}:{ms//1000:02},{ms%1000:03}'


def transcribe(source, directory):
    from faster_whisper import WhisperModel
    model = WhisperModel(str(CACHE/'whisper-base'), device='cpu', compute_type='int8', cpu_threads=4)
    import numpy as np
    audio = subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(source),'-vn','-ac','1','-ar','16000','-f','f32le','pipe:1'])
    segments, info = model.transcribe(np.frombuffer(audio,dtype=np.float32), beam_size=5, condition_on_previous_text=False)
    rows = [(s.start,s.end,s.text.strip()) for s in segments if s.text.strip()]
    if not rows:
        raise ValueError('No se detectó voz')
    stem = source.stem
    (directory/(stem+'.txt')).write_text('\n'.join(f'[{stamp(a)[:8]}] {text}' for a,b,text in rows)+'\n',encoding='utf-8-sig')
    (directory/(stem+'.srt')).write_text(''.join(f'{n}\n{stamp(a)} --> {stamp(b)}\n{text}\n\n' for n,(a,b,text) in enumerate(rows,1)),encoding='utf-8-sig')
    print(stem,info.language,len(rows),flush=True)


def prepare(url):
    stem = identify(url)
    cache = CACHE/'verified'
    cache.mkdir(exist_ok=True)
    video = cache/(stem+'.mp4')
    with tempfile.TemporaryDirectory(dir=CACHE) as temp:
        tmp = Path(temp)
        if not video.exists():
            from yt_dlp import YoutubeDL
            with YoutubeDL({'noplaylist':True,'quiet':True,'outtmpl':str(tmp/'source.%(ext)s'),
                            'merge_output_format':'mp4','socket_timeout':30,'retries':2}) as client:
                client.download([url])
            source = next(tmp.glob('source.*'))
            converted = tmp/video.name
            subprocess.run(['ffmpeg','-nostdin','-v','error','-i',str(source),'-map','0:v:0','-map','0:a:0',
                            '-c:v','libx264','-threads','3','-preset','veryfast','-crf','18','-pix_fmt','yuv420p',
                            '-c:a','aac','-b:a','160k','-movflags','+faststart',str(converted)],check=True)
            probe(converted)
            converted.replace(video)
        probe(video)
        if not all(video.with_suffix(ext).exists() for ext in ('.txt','.srt')):
            transcribe(video,tmp)
            for ext in ('.txt','.srt'):
                (tmp/(stem+ext)).replace(video.with_suffix(ext))
    return [video.with_suffix(ext) for ext in ('.mp4','.txt','.srt')]


def deliver(url):
    files = prepare(url)
    destination = Path(r'C:\DEV\videos')
    destination.mkdir(exist_ok=True)
    for f in files:
        target = destination/f.name
        if target.exists():
            import filecmp
            if not filecmp.cmp(f,target,shallow=False):
                raise ValueError('Ya existe otro archivo con ese nombre')
        else:
            with f.open('rb') as src, target.open('xb') as dst:
                shutil.copyfileobj(src,dst)
        if not target.stat().st_size or target.stat().st_size != f.stat().st_size:
            raise ValueError('Archivo incompleto')
    probe(destination/files[0].name)
    print(json.dumps([str(destination/f.name) for f in files]))


if __name__=='__main__':
    deliver(sys.argv[1])
