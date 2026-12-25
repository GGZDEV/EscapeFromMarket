from test import *
def f(pg):
    pg.wait_for_timeout(400); shot(pg,'u_menu')
    print('demi-tour',pg.evaluate("""()=>{__g.start();for(let i=0;i<200;i++)__g.update(1/60);const m=__g.s.me,r=[];for(const v of [0,6,15]){m.x=0;m.z=30;m.vx=0;m.vz=v;m.h=0;m.stun=0;let a=0,p=m.h,n=0;while(Math.abs(a)<3.14&&n<400){m.x=0;m.z=30;m.stun=0;__g.input.steer=1;__g.input.gas=v?1:0;__g.update(1/60);let d=m.h-p;d=Math.atan2(Math.sin(d),Math.cos(d));a+=d;p=m.h;n++}r.push(v+' m/s : '+(n/60).toFixed(2)+' s')}return r}"""))
    pg.evaluate("()=>{__g.start();for(let i=0;i<200;i++)__g.update(1/60)}")
    for k in('Space','KeyE','ShiftLeft'):
        pg.keyboard.down(k); print(k,pg.evaluate("()=>{const m=__g.s.me;m.nos=1;m.vz=14;m.air=0;m.boost=0;for(let i=0;i<4;i++)__g.frame(1/60);return ['saut',m.air>0,'dash',m.boost>0]}")); pg.keyboard.up(k)
        pg.evaluate("()=>{for(let i=0;i<90;i++)__g.frame(1/60)}")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); shot(pg,'u_end')
run(f,1366,768); run(lambda p:(p.wait_for_timeout(300),shot(p,'n1')),1920,1000); run(lambda p:(p.wait_for_timeout(300),shot(p,'p_menu')),390,780,has_touch=True,is_mobile=True)
