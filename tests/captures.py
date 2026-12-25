from test import *
def f(pg):
    pg.wait_for_timeout(500); shot(pg,'u_menu')
    pg.evaluate("()=>{__g.start();for(let i=0;i<200;i++)__g.frame(1/60);const m=__g.s.me;for(let i=0;i<30;i++){const it=__g.spawnItem(i%22,m.x,m.z);__g.grab(m,it)}for(let i=0;i<2;i++)__g.s.carts.forEach(c=>{if(c.ai)c.nerve=.1});__g.dropLux();const r=__g.rares[0];m.x=r.x;m.z=r.z+13;m.h=3.14;__g.s.cam.h=3.14;__g.set({time:150});for(let i=0;i<8;i++)__g.frame(1/60);}")
    print(pg.evaluate("()=>{const m=__g.s.me,r=__g.rares[0];for(let i=0;i<560;i++){m.x=r.x;m.z=Math.min(80,r.z+9);m.vx=m.vz=0;m.h=3.14;m.stun=0;__g.frame(1/60)}return [r.st,r.x,r.z,__g.s.crowd.p.filter(p=>p.s=='rush').length,__g.s.crowd.p.filter(p=>p.there).length]}")); shot(pg,'u_mob')
    print(pg.evaluate("()=>{const m=__g.s.me;m.x=2;m.z=60;m.h=0;__g.s.cam.h=0;m.vx=0;m.vz=8;for(let i=0;i<70;i++){__g.frame(1/60)}return [m.z,m.grip,__g.s.crowd.guards.map(g=>g.mode+Math.round(g.x)+','+Math.round(g.z))]}")); shot(pg,'u_gate')
    print(pg.evaluate("()=>{const m=__g.s.me;for(let i=0;i<120&&!m.grip;i++){m.vx=0;m.vz=2;m.x=2;m.z=Math.min(m.z,76);__g.frame(1/60)}for(let i=0;i<50;i++)__g.frame(1/60);return [m.x,m.z,m.grip,m.items.length]}")); shot(pg,'u_grip')
    print(pg.evaluate("()=>{const m=__g.s.me;m.vz=14;m.vx=0;m.h=0;for(let i=0;i<200&&!m.out;i++){m.vz=12;m.vx=0;m.h=0;__g.frame(1/60)}for(let i=0;i<55;i++)__g.frame(1/60);return [m.x,m.z,m.out,__g.s.state]}")); shot(pg,'u_out')
    print(pg.evaluate("()=>{for(let i=0;i<200&&__g.s.state!='end';i++)__g.frame(1/60);return [__g.s.state,__g.s.result]}")); pg.wait_for_timeout(900); shot(pg,'u_end')

def m(pg,n):
    pg.wait_for_timeout(500); shot(pg,n+'_menu')
    pg.evaluate("()=>{__g.start();for(let i=0;i<200;i++)__g.frame(1/60);const m=__g.s.me;for(let i=0;i<30;i++){const it=__g.spawnItem(i%22,m.x,m.z);__g.grab(m,it)}__g.s.carts.forEach(c=>{if(c.ai)c.nerve=.1});__g.dropLux();const r=__g.rares[0];for(let i=0;i<500;i++){m.x=r.x;m.z=Math.min(80,r.z+9);m.vx=m.vz=0;m.h=3.14;m.stun=0;__g.s.cam.h=3.14;__g.frame(1/60)}__g.mayhem(100,'Mamie renversée',1.3);for(let i=0;i<14;i++)__g.frame(1/60)}"); shot(pg,n+'_play')
    pg.evaluate("()=>{const m=__g.s.me;m.x=2;m.z=68;m.h=0;__g.s.cam.h=0;for(let i=0;i<150&&!m.grip;i++){m.vx=0;m.vz=1.5;__g.frame(1/60)}for(let i=0;i<20;i++)__g.frame(1/60);__g.set({state:'play'})}"); shot(pg,n+'_grip')
import sys
if len(sys.argv)<2: run(f,1366,768)
if len(sys.argv)==3: run(lambda p:m(p,'p'),390,780,has_touch=True,is_mobile=True); run(lambda p:m(p,'l'),844,390,has_touch=True,is_mobile=True)
