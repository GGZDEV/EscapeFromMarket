from test import *
# tout droit vers chaque sortie, sans esquiver : qui se fait attraper ?
SIM="""(boost)=>{const out=[];for(const [x,w] of [[-48,6],[-24,10],[0,16],[24,8],[48,12],[12,3]]){let grip=0,ko=0,ok=0,n=0,lost=0;for(let k=0;k<8;k++){__g.start();for(let i=0;i<200;i++)__g.update(1/60);const s=__g.s,m=s.me;s.carts.forEach(c=>{if(c!==m)c.out=c.done=true});for(let i=0;i<24;i++){const it=__g.spawnItem(i%18,m.x,m.z);__g.grab(m,it)}const o=(k-3.5)/3.5*(w/2-1.2);m.x=x+o;m.z=50;m.h=0;m.vx=0;m.vz=14;m.nos=1;let g=0;for(let i=0;i<700&&!m.out;i++){__g.input.steer=0;__g.input.gas=1;__g.input.boost=boost;__g.update(1/60);if(i%2)__g.crowdStep(1/30);if(m.grip)g=1}n++;grip+=g;ok+=m.out;ko+=s.crowd.guards.some(q=>q.mode==='ko');lost+=24-m.items.length}out.push('x'+x+' l'+w+' sorti '+ok+'/'+n+' agrippé '+grip+' renversé '+ko+' perdus '+(lost/n).toFixed(1))}return out.join('\\n')}"""
def f(pg):
    for b in(False,True): print('turbo',b); print(pg.evaluate(SIM,b))
run(f)
print('TEL'); run(f,844,390,has_touch=True,is_mobile=True)
