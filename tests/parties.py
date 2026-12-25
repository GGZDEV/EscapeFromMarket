from test import *
# parties complètes : le joueur est piloté par l'IA des rivaux
SIM="""(n0)=>{const out=[];for(let g=0;g<n0;g++){__g.start();let n=0,grip=0,ev=[],own={},hun=0,st=0,mob=0,nb=0;while(__g.s.state!=='end'&&n<17500){if(n===200)__g.bot(true);__g.update(1/60);if(n>200&&n%2==0)__g.crowdStep(1/30);n++;const s=__g.s;if(s.me.grip)grip++;for(const c of s.carts)if(c.ai&&c!==s.me&&c.hunt>0&&c.prey===s.me)hun++;mob=Math.max(mob,s.crowd.p.filter(p=>p.s=='rush').length);
__g.rares.forEach((r,i)=>{const w=r.st==='cart'?r.c.name+(r.c.out?'*':''):r.st;if(own[i]!==w){own[i]=w;ev.push(Math.round(240-s.time)+'s '+r.name+'>'+w)}});for(const c of s.carts)if(c.out&&!c.lg){c.lg=1;ev.push(Math.round(240-s.time)+'s SORT '+c.name+' x'+Math.round(c.x)+' '+c.total+'€/'+c.items.length)}
if(n%60===0&&s.state==='play')for(const c of s.carts)if(!c.out){nb++;if(c.lp&&Math.hypot(c.x-c.lp[0],c.z-c.lp[1])<.5&&!c.stun)st++;c.lp=[c.x,c.z]}}
const s=__g.s;out.push('agrippé '+(grip/60).toFixed(0)+'s chassé '+(hun/60).toFixed(0)+'s bloqué '+st+'/'+nb+' ruée '+mob+' total '+s.result?.total+' | '+ev.join(', '))}return out.join('\\n')}"""
def f(pg): print(pg.evaluate(SIM,3))
run(f)
