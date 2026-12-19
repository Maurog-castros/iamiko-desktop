"""Install video dependencies in the Desktop workspace without modifying user Python."""
import hashlib, subprocess, sys, urllib.request
from pathlib import Path

out=Path(__file__).resolve().parents[1]/'out'
for folder,package in [('media','yt-dlp==2026.12.12'),('asr','faster-whisper==1.2.1')]:
    subprocess.run([sys.executable,'-m','pip','install','--only-binary=:all:','--target',str(out/folder),package],check=True)
model=out/'whisper-base'
model.mkdir(exist_ok=True)
for filename,digest in {
    'config.json':'56A6D8110D311F19C8F0471E562832C7527F146B567275BFCA59FCF7C184DA9A',
    'model.bin':'D01C3014881C9C6F3133C182F3D2887EB6CA1C789A7538C5C007196857A0A6A9',
    'tokenizer.json':'FB7B63191E9BB045082C79FD742A3106A12C99513AB30DF4A0D47FA6CB6FD0AB',
    'vocabulary.txt':'34CE3FE1C5041027B3F8D42912270993F986DBC4BB34CF27F951E34A1E453913'
}.items():
    tmp=model/(filename+'.part')
    urllib.request.urlretrieve('https://huggingface.co/Systran/faster-whisper-base/resolve/main/'+filename,tmp)
    with tmp.open('rb') as handle:
        if hashlib.file_digest(handle,'sha256').hexdigest().upper()!=digest:
            raise ValueError('Unexpected model file: '+filename)
    tmp.replace(model/filename)
