import { test } from 'vitest';
import assert from 'node:assert/strict';
import {configFor,EXPERIMENT,PRESETS} from '../../module/services/duel-lab/config.mjs';
import {createDuel,resolveExchange,resolveOpposed,momentumStep,concede,interrupt,recordOutcome} from '../../module/services/duel-lab/engine.mjs';
import {DuelSession} from '../../module/services/duel-lab/session.mjs';
const fighter=(id,over={})=>({id,luc:6,maxLuc:6,initiative:10,...over});
const make=(opts={})=>createDuel({config:configFor('classico',{...EXPERIMENT,...opts.policy},{...opts.config}),fighters:{A:fighter('a',opts.A),B:fighter('b',opts.B)},context:'Treino'});
const q=(posture='Técnica',bet=0,competence=5,modifier=0)=>({posture,bet,competence,modifier,approach:'Esgrima'});
const step=(s,A=q(),B=q(),a=[6,6],b=[5,5],collapseDice={})=>resolveExchange(s,{A,B},{A:a,B:b,collapseDice});
test('presets candidatos; políticas explícitas e personalização',()=>{
 assert.deepEqual(Object.values(PRESETS).map(p=>[p.threshold,p.maxRounds]),[[4,3],[6,5],[8,7],[10,10]]);
 assert.throws(()=>configFor('classico',{}),/Política/);assert.throws(()=>make({config:{threshold:0}}));assert.equal(make({config:{threshold:9,maxRounds:2}}).config.threshold,9);
});
test('escolhas, contra-postura e aposta modificam total; LUC debitada uma vez',()=>{
 const s=make();const t=step(s,q('Agressiva',1),q('Técnica',2),[5,5],[5,5]);const r=t.history[0];assert.equal(r.rolls.A.total,19);assert.equal(r.rolls.B.total,20);assert.equal(t.fighters.A.luc,5);assert.equal(t.fighters.B.luc,4);assert.equal(t.momentum,-2);assert.equal(s.fighters.A.luc,6);assert.equal(s.history.length,0);
});
test('as três relações circulares e efeitos simétricos',()=>{
 for(const [a,b] of [['Agressiva','Técnica'],['Técnica','Defensiva'],['Defensiva','Agressiva']]){const r=step(make(),q(a),q(b),[5,5],[5,5]).history[0];assert.equal(r.rolls.A.breakdown.counter,2);assert.equal(r.rolls.B.breakdown.counter,0);}
 const c=make().config,op={winner:'A',margin:4,automatic:false};assert.equal(momentumStep(c,op,{A:q('Agressiva'),B:q('Agressiva')}),4);assert.equal(momentumStep(c,op,{A:q('Defensiva'),B:q('Defensiva')}),1);
});
test('críticos vencem totais, margem mínima, ponto extra após piso',()=>{
 let s=step(make(),q('Defensiva',0,0),q('Defensiva',0,50),[10,9],[6,6]);assert.equal(s.momentum,2);assert.equal(s.history[0].opposed.margin,1);
 s=step(make(),q(),q(),[6,6],[1,2]);assert.equal(s.momentum,4);
 s=step(make({policy:{criticalBonus:'successOnly'}}),q(),q(),[6,6],[1,2]);assert.equal(s.momentum,3);
});
test('dois críticos iguais empatam nas trocas comuns, mesmo com iniciativa',()=>{
 for(const d of [[10,10],[1,1]]){const t=step(make({A:{initiative:30}}),q(),q(),d,d);assert.equal(t.momentum,0);assert.equal(t.history[0].opposed.winner,null);}
});
test('iniciativa só desempata resultados comuns e empate de iniciativa preserva empate',()=>{
 let t=step(make({A:{initiative:20}}),q(),q(),[5,5],[5,5]);assert.equal(t.momentum,1);assert.equal(t.history[0].opposed.margin,1);
 t=step(make(),q(),q(),[5,5],[5,5]);assert.equal(t.momentum,0);
 t=step(make({A:{initiative:20}}),q(),q(),[5,5],[5,6]);assert.equal(t.momentum,-1);
});
test('momentum compartilhado permite reversão e vitória por limite',()=>{
 let s=make({config:{maxRounds:3}});s=step(s,q(),q(),[6,6],[5,5]);assert.equal(s.momentum,1);s=step(s,q(),q(),[4,4],[8,8]);assert.equal(s.momentum,-2);s=step(s,q(),q(),[5,5],[5,5]);assert.equal(s.status,'won');assert.equal(s.winner,'B');assert.equal(s.reason,'limite');
});
test('vitória antecipada com saturação da escala, sem rolagem final',()=>{
 const t=step(make({config:{threshold:2}}),q('Agressiva'),q('Agressiva'),[9,9],[2,3]);assert.equal(t.momentum,2);assert.equal(t.status,'won');assert.equal(t.regularRounds,1);assert.throws(()=>step(t),/encerrado/);
 const u=recordOutcome(t,'A','Desarme');assert.equal(u.outcome,'Desarme');assert.throws(()=>recordOutcome(t,'B','Não'),/autoridade/);assert.throws(()=>recordOutcome(u,'A','Outro'),/autoridade/);
});
test('desempate final: críticos iguais usam iniciativa; iniciativa igual repete',()=>{
 let s=step(make({config:{maxRounds:1},A:{initiative:11}}),q(),q(),[10,10],[10,10]);assert.equal(s.status,'active');s=step(s,q(),q(),[1,1],[1,1]);assert.equal(s.winner,'A');assert.equal(s.tiebreakRounds,1);assert.equal(s.momentum,0);
 s=step(make({config:{maxRounds:1}}),q(),q(),[5,5],[5,5]);s=step(s,q(),q(),[10,10],[10,10]);assert.equal(s.status,'active');s=step(s,q(),q(),[7,7],[5,5]);assert.equal(s.winner,'A');assert.equal(s.tiebreakRounds,2);
});
test('aflição entra somente na próxima troca; aposta sem saldo é bloqueada',()=>{
 let s=step(make({A:{luc:1}}),q('Técnica',1),q(),[5,5],[6,6],{A:1});assert.equal(s.fighters.A.luc,2);assert.equal(s.fighters.A.afflicted,true);assert.equal(s.history[0].rolls.A.breakdown.affliction,0);
 s=step(s,q(),q(),[5,5],[5,5]);assert.equal(s.history[1].rolls.A.breakdown.affliction,-2);
 assert.throws(()=>step(make({A:{luc:1}}),q('Técnica',2)),/insuficiente/);
});
test('virtude remove Aflito na política experimental e bônus não acumula; aposta não é gratuita',()=>{
 let s=step(make({A:{luc:1,afflicted:true}}),q('Técnica',1),q(),[5,5],[5,5],{A:20});assert.equal(s.fighters.A.virtue,true);assert.equal(s.fighters.A.afflicted,false);assert.equal(s.fighters.A.luc,0);
 s=step(s,q(),q(),[5,5],[5,5]);assert.equal(s.history[1].rolls.A.breakdown.virtue,1);assert.throws(()=>step(s,q('Técnica',1)),/insuficiente/);
});
test('perseverança continua em zero sem teste por permanecer em zero',()=>{
 let s=step(make({A:{luc:1}}),q('Técnica',1),q(),[5,5],[6,6],{A:12});assert.equal(s.fighters.A.luc,0);assert.equal(s.status,'active');s=step(s);assert.deepEqual(s.history[1].collapse,{});
});
test('colapso unilateral e simultâneo sem vitória prévia',()=>{
 let s=step(make({A:{luc:1,afflicted:true}}),q('Técnica',1),q(),[5,5],[5,5],{A:2});assert.equal(s.winner,'B');assert.equal(s.reason,'colapso');assert.equal(s.fighters.A.luc,6);
 s=step(make({A:{luc:1,afflicted:true},B:{luc:1,afflicted:true}}),q('Técnica',1),q('Técnica',1),[5,5],[5,5],{A:1,B:1});assert.equal(s.status,'inconclusive');assert.equal(s.winner,null);
});
test('vitória antes de colapso ainda obriga teste; política alternativa inverte prioridade',()=>{
 const opts={A:{luc:1,afflicted:true},config:{threshold:1}};
 let s=step(make(opts),q('Técnica',1),q(),[9,9],[5,5],{A:1});assert.equal(s.winner,'A');assert.equal(s.fighters.A.collapsed,true);
 s=step(make({...opts,policy:{collapsePrecedence:'collapseFirst'}}),q('Técnica',1),q(),[9,9],[5,5],{A:1});assert.equal(s.winner,'B');
 assert.throws(()=>step(make(opts),q('Técnica',1),q(),[9,9],[5,5]),/Colapso/);
});
test('desistência e interrupção não fazem ataque final',()=>{
 assert.equal(concede(make(),'A').winner,'B');const s=interrupt(make(),'Terceiro entrou');assert.equal(s.status,'interrupted');assert.equal(s.winner,null);assert.throws(()=>recordOutcome(s,'A','Fim'));
});
test('rejeita VT, Forçar o Limite, dado inválido, figurante e teste de colapso espúrio',()=>{
 for(const prop of ['vt','forceLimit','extraAttack'])assert.throws(()=>step(make(),{...q(),[prop]:true}),/proibido/);
 assert.throws(()=>step(make(),q(),q(),[11,1]));assert.throws(()=>make({A:{kind:'figurante'}}),/figurante/);assert.throws(()=>step(make(),q(),q(),[5,5],[5,5],{A:20}),/não solicitado/);
});
test('sessão mantém escolhas secretas, trava duplicatas e rejeita revisão antiga',()=>{
 const rng=[6,6,5,5];const s=new DuelSession(make(),()=>rng.shift());const a=s.submit('A',q('Agressiva',1),0);assert.deepEqual(a.ready,{A:true,B:false});assert.equal(a.history.length,0);assert.equal(a.fighters.A.luc,6);assert.equal(JSON.stringify(a).includes('Agressiva'),false);assert.throws(()=>s.submit('A',q(),0),/travada/);
 const b=s.submit('B',q('Defensiva'),0);assert.equal(b.history.length,1);assert.equal(b.fighters.A.luc,5);assert.equal(b.revision,1);assert.throws(()=>s.submit('B',q(),0),/desatualizada/);
});
test('sessão limpa escolhas se resolução falhar; sem débito parcial',()=>{
 const s=new DuelSession(make(),()=>0);s.submit('A',q('Técnica',1),0);assert.throws(()=>s.submit('B',q(),0));assert.deepEqual(s.snapshot().ready,{A:false,B:false});assert.equal(s.snapshot().fighters.A.luc,6);assert.equal(s.snapshot().revision,0);
});
test('competência muda entre trocas e modificador pertinente é contabilizado',()=>{
 let s=step(make(),q('Técnica',0,2,1),q(),[5,5],[5,5]);s=step(s,{...q('Técnica',0,6,2),approach:'Canalização'},q(),[5,5],[5,5]);assert.equal(s.history[1].rolls.A.breakdown.competence,6);assert.equal(s.history[1].rolls.A.breakdown.modifier,2);
});
test('enumeração exata de 10.000 resultados iguais com iniciativa distinta',()=>{
 let A=0,B=0,tie=0;for(let a=1;a<=10;a++)for(let b=1;b<=10;b++)for(let c=1;c<=10;c++)for(let d=1;d<=10;d++){
 const r=resolveOpposed({A:{natural:a+b,total:a+b},B:{natural:c+d,total:c+d},initiativeWinner:'A'});if(r.winner==='A')A++;else if(r.winner==='B')B++;else tie++;}
 assert.deepEqual([A,B,tie],[5321,4661,18]);
});
