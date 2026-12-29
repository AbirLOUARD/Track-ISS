"""Create a single portable page from the adjacent sources."""
from pathlib import Path
from base64 import b64encode
import re
root=Path(__file__).resolve().parent
def read(path):
    return (root/path).read_text(encoding='utf8')
def url(path):
    mime='font/ttf' if path.endswith('.ttf') else 'image/webp'
    return 'data:'+mime+';base64,'+b64encode((root/path).read_bytes()).decode()
def build():
    css=re.sub(r'assets/[a-zA-Z]+\.(?:ttf|webp)',lambda m:url(m[0]),read('style.css'))
    html=read('index.html').replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
    def script(m):
        source=read(m[1])
        if m[1]=='app.js':
            images=[url(f'assets/{i}.webp') for i in range(7)]
            source='const photos='+str(images)+';\n'+source.replace('assets/${i}.webp','${photos[i]}')
        return '<script>'+source.replace('</script','<\\/script')+'</script>'
    html=re.sub(r'<script src="([^"]+)"></script>',script,html)
    return html+'\n<!--\n'+read('assets/three-LICENSE.txt')+'\n'+read('assets/OFL.txt')+'\n-->'
if __name__=='__main__':
    (root/'Track-ISS.html').write_text(build(),encoding='utf8')
