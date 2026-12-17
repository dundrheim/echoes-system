import {resolveExchange,validateChoice,concede,interrupt,recordOutcome} from './engine.mjs';
// Coordenador em memória. Hospedar APENAS na autoridade confiável (GM/servidor).
// A camada de transporte deve autenticar usuários; actorId sozinho NÃO autentica.
export class DuelSession {
  #state;#pending={};#rollDie;
  constructor(state,rollDie){if(typeof rollDie!=='function')throw new Error('RNG confiável obrigatório');this.#state=structuredClone(state);this.#rollDie=rollDie;}
  snapshot(){return {...structuredClone(this.#state),ready:{A:!!this.#pending.A,B:!!this.#pending.B}};}
  #check(revision){if(revision!==this.#state.revision)throw new Error('Revisão desatualizada');}
  // O adaptador deve validar identidade, competência e modificadores antes desta chamada.
  submit(side,choice,revision){this.#check(revision);if(this.#pending[side])throw new Error('Escolha já travada');const normalized=validateChoice(this.#state,side,choice);this.#pending[side]=normalized;
    if(this.#pending.A&&this.#pending.B){try{const rolls={A:[this.#rollDie(10),this.#rollDie(10)],B:[this.#rollDie(10),this.#rollDie(10)],collapseDice:{}};for(const k of ['A','B'])if(this.#pending[k].bet>0&&this.#pending[k].bet===this.#state.fighters[k].luc)rolls.collapseDice[k]=this.#rollDie(20);
      this.#state=resolveExchange(this.#state,this.#pending,rolls);this.#pending={};}catch(e){this.#pending={};throw e;}}
    return this.snapshot();}
  concede(side,revision){this.#check(revision);this.#state=concede(this.#state,side);this.#pending={};return this.snapshot();}
  interrupt(reason,revision){this.#check(revision);this.#state=interrupt(this.#state,reason);this.#pending={};return this.snapshot();}
  outcome(side,text,revision){this.#check(revision);this.#state=recordOutcome(this.#state,side,text);return this.snapshot();}
}
