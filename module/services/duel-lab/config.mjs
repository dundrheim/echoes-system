// Parâmetros candidatos. Nenhum preset é a regra oficial ou um padrão implícito.
export const PRESETS = Object.freeze(Object.fromEntries(Object.entries({
  relampago: { name:'Relâmpago', threshold:4, maxRounds:3 },
  classico: { name:'Clássico', threshold:6, maxRounds:5 },
  cinematografico: { name:'Cinematográfico', threshold:8, maxRounds:7 },
  epico: { name:'Épico', threshold:10, maxRounds:10 }
}).map(([k,v])=>[k,Object.freeze(v)])));
export const EXPERIMENT = Object.freeze({
  progression:'wide', criticalBonus:'allAutomatic',
  postureMomentum:'symmetric', momentumRollBonus:false,
  collapsePrecedence:'victoryFirst', virtuePolicy:'generalPlusOne',
  virtueStacks:false
});
export function configFor(preset, policies, overrides={}) {
  if (!Object.hasOwn(PRESETS,preset)) throw new Error('Preset desconhecido');
  return validateConfig({...PRESETS[preset],...overrides,...policies, experimental:true});
}
export function validateConfig(c) {
  if (!c || c.experimental!==true) throw new Error('Configuração do duelo inválida');
  for (const k of ['threshold','maxRounds']) if(!Number.isSafeInteger(c[k])||c[k]<1) throw new Error(`${k} inválido`);
  const allowed={progression:['wide','old','fixed'],criticalBonus:['allAutomatic','successOnly'],postureMomentum:['symmetric','winnerOnly'],collapsePrecedence:['victoryFirst','collapseFirst'],virtuePolicy:['generalPlusOne','duelOnlyPlusOne']};
  for(const [k,values] of Object.entries(allowed)) if(!values.includes(c[k])) throw new Error(`Política pendente: ${k}`);
  if(c.momentumRollBonus!==false||c.virtueStacks!==false) throw new Error('Este laboratório cobre apenas bônus não cumulativos e ausência de bônus por domínio; explicite a escolha');
  return {...c};
}
