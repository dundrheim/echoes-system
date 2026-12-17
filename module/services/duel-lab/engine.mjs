import {validateConfig} from './config.mjs';
const sides=['A','B']; const other=s=>s==='A'?'B':'A';
export const beats={Agressiva:'Técnica',Técnica:'Defensiva',Defensiva:'Agressiva'};
const postureMod={Agressiva:1,Defensiva:-1,Técnica:0};
const clone=x=>structuredClone(x);
function integer(n,min,max,label){if(!Number.isSafeInteger(n)||n<min||n>max)throw new Error(`${label} inválido`);return n;}
function dice(d,n){if(!Array.isArray(d)||d.length!==2)throw new Error('Esperados dois dados');return d.reduce((s,v)=>s+integer(v,1,n,'Dado'),0);}
export function rank(n){return n>=19?2:n<=3?0:1;}
function signSide(n){return n>0?'A':n<0?'B':null;}
function priority(s){return signSide(s.fighters.A.initiative-s.fighters.B.initiative);}
function active(s){if(s.status!=='active')throw new Error('Duelo encerrado');}
function validSide(k){if(!sides.includes(k))throw new Error('Lado inválido');}
function fighter(f){
  if(!f||typeof f.id!=='string'||!f.id.trim())throw new Error('Identidade inválida');
  if(f.kind==='figurante')throw new Error('Quebra de Moral exige adaptação do mestre; figurante não suportado pelo motor');
  const maxLuc=integer(f.maxLuc,1,Number.MAX_SAFE_INTEGER,'LUC máxima');
  return {id:f.id, name:String(f.name??f.id), luc:integer(f.luc,0,maxLuc,'LUC'),maxLuc,
    initiative:integer(f.initiative,-100000,100000,'Iniciativa'), afflicted:!!f.afflicted,
    virtue:!!f.virtue, duelVirtue:!!f.virtue, collapsed:false};
}
export function createDuel({config,fighters,context=''}){
  const c=validateConfig(config),A=fighter(fighters.A),B=fighter(fighters.B);
  if(A.id===B.id)throw new Error('Duelistas devem ser distintos');
  return {schema:1,config:c,context:String(context),fighters:{A,B},momentum:0,regularRounds:0,tiebreakRounds:0,revision:0,status:'active',winner:null,reason:null,outcome:null,history:[]};
}
export function validateChoice(s,side,c){
  active(s);validSide(side); if(!c||!Object.hasOwn(beats,c.posture))throw new Error('Postura inválida');
  integer(c.bet,0,2,'Aposta');if(c.bet>s.fighters[side].luc)throw new Error('LUC insuficiente');
  integer(c.competence,-10000,10000,'Competência');integer(c.modifier??0,-10000,10000,'Modificador');
  if(typeof c.approach!=='string'||!c.approach.trim())throw new Error('Abordagem obrigatória');
  if(c.vt||c.forceLimit||c.extraAttack)throw new Error('Recurso proibido em Duelo');
  return {posture:c.posture,bet:c.bet,competence:c.competence,modifier:c.modifier??0,approach:c.approach};
}
export function resolveOpposed({A,B,initiativeWinner=null,final=false}){
  const ra=rank(A.natural),rb=rank(B.natural),delta=A.total-B.total;
  if(ra!==rb){const winner=ra>rb?'A':'B';return {winner,margin:Math.max(1,winner==='A'?delta:-delta),automatic:true,successCritical:Math.max(ra,rb)===2};}
  if(ra!==1){return {winner:final?initiativeWinner:null,margin:final&&initiativeWinner?1:0,automatic:false,successCritical:false};}
  const winner=signSide(delta)||initiativeWinner;
  return {winner,margin:winner?Math.max(1,Math.abs(delta)):0,automatic:false,successCritical:false};
}
export function momentumStep(c,op,choices){
  if(!op.winner)return 0;
  const m=op.margin,base=c.progression==='fixed'?1:c.progression==='wide'?1+Number(m>3)+Number(m>6):1+Number(m>2)+Number(m>4);
  const mod=c.postureMomentum==='symmetric'?postureMod[choices.A.posture]+postureMod[choices.B.posture]:postureMod[choices[op.winner].posture];
  const extra=Number(op.automatic&&(c.criticalBonus==='allAutomatic'||op.successCritical));
  return (op.winner==='A'?1:-1)*(Math.max(1,base+mod)+extra);
}
function collapse(f,c,roll){
  integer(roll,1,20,'d20 Colapso');
  if(roll<=11){if(f.afflicted){f.collapsed=true;f.luc=f.maxLuc;return 'colapso';}f.afflicted=true;f.luc=Math.min(2,f.maxLuc);return 'aflição';}
  if(roll===20){f.duelVirtue=true;if(c.virtuePolicy==='generalPlusOne'){f.virtue=true;f.afflicted=false;}return 'virtude';}
  return 'perseverança';
}
function close(s,w,reason){s.status=w?'won':'inconclusive';s.winner=w;s.reason=reason;}
// Função pura: dados fornecidos pelo chamador confiável, estado de entrada não mutado.
// collapseDice exigido exatamente quando aposta positiva zera LUC; teste simultâneo.
export function resolveExchange(state,choices,rolls){
  active(state);const s=clone(state),c=s.config;
  const ch=Object.fromEntries(sides.map(k=>[k,validateChoice(s,k,choices[k])]));
  const final=s.regularRounds>=c.maxRounds;
  if(final&&s.momentum!==0)throw new Error('Estado de desempate inválido');
  const rec={type:'exchange',final,choices:ch,rolls:{},collapse:{},momentumBefore:s.momentum};
  for(const k of sides){const f=s.fighters[k],q=ch[k];const natural=dice(rolls[k],10);
    const breakdown={competence:q.competence,modifier:q.modifier,bet:2*q.bet,posture:q.posture==='Técnica'?1:0,counter:beats[q.posture]===ch[other(k)].posture?2:0,affliction:f.afflicted?-2:0,virtue:f.duelVirtue?1:0};
    const total=natural+Object.values(breakdown).reduce((a,b)=>a+b,0);
    rec.rolls[k]={dice:[...rolls[k]],natural,total,breakdown};f.luc-=q.bet;
  }
  const op=resolveOpposed({...rec.rolls,initiativeWinner:priority(s),final});rec.opposed=op;
  let provisional=null,reason=null;
  if(final){s.tiebreakRounds++;if(op.winner){provisional=op.winner;reason='desempate';}rec.step=0;}
  else {s.regularRounds++;rec.step=momentumStep(c,op,ch);s.momentum=Math.max(-c.threshold,Math.min(c.threshold,s.momentum+rec.step));
    if(Math.abs(s.momentum)===c.threshold){provisional=signSide(s.momentum);reason='extremo';}
    else if(s.regularRounds===c.maxRounds&&s.momentum!==0){provisional=signSide(s.momentum);reason='limite';}
  }
  rec.provisionalWinner=provisional;
  for(const k of sides){const f=s.fighters[k];if(ch[k].bet>0&&f.luc===0){const roll=rolls.collapseDice?.[k];rec.collapse[k]={roll,result:collapse(f,c,roll)};}else if(rolls.collapseDice?.[k]!=null)throw new Error('Teste de Colapso não solicitado');}
  const dead=sides.filter(k=>s.fighters[k].collapsed);
  if(provisional&&c.collapsePrecedence==='victoryFirst')close(s,provisional,reason);
  else if(dead.length===2)close(s,null,'colapso-simultâneo');
  else if(dead.length===1)close(s,other(dead[0]),'colapso');
  else if(provisional)close(s,provisional,reason);
  rec.momentumAfter=s.momentum;rec.lucAfter={A:s.fighters.A.luc,B:s.fighters.B.luc};
  s.history.push(rec);s.revision++;return s;
}
export function concede(state,side){active(state);validSide(side);const s=clone(state);close(s,other(side),'desistência');s.history.push({type:'concede',side});s.revision++;return s;}
export function interrupt(state,reason){active(state);const s=clone(state);s.status='interrupted';s.reason='interferência';s.history.push({type:'interrupt',reason:String(reason??'')});s.revision++;return s;}
// Não modifica VIT, condições de morte ou inventário: arbitragem humana/integração explícita.
export function recordOutcome(state,side,text){validSide(side);if(state.status!=='won'||state.winner!==side||state.outcome!==null)throw new Error('Sem autoridade narrativa disponível');if(typeof text!=='string'||!text.trim())throw new Error('Desfecho vazio');const s=clone(state);s.outcome=text.trim();s.history.push({type:'outcome',side,text:s.outcome});s.revision++;return s;}
