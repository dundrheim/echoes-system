/**
 * Echoes System v3.0 — Laboratório Matemático Isolado (M0.2)
 *
 * Execução local: `node docs/v3-evolution/math-lab.mjs`
 *
 * Compara o motor vigente v2.1 (2d6) contra o motor proposto v3.0 (2d10)
 * usando enumeração combinatória exata para probabilidades, dano com o arsenal
 * real (`packs-src/arsenal.json`), Determinação, Análise Tática e Trocas de Duelo,
 * além de simulação determinística (PRNG fixo) para duelos completos multi-troca.
 *
 * Isolado do código de produção — não modifica nenhum arquivo do sistema.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const ARSENAL_PATH = path.join(ROOT, "packs-src", "arsenal.json");

const arsenal = JSON.parse(fs.readFileSync(ARSENAL_PATH, "utf8"));

// ─── Utilitários de Distribuição Discreta Exata ───────────────────────────────

/** Retorna Map<valor, probabilidade> para NdS */
function exactDiceDist(count, sides) {
  let dist = new Map([[0, 1]]);
  for (let i = 0; i < count; i++) {
    const next = new Map();
    for (const [sum, prob] of dist) {
      const step = prob / sides;
      for (let face = 1; face <= sides; face++) {
        next.set(sum + face, (next.get(sum + face) || 0) + step);
      }
    }
    dist = next;
  }
  return dist;
}

/** Faz parse de fórmula simples "NdS" ou "NdS + K" (como no arsenal real) */
function parseSimpleDiceFormula(formula) {
  const m = String(formula).trim().match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
  if (!m) throw new Error(`Fórmula não suportada no lab: ${formula}`);
  const count = Number(m[1]);
  const sides = Number(m[2]);
  const sign = m[3] === "-" ? -1 : 1;
  const flat = m[4] ? sign * Number(m[4]) : 0;
  return { count, sides, flat };
}

function pct(x) {
  return `${(x * 100).toFixed(2)}%`;
}

function num(x) {
  return x.toFixed(2);
}

// ─── 1. Enumeração Exata dos Motores 2d6 (v2) vs 2d10 (v3) ───────────────────

function enumerate2d6Check(bonus, dc, { critBonusDice = 1 } = {}) {
  let pSuccess = 0;
  let pCritSuccess = 0;
  let pCritFail = 0;
  let expectedShiftsOnSuccess = 0;

  const bonusDist = exactDiceDist(critBonusDice, 6);

  for (let d1 = 1; d1 <= 6; d1++) {
    for (let d2 = 1; d2 <= 6; d2++) {
      const p = 1 / 36;
      const sum = d1 + d2;
      if (d1 === 1 && d2 === 1) {
        pCritFail += p;
        continue;
      }
      if (d1 === 6 && d2 === 6) {
        pCritSuccess += p;
        for (const [bVal, bp] of bonusDist) {
          const total = sum + bVal + bonus;
          if (total >= dc) {
            pSuccess += p * bp;
            expectedShiftsOnSuccess += p * bp * Math.max(0, total - dc);
          }
        }
        continue;
      }
      const total = sum + bonus;
      if (total >= dc) {
        pSuccess += p;
        expectedShiftsOnSuccess += p * Math.max(0, total - dc);
      }
    }
  }
  return {
    pSuccess,
    pCritSuccess,
    pCritFail,
    meanShiftsOnSuccess: pSuccess > 0 ? expectedShiftsOnSuccess / pSuccess : 0
  };
}

function enumerate2d10Check(bonus, dc) {
  let pSuccess = 0;
  let pCritSuccess = 0;
  let pCritFail = 0;
  let pAutoSuccessBelowDc = 0;
  let pAutoFailAboveDc = 0;
  let expectedShiftsOnSuccess = 0;

  for (let d1 = 1; d1 <= 10; d1++) {
    for (let d2 = 1; d2 <= 10; d2++) {
      const p = 1 / 100;
      const sum = d1 + d2;
      const total = sum + bonus;

      if (sum <= 3) {
        pCritFail += p;
        if (total >= dc) pAutoFailAboveDc += p;
        continue;
      }
      if (sum >= 19) {
        pCritSuccess += p;
        pSuccess += p;
        const shifts = Math.max(0, total - dc);
        if (total < dc) pAutoSuccessBelowDc += p;
        expectedShiftsOnSuccess += p * shifts;
        continue;
      }
      if (total >= dc) {
        pSuccess += p;
        expectedShiftsOnSuccess += p * (total - dc);
      }
    }
  }
  return {
    pSuccess,
    pCritSuccess,
    pCritFail,
    pAutoSuccessBelowDc,
    pAutoFailAboveDc,
    meanShiftsOnSuccess: pSuccess > 0 ? expectedShiftsOnSuccess / pSuccess : 0
  };
}

// ─── 2. Combate & Arsenal Real (Enumeração Exata) ────────────────────────────

function evaluateWeaponExact(weapon, { attackBonus, defV2, defV3, lr, critBonusDiceV2 = 1 }) {
  const { count, sides, flat: formulaFlat } = parseSimpleDiceFormula(weapon.system.damageFormula);
  const flatBonus = formulaFlat + (Number(weapon.system.flatDamageBonus) || 0);
  const lethality = Number(weapon.system.lethality) || 5;
  const debil = lr * 2;

  const normalDmgDist = exactDiceDist(count, sides);
  const critV2ExtraDist = exactDiceDist(critBonusDiceV2, 6);
  const critV3DmgDist = exactDiceDist(count * 2, sides); // v3 dobra exclusivamente os dados de dano

  // Convolução para v2 crit damage: normalDmg + critExtra
  const critV2DmgDist = new Map();
  for (const [dNorm, p1] of normalDmgDist) {
    for (const [dExtra, p2] of critV2ExtraDist) {
      critV2DmgDist.set(dNorm + dExtra, (critV2DmgDist.get(dNorm + dExtra) || 0) + p1 * p2);
    }
  }

  function evalImpact(dmgDist, shiftBonus) {
    let meanDmg = 0;
    let pLr = 0;
    let pDebil = 0;
    let meanPvHighGuard = 0;
    let meanPvOpenGuard = 0;

    for (const [diceVal, prob] of dmgDist) {
      const dmg = diceVal + flatBonus + shiftBonus;
      meanDmg += prob * dmg;
      if (dmg >= lr) {
        pLr += prob;
        const pv = 1 + Math.floor((dmg - lr) / 3);
        meanPvHighGuard += prob * pv;
        meanPvOpenGuard += prob * pv;
      } else {
        meanPvOpenGuard += prob * 1;
      }
      if (dmg >= debil) {
        pDebil += prob;
      }
    }
    return { meanDmg, pLr, pDebil, meanPvHighGuard, meanPvOpenGuard };
  }

  // --- v2 (2d6 vs defV2) ---
  let v2Hit = 0, v2Crit = 0, v2DmgAll = 0, v2LrAll = 0, v2DebilAll = 0, v2PvHigh = 0;
  for (let d1 = 1; d1 <= 6; d1++) {
    for (let d2 = 1; d2 <= 6; d2++) {
      const p = 1 / 36;
      if (d1 === 1 && d2 === 1) continue;
      const sum = d1 + d2;
      const total = sum + attackBonus;
      if (total < defV2) continue;
      v2Hit += p;
      const shifts = Math.min(Math.max(0, total - defV2), lethality);
      const isCrit = d1 === 6 && d2 === 6;
      if (isCrit) v2Crit += p;
      const imp = evalImpact(isCrit ? critV2DmgDist : normalDmgDist, shifts);
      v2DmgAll += p * imp.meanDmg;
      v2LrAll += p * imp.pLr;
      v2DebilAll += p * imp.pDebil;
      v2PvHigh += p * imp.meanPvHighGuard;
    }
  }

  // --- v3 (2d10 vs defV3) ---
  let v3Hit = 0, v3Crit = 0, v3DmgAll = 0, v3LrAll = 0, v3DebilAll = 0, v3PvHigh = 0;
  for (let d1 = 1; d1 <= 10; d1++) {
    for (let d2 = 1; d2 <= 10; d2++) {
      const p = 1 / 100;
      const sum = d1 + d2;
      if (sum <= 3) continue;
      const total = sum + attackBonus;
      const isCrit = sum >= 19;
      if (!isCrit && total < defV3) continue;
      v3Hit += p;
      if (isCrit) v3Crit += p;
      const shifts = Math.min(Math.max(0, total - defV3), lethality);
      const imp = evalImpact(isCrit ? critV3DmgDist : normalDmgDist, shifts);
      v3DmgAll += p * imp.meanDmg;
      v3LrAll += p * imp.pLr;
      v3DebilAll += p * imp.pDebil;
      v3PvHigh += p * imp.meanPvHighGuard;
    }
  }

  return {
    name: weapon.name,
    formula: `${weapon.system.damageFormula}+${flatBonus}`,
    lethality,
    v2: {
      hit: v2Hit,
      crit: v2Crit,
      meanDmgOnHit: v2Hit > 0 ? v2DmgAll / v2Hit : 0,
      meanDmgPerAtk: v2DmgAll,
      pLrPerAtk: v2LrAll,
      pDebilPerAtk: v2DebilAll,
      meanPvHigh: v2PvHigh
    },
    v3: {
      hit: v3Hit,
      crit: v3Crit,
      meanDmgOnHit: v3Hit > 0 ? v3DmgAll / v3Hit : 0,
      meanDmgPerAtk: v3DmgAll,
      pLrPerAtk: v3LrAll,
      pDebilPerAtk: v3DebilAll,
      meanPvHigh: v3PvHigh
    }
  };
}

// ─── 3. Análise Tática (2d10 + Intelecto + Skill vs CD) ────────────────────────

function enumerateTacticalAnalysis(bonus, dc) {
  let pFail = 0, pPlus2 = 0, pPlus3 = 0;
  for (let d1 = 1; d1 <= 10; d1++) {
    for (let d2 = 1; d2 <= 10; d2++) {
      const p = 1 / 100;
      const sum = d1 + d2;
      const total = sum + bonus;
      if (sum <= 3) {
        pFail += p;
      } else if (sum >= 19) {
        const shifts = Math.max(0, total - dc);
        if (shifts >= 4) pPlus3 += p;
        else pPlus2 += p;
      } else if (total >= dc) {
        const shifts = total - dc;
        if (shifts >= 4) pPlus3 += p;
        else pPlus2 += p;
      } else {
        pFail += p;
      }
    }
  }
  return { pFail, pPlus2, pPlus3, pSuccess: pPlus2 + pPlus3, expectedBonus: pPlus2 * 2 + pPlus3 * 3 };
}

// ─── 4. Duelos (Troca Única Exata + Simulação Multi-Troca Determinística) ───

function calcMomGain(margin) {
  if (margin <= 0) return 0;
  if (margin <= 2) return 1;
  if (margin <= 4) return 2;
  return 3;
}

function enumerateDuelExchangeExact(engine, compDiff, { priorityA = true } = {}) {
  let pWinA = 0, pWinB = 0, pTieBoth = 0, pDoubleCrit = 0, pDoubleFumble = 0;
  let expMomA = 0, expMomB = 0;

  if (engine === "v2") {
    const critDist = exactDiceDist(1, 6);
    for (let a1 = 1; a1 <= 6; a1++) {
      for (let a2 = 1; a2 <= 6; a2++) {
        for (let b1 = 1; b1 <= 6; b1++) {
          for (let b2 = 1; b2 <= 6; b2++) {
            const pBase = 1 / (36 * 36);
            const critA = a1 === 6 && a2 === 6;
            const critB = b1 === 6 && b2 === 6;
            const fumA = a1 === 1 && a2 === 1;
            const fumB = b1 === 1 && b2 === 1;
            if (fumA && fumB) pDoubleFumble += pBase;
            if (critA && critB) pDoubleCrit += pBase;

            const extrasA = critA ? [...critDist.entries()] : [[0, 1]];
            const extrasB = critB ? [...critDist.entries()] : [[0, 1]];

            for (const [eA, pEA] of extrasA) {
              for (const [eB, pEB] of extrasB) {
                const p = pBase * pEA * pEB;
                const totA = a1 + a2 + eA + compDiff;
                const totB = b1 + b2 + eB;
                let gA = 0, gB = 0;
                if (fumA && !fumB) {
                  gB = calcMomGain(Math.max(1, totB - totA));
                  pWinB += p;
                } else if (fumB && !fumA) {
                  gA = calcMomGain(Math.max(1, totA - totB));
                  pWinA += p;
                } else if (totA > totB) {
                  gA = calcMomGain(totA - totB);
                  pWinA += p;
                } else if (totB > totA) {
                  gB = calcMomGain(totB - totA);
                  pWinB += p;
                } else {
                  // v2: prioridade vence empate com +1
                  if (priorityA) { gA = 1; pWinA += p; }
                  else { gB = 1; pWinB += p; }
                }
                expMomA += p * gA;
                expMomB += p * gB;
              }
            }
          }
        }
      }
    }
  } else {
    // v3: 2d10, 19-20 crit, 2-3 fumble, double crit => +1 both, tie => +1 both, double fumble => 0 both
    for (let a1 = 1; a1 <= 10; a1++) {
      for (let a2 = 1; a2 <= 10; a2++) {
        for (let b1 = 1; b1 <= 10; b1++) {
          for (let b2 = 1; b2 <= 10; b2++) {
            const p = 1 / 10000;
            const sA = a1 + a2;
            const sB = b1 + b2;
            const critA = sA >= 19;
            const critB = sB >= 19;
            const fumA = sA <= 3;
            const fumB = sB <= 3;
            const totA = sA + compDiff;
            const totB = sB;

            let gA = 0, gB = 0;
            if (critA && critB) {
              gA = 1; gB = 1;
              pDoubleCrit += p;
              pTieBoth += p;
            } else if (fumA && fumB) {
              pDoubleFumble += p;
            } else if (critA && !critB) {
              gA = calcMomGain(Math.max(1, totA - totB));
              pWinA += p;
            } else if (critB && !critA) {
              gB = calcMomGain(Math.max(1, totB - totA));
              pWinB += p;
            } else if (fumA && !fumB) {
              gB = calcMomGain(Math.max(1, totB - totA));
              pWinB += p;
            } else if (fumB && !fumA) {
              gA = calcMomGain(Math.max(1, totA - totB));
              pWinA += p;
            } else if (totA > totB) {
              gA = calcMomGain(totA - totB);
              pWinA += p;
            } else if (totB > totA) {
              gB = calcMomGain(totB - totA);
              pWinB += p;
            } else {
              // v3: empate concede +1 Momentum para ambos
              gA = 1; gB = 1;
              pTieBoth += p;
            }
            expMomA += p * gA;
            expMomB += p * gB;
          }
        }
      }
    }
  }

  return { pWinA, pWinB, pTieBoth, pDoubleCrit, pDoubleFumble, expMomA, expMomB };
}

/** PRNG determinístico (Mulberry32) para simular duelos completos multi-troca */
function createRng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function stageBonus(mom) {
  if (mom >= 5) return 2;
  if (mom >= 3) return 1;
  return 0;
}

function simulateFullDuels(engine, compDiff, { tensionLimit = 6, trials = 4000, seed = 20260300 } = {}) {
  const rng = createRng(seed);
  const rollDie = (sides) => 1 + Math.floor(rng() * sides);
  const stances = ["aggressive", "defensive", "technical"];
  const jokenpo = (a, b) => {
    if (a === b) return [0, 0];
    if ((a === "aggressive" && b === "technical") || (a === "technical" && b === "defensive") || (a === "defensive" && b === "aggressive")) return [2, 0];
    return [0, 2];
  };

  let winsA = 0, winsB = 0, momWins = 0, tensionEnds = 0, simMom10 = 0, totalRounds = 0;

  for (let i = 0; i < trials; i++) {
    let momA = 0, momB = 0, tenA = 0, tenB = 0, round = 0;
    let prio = rng() < 0.5 ? "A" : "B";

    while (round < 30) {
      round++;
      const sA = stances[Math.floor(rng() * 3)];
      const sB = stances[Math.floor(rng() * 3)];
      // Aposta realista: 0 (40%), 1 (45%), 2 (15%), evitando suicídio de tensão se possível
      const pickBid = (curTen) => {
        const rem = tensionLimit - curTen - 1;
        if (rem <= 0) return 0;
        const r = rng();
        if (r < 0.4) return 0;
        if (r < 0.85 || rem === 1) return 1;
        return 2;
      };
      const bidA = pickBid(tenA);
      const bidB = pickBid(tenB);
      tenA += 1 + bidA;
      tenB += 1 + bidB;
      if (bidA > bidB) prio = "A";
      else if (bidB > bidA) prio = "B";

      const [jkA, jkB] = jokenpo(sA, sB);
      const firstA = round === 1 && prio === "A" ? 1 : 0;
      const firstB = round === 1 && prio === "B" ? 1 : 0;

      let gA = 0, gB = 0, exWinner = null;
      if (engine === "v2") {
        const a1 = rollDie(6), a2 = rollDie(6);
        const b1 = rollDie(6), b2 = rollDie(6);
        const cA = a1 === 6 && a2 === 6 ? rollDie(6) : 0;
        const cB = b1 === 6 && b2 === 6 ? rollDie(6) : 0;
        const fA = a1 === 1 && a2 === 1;
        const fB = b1 === 1 && b2 === 1;
        const totA = a1 + a2 + cA + compDiff + bidA * 2 + jkA + stageBonus(momA) + firstA;
        const totB = b1 + b2 + cB + bidB * 2 + jkB + stageBonus(momB) + firstB;

        if (fA && !fB) { exWinner = "B"; gB = calcMomGain(Math.max(1, totB - totA)); }
        else if (fB && !fA) { exWinner = "A"; gA = calcMomGain(Math.max(1, totA - totB)); }
        else if (totA > totB) { exWinner = "A"; gA = calcMomGain(totA - totB); }
        else if (totB > totA) { exWinner = "B"; gB = calcMomGain(totB - totA); }
        else { exWinner = prio; if (prio === "A") gA = 1; else gB = 1; }
      } else {
        const a1 = rollDie(10), a2 = rollDie(10);
        const b1 = rollDie(10), b2 = rollDie(10);
        const sSumA = a1 + a2, sSumB = b1 + b2;
        const cA = sSumA >= 19, cB = sSumB >= 19;
        const fA = sSumA <= 3, fB = sSumB <= 3;
        const totA = sSumA + compDiff + bidA * 2 + jkA + stageBonus(momA) + firstA;
        const totB = sSumB + bidB * 2 + jkB + stageBonus(momB) + firstB;

        if (cA && cB) { gA = 1; gB = 1; }
        else if (fA && fB) { /* 0 both */ }
        else if (cA && !cB) { exWinner = "A"; gA = calcMomGain(Math.max(1, totA - totB)); }
        else if (cB && !cA) { exWinner = "B"; gB = calcMomGain(Math.max(1, totB - totA)); }
        else if (fA && !fB) { exWinner = "B"; gB = calcMomGain(Math.max(1, totB - totA)); }
        else if (fB && !fA) { exWinner = "A"; gA = calcMomGain(Math.max(1, totA - totB)); }
        else if (totA > totB) { exWinner = "A"; gA = calcMomGain(totA - totB); }
        else if (totB > totA) { exWinner = "B"; gB = calcMomGain(totB - totA); }
        else { gA = 1; gB = 1; }
      }

      momA = Math.min(10, momA + gA);
      momB = Math.min(10, momB + gB);

      const resolve2d10Tiebreaker = () => {
        while (true) {
          const a1 = rollDie(10), a2 = rollDie(10);
          const b1 = rollDie(10), b2 = rollDie(10);
          const sA = a1 + a2, sB = b1 + b2;
          const cA = sA >= 19, cB = sB >= 19;
          const fA = sA <= 3, fB = sB <= 3;
          const totA = sA + compDiff;
          const totB = sB;
          if (cA && cB) continue;
          if (fA && fB) continue;
          if (cA && !cB) return "A";
          if (cB && !cA) return "B";
          if (fA && !fB) return "B";
          if (fB && !fA) return "A";
          if (totA > totB) return "A";
          if (totB > totA) return "B";
        }
      };

      if (momA >= 10 && momB >= 10) {
        simMom10++;
        momWins++;
        if (engine === "v2") {
          if (prio === "A") winsA++; else winsB++;
        } else {
          const tbWinner = resolve2d10Tiebreaker();
          if (tbWinner === "A") winsA++; else winsB++;
        }
        break;
      } else if (momA >= 10) {
        momWins++; winsA++; break;
      } else if (momB >= 10) {
        momWins++; winsB++; break;
      } else if (tenA >= tensionLimit || tenB >= tensionLimit) {
        tensionEnds++;
        if (tenA >= tensionLimit && tenB < tensionLimit) winsB++;
        else if (tenB >= tensionLimit && tenA < tensionLimit) winsA++;
        else if (exWinner === "A") winsA++;
        else if (exWinner === "B") winsB++;
        else if (momA > momB) winsA++;
        else if (momB > momA) winsB++;
        else if (prio === "A") winsA++; else winsB++;
        break;
      }
    }
    totalRounds += round;
  }

  return {
    avgRounds: totalRounds / trials,
    winRateA: winsA / trials,
    momWinPct: momWins / trials,
    tensionEndPct: tensionEnds / trials,
    simMom10Pct: simMom10 / trials
  };
}

// ─── Execução e Relatório ────────────────────────────────────────────────────

console.log("=== ECHOES v3.0 — LABORATÓRIO MATEMÁTICO (ENUMERAÇÃO COMBINATÓRIA EXATA) ===\n");

console.log("## 1. Probabilidades de Sucesso: v2 (2d6) vs v3 (2d10) em CDs Equivalentes (+4)");
console.log("Bônus | v2 CD11 | v3 CD14 | v3 CD16 | v2 CD14 | v3 CD18 | v2 CD17 | v3 CD20 | v3 CD22 | v2 CD20 | v3 CD24");
for (const bonus of [2, 4, 6, 8, 10, 12, 14]) {
  const r = (fn, dc) => pct(fn(bonus, dc).pSuccess).padStart(7);
  console.log(
    `  +${String(bonus).padEnd(2)} | ${r(enumerate2d6Check, 11)} | ${r(enumerate2d10Check, 14)} | ${r(enumerate2d10Check, 16)} | ${r(enumerate2d6Check, 14)} | ${r(enumerate2d10Check, 18)} | ${r(enumerate2d6Check, 17)} | ${r(enumerate2d10Check, 20)} | ${r(enumerate2d10Check, 22)} | ${r(enumerate2d6Check, 20)} | ${r(enumerate2d10Check, 24)}`
  );
}

console.log("\n## 2. Impacto Marginal de Modificadores (+1 a +4) no Centro da Curva (Bônus +6)");
const baseV2 = enumerate2d6Check(6, 14);
const baseV3 = enumerate2d10Check(6, 18);
for (const mod of [0, 1, 2, 3, 4]) {
  const c2 = enumerate2d6Check(6 + mod, 14);
  const c3 = enumerate2d10Check(6 + mod, 18);
  console.log(
    `Mod +${mod}: v2 (vs CD14) = ${pct(c2.pSuccess)} (Δ ${pct(c2.pSuccess - baseV2.pSuccess)}, Shifts méd ${num(c2.meanShiftsOnSuccess)}) | ` +
    `v3 (vs CD18) = ${pct(c3.pSuccess)} (Δ ${pct(c3.pSuccess - baseV3.pSuccess)}, Shifts méd ${num(c3.meanShiftsOnSuccess)})`
  );
}

console.log("\n## 3. Determinação (1 PD Rerrolagem): Chance de Converter Falha em Sucesso (CD14 v2 vs CD18 v3)");
for (const bonus of [4, 6, 8, 10]) {
  const c2 = enumerate2d6Check(bonus, 14);
  const c3 = enumerate2d10Check(bonus, 18);
  const combinedV2 = 1 - (1 - c2.pSuccess) ** 2;
  const combinedV3 = 1 - (1 - c3.pSuccess) ** 2;
  console.log(
    `Bônus +${String(bonus).padEnd(2)}: v2 ${pct(c2.pSuccess)} -> ${pct(combinedV2)} (+${pct(combinedV2 - c2.pSuccess)}) | ` +
    `v3 ${pct(c3.pSuccess)} -> ${pct(combinedV3)} (+${pct(combinedV3 - c3.pSuccess)})`
  );
}

console.log("\n## 4. Análise Tática (v3: 2d10 + Intelecto + Skill vs CD)");
for (const dc of [14, 16, 18]) {
  console.log(`--- CD ${dc} ---`);
  for (const bonus of [4, 6, 8, 10]) {
    const ta = enumerateTacticalAnalysis(bonus, dc);
    console.log(
      `  Bônus +${String(bonus).padEnd(2)}: Falha ${pct(ta.pFail)} | +2 Vant. ${pct(ta.pPlus2)} | +3 Vant. (4+ Shifts) ${pct(ta.pPlus3)} | Total Suc. ${pct(ta.pSuccess)} | Bônus Méd. +${num(ta.expectedBonus)}`
    );
  }
}

console.log("\n## 5. Arsenal Real (15 Armas — Atacante +7 vs Alvo Padrão Def 12/16, LR 12, Debil. 24)");
console.log("Arma                               | Fórm.   | Let | v2 Hit | v3 Hit | v2 Dano/Hit | v3 Dano/Hit | v2 LR% | v3 LR% | v2 Deb% | v3 Deb%");
for (const w of arsenal) {
  const res = evaluateWeaponExact(w, { attackBonus: 7, defV2: 12, defV3: 16, lr: 12 });
  console.log(
    `${res.name.slice(0, 34).padEnd(34)} | ${res.formula.padEnd(7)} |  ${res.lethality}  | ${pct(res.v2.hit).padStart(6)} | ${pct(res.v3.hit).padStart(6)} | ` +
    `${num(res.v2.meanDmgOnHit).padStart(11)} | ${num(res.v3.meanDmgOnHit).padStart(11)} | ${pct(res.v2.pLrPerAtk).padStart(6)} | ${pct(res.v3.pLrPerAtk).padStart(6)} | ` +
    `${pct(res.v2.pDebilPerAtk).padStart(7)} | ${pct(res.v3.pDebilPerAtk).padStart(7)}`
  );
}

console.log("\n## 5b. Sensibilidade Extrema (Atacante Extraordinário +12 vs Alvo Blindado Def 13/17, LR 14, Debil. 28)");
for (const presetId of ["servicePistol", "longsword", "shotgun", "assaultRifle", "sniperRifle", "antimaterielRifle"]) {
  const w = arsenal.find((x) => x.system.presetId === presetId);
  if (!w) continue;
  const res = evaluateWeaponExact(w, { attackBonus: 12, defV2: 13, defV3: 17, lr: 14 });
  console.log(
    `${res.name.slice(0, 30).padEnd(30)}: v2 Hit ${pct(res.v2.hit)} Dano ${num(res.v2.meanDmgOnHit)} Deb ${pct(res.v2.pDebilPerAtk)} | ` +
    `v3 Hit ${pct(res.v3.hit)} Dano ${num(res.v3.meanDmgOnHit)} Deb ${pct(res.v3.pDebilPerAtk)}`
  );
}

console.log("\n## 6. Duelos — Troca Única Exata & Duelo Completo (4.000 simulações determinísticas)");
for (const diff of [0, 2, 4, 8]) {
  const ex2 = enumerateDuelExchangeExact("v2", diff);
  const ex3 = enumerateDuelExchangeExact("v3", diff);
  const sim2T6 = simulateFullDuels("v2", diff, { tensionLimit: 6 });
  const sim3T6 = simulateFullDuels("v3", diff, { tensionLimit: 6 });
  const sim3T9 = simulateFullDuels("v3", diff, { tensionLimit: 9 });
  console.log(`Δ Competência +${diff}:`);
  console.log(`  Troca v2: WinA ${pct(ex2.pWinA)} | WinB ${pct(ex2.pWinB)} | MomMéd A=${num(ex2.expMomA)} B=${num(ex2.expMomB)}`);
  console.log(
    `  Troca v3: WinA ${pct(ex3.pWinA)} | WinB ${pct(ex3.pWinB)} | Empate(+1 ambos) ${pct(ex3.pTieBoth)} | ` +
    `DupCrit ${pct(ex3.pDoubleCrit)} | DupFalha(0) ${pct(ex3.pDoubleFumble)} | MomMéd A=${num(ex3.expMomA)} B=${num(ex3.expMomB)}`
  );
  console.log(`  Duelo T6 v2: ${num(sim2T6.avgRounds)} trocas | WinA ${pct(sim2T6.winRateA)} | Mom10 ${pct(sim2T6.momWinPct)} | Tensão ${pct(sim2T6.tensionEndPct)}`);
  console.log(`  Duelo T6 v3: ${num(sim3T6.avgRounds)} trocas | WinA ${pct(sim3T6.winRateA)} | Mom10 ${pct(sim3T6.momWinPct)} | Tensão ${pct(sim3T6.tensionEndPct)} | Sim10 ${pct(sim3T6.simMom10Pct)}`);
  console.log(`  Duelo T9 v3: ${num(sim3T9.avgRounds)} trocas | WinA ${pct(sim3T9.winRateA)} | Mom10 ${pct(sim3T9.momWinPct)} | Tensão ${pct(sim3T9.tensionEndPct)} | Sim10 ${pct(sim3T9.simMom10Pct)}`);
}
