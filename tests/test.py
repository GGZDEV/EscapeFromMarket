import os, sys, json, functools, threading, http.server, time
from playwright.sync_api import sync_playwright
os.makedirs('captures',exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',8123),functools.partial(H,directory='site')); threading.Thread(target=s.serve_forever,daemon=True).start()
def cdn(r):
    p=r.request.url.split('three@0.170.0/')[1]; r.fulfill(path='node_modules/three/'+p,content_type='text/javascript',headers={'access-control-allow-origin':'*'})
F=lambda fam,w,st,f:"@font-face{font-family:'%s';font-weight:%s;font-style:%s;src:url(https://fonts.gstatic.com/%s)}"%(fam,w,st,f)
CSS=F('Sofia Sans Extra Condensed',900,'italic','sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-900-italic.woff2')+''.join(F('Sofia Sans Condensed',w,'normal',f'sofia-sans-condensed/files/sofia-sans-condensed-latin-{w}-normal.woff2') for w in(600,800))+F('Libre Barcode 39',400,'normal','libre-barcode-39/files/libre-barcode-39-latin-400-normal.woff2')
def run(fn,w=1280,h=760,**k):
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=b.new_page(viewport={'width':w,'height':h},**k); pg.set_default_timeout(150000)
        pg.on('console',lambda m:print('LOG',m.type,m.text[:900]) if m.type in('error','warning') and 'GPU stall' not in m.text else None); pg.on('pageerror',lambda e:print('ERR',e.message,(e.stack or '')[:500]))
        pg.route('**/cdn.jsdelivr.net/**',cdn)
        pg.route('**/fonts.googleapis.com/**',lambda r:r.fulfill(body=CSS,content_type='text/css'))
        pg.route('**/fonts.gstatic.com/**',lambda r:r.fulfill(path='node_modules/@fontsource/'+r.request.url.split('gstatic.com/')[1],headers={'access-control-allow-origin':'*'}))
        t=time.time(); pg.goto('http://127.0.0.1:8123/'); pg.wait_for_function('window.__g',timeout=120000); pg.evaluate('__g.stop()'); print('ready',round(time.time()-t,1)); fn(pg); b.close()
def shot(pg,n): pg.evaluate('new Promise(r=>requestAnimationFrame(()=>{__g.render();r()}))'); pg.screenshot(path=f'captures/{n}.png')
