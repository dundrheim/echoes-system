/* ==========================================================================
   ECHOES DESIGN LAB — Renderizadores da Fase 2
   PC (Bio, Dons, Inventário) + NPC + Manifestação + Chat + Duelos + Tático + Diálogos
   ========================================================================== */

window.ECHOES_LAB_VIEWS = (function () {
  "use strict";

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function signed(num) {
    const n = Number(num) || 0;
    return n >= 0 ? `+${n}` : `${n}`;
  }

  function renderDamageBadgesHtml(codes) {
    const L = window.ECHOES_LUCIDE;
    if (!L || !Array.isArray(codes) || codes.length === 0) return "";
    return codes
      .map((code) => {
        const dt = L.DAMAGE_TYPE_BY_CODE[code];
        if (!dt) return "";
        return `<span class="ec-dmg-chip" style="--dmg-color:${dt.color}" title="${escapeHtml(dt.label)} (${escapeHtml(dt.code)})">${L.renderDamageIcon(code, { size: 12 })}<span>${escapeHtml(dt.code)}</span></span>`;
      })
      .join("");
  }

  // ---- PC ABA 1: BIO ----
  function renderPcBio(actor, ICONS, opts = {}) {
    const bio = actor.bio;
    const isV31 = Boolean(opts.isV31);
    return `
      <div class="ec-toolbar-row">
        <span class="ec-muted-text">Dossiê pessoal do agente. Em permissão <strong>LIMITED</strong>, jogadores veem apenas esta aba.</span>
        <label class="ec-checkbox" title="Simular restrição de visibilidade LIMITED (oculta métricas e demais abas)">
          <input type="checkbox" data-act="togglePcLimited" ${actor.limitedPreview ? "checked" : ""} />
          <span>Simular visão LIMITED</span>
        </label>
      </div>

      ${
        actor.limitedPreview
          ? `<div class="ec-limited-banner"><span><strong>Permissão LIMITED ativa:</strong> métricas de combate, PV, Sequelas e abas Atributos/Dons/Inventário estão ocultos.</span></div>`
          : ""
      }

      <div class="ec-bio-grid">
        <section class="ec-panel" data-component-id="CMP-BIO-01">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Identificação Operacional</h2>
            <span class="ec-panel-code">BIO-01</span>
          </div>
          <div class="ec-form-grid ec-cols-2">
            <label class="ec-field"><span>Codinome</span><input class="ec-input" type="text" value="${escapeHtml(bio.alias)}" data-bio-field="alias" /></label>
            <label class="ec-field"><span>Idade</span><input class="ec-input" type="text" value="${escapeHtml(bio.age)}" data-bio-field="age" /></label>
            <label class="ec-field"><span>Afiliação</span><input class="ec-input" type="text" value="${escapeHtml(actor.affiliation)}" data-actor-field="affiliation" /></label>
            <label class="ec-field"><span>Divisão</span><input class="ec-input" type="text" value="${escapeHtml(actor.division)}" data-actor-field="division" /></label>
            <label class="ec-field"><span>Classe / Patente</span><input class="ec-input" type="text" value="${escapeHtml(actor.rank)}" data-actor-field="rank" /></label>
            <label class="ec-field"><span>Origem</span><input class="ec-input" type="text" value="${escapeHtml(bio.origin)}" data-bio-field="origin" /></label>
            <label class="ec-field ec-span-2"><span>Ocupação</span><input class="ec-input" type="text" value="${escapeHtml(bio.occupation)}" data-bio-field="occupation" /></label>
            <label class="ec-field ec-span-2"><span>Nota de Identificação / Retrato</span><input class="ec-input" type="text" value="${escapeHtml(bio.portraitNotes)}" data-bio-field="portraitNotes" /></label>
          </div>
        </section>

        <section class="ec-panel" data-component-id="CMP-BIO-02">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Perfil Comportamental</h2>
            <span class="ec-panel-code">BIO-02</span>
          </div>
          <label class="ec-field">
            <span>Aparência</span>
            <textarea class="ec-textarea" rows="3" data-bio-field="appearance">${escapeHtml(bio.appearance)}</textarea>
          </label>
          <label class="ec-field">
            <span>Personalidade</span>
            <textarea class="ec-textarea" rows="3" data-bio-field="personality">${escapeHtml(bio.personality)}</textarea>
          </label>
        </section>

        ${
          isV31
            ? ""
            : `<section class="ec-panel ec-span-full" data-component-id="CMP-BIO-02">
                <div class="ec-panel-head">
                  <h2 class="ec-panel-title">Cicatrizes Permanentes</h2>
                  <span class="ec-panel-code">MED-LOG</span>
                </div>
                <textarea class="ec-textarea" rows="2" data-bio-field="permanentScars">${escapeHtml(bio.permanentScars)}</textarea>
              </section>`
        }

        <section class="ec-panel ec-span-full" data-component-id="CMP-BIO-03">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Histórico e Notas de Campo</h2>
            <span class="ec-panel-code">BIO-03</span>
          </div>
          <div class="ec-form-grid ec-cols-2">
            <label class="ec-field"><span>Histórico</span><textarea class="ec-textarea" rows="4" data-bio-field="history">${escapeHtml(bio.history)}</textarea></label>
            <label class="ec-field"><span>Notas de Campo</span><textarea class="ec-textarea" rows="4" data-bio-field="notes">${escapeHtml(bio.notes)}</textarea></label>
          </div>
        </section>
      </div>
    `;
  }

  // ---- PC ABA 3: DONS ----
  // ---- PC ABA 3: DONS ----
  function renderPcGifts(actor, ICONS, opts = {}) {
    const isProposal = opts.isProposal !== false;
    const isGM = opts.isGM !== false;
    const DATA = opts.DATA || window.ECHOES_LAB_DATA;
    const maxDegree = isProposal ? 10 : 5;
    const spentDegrees = actor.gifts.reduce((s, g) => s + (Number(g.degree) || 0), 0);
    const degreeBudget = Math.max(0, Number(actor.giftDegreeBudget) || 0);
    const remainingDegrees = degreeBudget - spentDegrees;
    const overDegrees = remainingDegrees < 0;

    const origins = isProposal
      ? DATA.GIFT_ORIGINS
      : DATA.GIFT_ORIGINS.filter((o) => o.id !== "cbq");

    const degreeBudgetBar = isProposal
      ? `
        <div class="ec-degree-budget-bar" data-component-id="CMP-GFT-00">
          <div class="ec-tags-row">
            <span class="ec-label">Orçamento de Graus</span>
            <span class="ec-badge ${overDegrees ? "is-soft-danger" : remainingDegrees === 0 ? "is-good" : ""}">
              Utilizados: <strong>${spentDegrees} / ${degreeBudget}</strong>
              (${overDegrees ? `Excedido +${Math.abs(remainingDegrees)}` : remainingDegrees === 0 ? "Totalmente utilizado" : `${remainingDegrees} disponíveis`})
            </span>
          </div>
          ${
            isGM
              ? `<div class="ec-degree-budget-ctrl">
                  <span>Orçamento global (GM):</span>
                  <div class="ec-stepper">
                    <button type="button" class="ec-step-btn" data-act="stepDegreeBudget" data-delta="-1" ${degreeBudget <= 0 ? "disabled" : ""} aria-label="Reduzir orçamento de graus">−</button>
                    <span class="ec-num-val">${degreeBudget}</span>
                    <button type="button" class="ec-step-btn" data-act="stepDegreeBudget" data-delta="1" aria-label="Aumentar orçamento de graus">+</button>
                  </div>
                </div>`
              : `<span class="ec-item-meta">Independente do nível · Configurado pelo GM</span>`
          }
        </div>
        ${overDegrees ? `<div class="ec-alert-box is-warn">${ICONS.alert}<span>Orçamento global de Graus excedido (+${Math.abs(remainingDegrees)}). Valores preservados sem bloqueio.</span></div>` : ""}
      `
      : "";

    return `
      <div class="ec-toolbar-row">
        <div>
          <h2 class="ec-panel-title">Dons Sobrenaturais</h2>
          <p class="ec-muted-text">${isProposal ? "Escala de Graus 1–10 (PM = Grau × 3) · Orçamento compartilhado de Graus." : "Orçamento independente por Dom (3 × Grau PM)."}</p>
        </div>
        <button type="button" class="ec-btn ec-btn-primary" data-act="${isProposal ? "addGift" : "demoAction"}" ${isProposal ? "" : 'data-msg="Criar novo Dom Sobrenatural (3 × Grau PM)"'}>
          ${ICONS.plus}<span>Adicionar Dom</span>
        </button>
      </div>

      ${degreeBudgetBar}

      <div class="ec-summary-strip" data-component-id="CMP-GFT-01">
        <div class="ec-tags-row">
          <span class="ec-label">Efeitos Ativos</span>
          <span class="ec-badge is-good">Defesa Mental +1</span>
          <span class="ec-badge is-good">LR Mental +1</span>
          <span class="ec-badge">Ataque Adicional (−2 no acerto)</span>
        </div>
      </div>

      ${actor.gifts
        .map((gift) => {
          const pmMax = (Number(gift.degree) || 1) * 3;
          const pmSpent = gift.manifestations.reduce((s, m) => s + (m.active ? m.pmCost : 0), 0);
          const pmFree = pmMax - pmSpent;
          return `
            <article class="ec-gift-card ${gift.active ? "" : "is-inactive"}" data-component-id="CMP-GFT-02">
              <header class="ec-gift-head">
                <div class="ec-item-main">
                  <div class="ec-item-title-row">
                    <span class="ec-item-title">${escapeHtml(gift.name)}</span>
                    <span class="ec-badge">${escapeHtml(gift.originLabel)}</span>
                    <span class="ec-badge">Grau ${gift.degree}</span>
                    <span class="ec-badge ${pmFree < 0 ? "is-danger" : ""}">PM ${pmSpent} / ${pmMax} (Livres: ${pmFree})</span>
                  </div>
                </div>
                <div class="ec-row-actions">
                  <button type="button" class="ec-icon-btn is-sm ${gift.active ? "is-active" : ""}" data-act="toggleGiftActive" data-id="${gift.id}" title="Ativar / Desativar Dom">${ICONS.power}</button>
                  <button type="button" class="ec-icon-btn is-sm" data-act="toggleGiftExpand" data-id="${gift.id}" title="Expandir / Recolher">${gift.expanded ? ICONS.chevronUp : ICONS.chevronDown}</button>
                  <span class="ec-action-sep" aria-hidden="true"></span>
                  <button type="button" class="ec-icon-btn is-sm" data-act="demoAction" data-msg="Duplicar Dom '${escapeHtml(gift.name)}'" title="Duplicar">${ICONS.copy}</button>
                  <button type="button" class="ec-icon-btn is-sm" data-act="demoAction" data-msg="Abrir folha do Dom '${escapeHtml(gift.name)}'" title="Editar">${ICONS.edit}</button>
                  <span class="ec-action-sep" aria-hidden="true"></span>
                  <button type="button" class="ec-icon-btn is-sm is-danger" data-act="${isProposal ? "deleteGift" : "demoAction"}" ${isProposal ? `data-id="${gift.id}"` : `data-msg="Excluir Dom '${escapeHtml(gift.name)}'"`} title="Excluir">${ICONS.trash}</button>
                </div>
              </header>

              ${
                gift.expanded
                  ? `
                <div class="ec-gift-details">
                  <div class="ec-form-grid ec-cols-3">
                    <label class="ec-field"><span>Nome</span><input class="ec-input" type="text" value="${escapeHtml(gift.name)}" data-gift-field="name" data-id="${gift.id}" /></label>
                    <label class="ec-field"><span>Origem</span>
                      <select class="ec-select" data-act="setGiftOrigin" data-id="${gift.id}">
                        ${origins.map((o) => `<option value="${o.id}" ${gift.origin === o.id ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
                      </select>
                    </label>
                    <label class="ec-field"><span>Grau (1–${maxDegree})</span><input class="ec-input" type="number" min="1" max="${maxDegree}" value="${gift.degree}" data-act="setGiftDegree" data-id="${gift.id}" /></label>
                  </div>
                  <div class="ec-form-grid ec-cols-2">
                    <label class="ec-field"><span>Conceito</span><textarea class="ec-textarea" rows="2">${escapeHtml(gift.concept)}</textarea></label>
                    <label class="ec-field"><span>Domínio</span><textarea class="ec-textarea" rows="2">${escapeHtml(gift.domain)}</textarea></label>
                    <label class="ec-field"><span>Limitações</span><textarea class="ec-textarea" rows="2">${escapeHtml(gift.limitations)}</textarea></label>
                    <label class="ec-field"><span>Preço</span><textarea class="ec-textarea" rows="2">${escapeHtml(gift.price)}</textarea></label>
                  </div>

                  <div class="ec-man-block" data-component-id="CMP-GFT-03">
                    <div class="ec-toolbar-row">
                      <span class="ec-label">Manifestações (${gift.manifestations.length})</span>
                      <button type="button" class="ec-btn ec-btn-xs" data-act="demoAction" data-msg="Criar Manifestação vinculada a '${escapeHtml(gift.name)}'">
                        ${ICONS.plus}<span>Adicionar Manifestação</span>
                      </button>
                    </div>
                    <ul class="ec-item-list">
                      ${gift.manifestations
                        .map(
                          (m) => `
                        <li class="ec-item-row ${m.active ? "" : "is-inactive"}">
                          <div class="ec-item-main">
                            <div class="ec-item-title-row">
                              <span class="ec-item-title">${escapeHtml(m.name)}</span>
                              <span class="ec-badge">${m.pmCost} PM</span>
                              <span class="ec-badge ${m.activationCat === "passive" ? "is-good" : m.activationCat === "reactive" ? "is-warn" : "is-soft-danger"}">${escapeHtml(m.activationLabel)}</span>
                            </div>
                            <span class="ec-item-meta">${escapeHtml(m.description)}</span>
                            <div class="ec-tags-row">
                              ${m.effects.map((ef) => `<span class="ec-effect-chip is-${ef.status}">${escapeHtml(ef.label)}</span>`).join("")}
                              ${m.dimensions.map((dm) => `<span class="ec-dim-chip"><strong>${escapeHtml(dm.key)}:</strong> ${escapeHtml(dm.val)}</span>`).join("")}
                            </div>
                          </div>
                          <div class="ec-row-actions">
                            <button type="button" class="ec-btn ${m.isSupernaturalAttack ? "ec-btn-primary" : ""} ec-btn-xs" data-act="demoAction" data-msg="Usar Manifestação '${escapeHtml(m.name)}'">
                              ${m.isSupernaturalAttack ? ICONS.crosshair : ICONS.sparkles}
                              <span>${m.isSupernaturalAttack ? "Atacar" : "Usar"}</span>
                            </button>
                            <button type="button" class="ec-icon-btn is-sm" data-act="openSurface" data-surface="manifestation" title="Abrir no Editor de Manifestação">${ICONS.edit}</button>
                            <button type="button" class="ec-icon-btn is-sm ${m.active ? "is-active" : ""}" data-act="toggleManActive" data-gift-id="${gift.id}" data-man-id="${m.id}" title="Ativar / Desativar">${ICONS.power}</button>
                          </div>
                        </li>
                      `
                        )
                        .join("")}
                    </ul>
                  </div>
                </div>
              `
                  : ""
              }
            </article>
          `;
        })
        .join("")}
    `;
  }

  // ---- PC ABA 4: INVENTÁRIO ----
  function renderPcInventory(actor, ICONS, opts = {}) {
    const inv = actor.inventory;
    const isV31 = Boolean(opts.isV31);
    return `
      <div class="ec-dropzone" data-component-id="CMP-INV-01">
        <div class="ec-dropzone-left">
          ${ICONS.box}
          <span>Arraste armas, armaduras ou equipamentos dos Compêndios oficiais para cá:</span>
        </div>
        <div class="ec-row-actions">
          <button type="button" class="ec-btn ec-btn-ghost ec-btn-xs" data-act="demoAction" data-msg="Abrir Compêndio: Arsenal (15 armas v2.0)">Arsenal</button>
          <button type="button" class="ec-btn ec-btn-ghost ec-btn-xs" data-act="demoAction" data-msg="Abrir Compêndio: Armaduras (4 armaduras)">Armaduras</button>
          <button type="button" class="ec-btn ec-btn-ghost ec-btn-xs" data-act="demoAction" data-msg="Abrir Compêndio: Equipamentos (8 itens)">Equipamentos</button>
        </div>
      </div>

      <section class="ec-panel" data-component-id="CMP-INV-02">
        <div class="ec-panel-head">
          <h2 class="ec-panel-title">Armas (${inv.weapons.length})</h2>
          <button type="button" class="ec-btn ec-btn-xs" data-act="demoAction" data-msg="Adicionar nova Arma">
            ${ICONS.plus}<span>Adicionar Arma</span>
          </button>
        </div>
        <ul class="ec-item-list">
          ${inv.weapons
            .map(
              (w) => `
            <li class="ec-item-row ${w.equipped ? "" : "is-inactive"}">
              <div class="ec-item-main">
                <div class="ec-item-title-row">
                  <span class="ec-item-title">${escapeHtml(w.name)}</span>
                  <span class="ec-badge">${escapeHtml(w.attrShort)} + ${escapeHtml(w.skillLabel)} (${signed(w.attackBonus)})</span>
                  <span class="ec-badge">Letalidade ${w.lethality}</span>
                  ${isV31 ? renderDamageBadgesHtml(w.damageTags) : ""}
                </div>
                <span class="ec-item-meta">${escapeHtml(w.damage)} · Alcance: ${escapeHtml(w.range)}${w.sizeNote ? ` · ${escapeHtml(w.sizeNote)}` : ""}</span>
              </div>
              <div class="ec-row-actions">
                <button type="button" class="ec-btn ec-btn-primary ec-btn-xs" data-act="openModal" data-dlg="attack" title="Abrir Diálogo de Ataque">
                  ${ICONS.crosshair}<span>Atacar</span>
                </button>
                <button type="button" class="ec-icon-btn is-sm is-roll" data-act="demoAction" data-msg="Dano direto de ${w.name}: ${w.damage}" title="Rolar Dano">${ICONS.bolt}</button>
                <span class="ec-action-sep" aria-hidden="true"></span>
                <button type="button" class="ec-icon-btn is-sm ${w.equipped ? "is-active" : ""}" data-act="toggleInvEquip" data-kind="weapons" data-id="${w.id}" title="Equipado">${ICONS.shield}</button>
                <button type="button" class="ec-icon-btn is-sm" data-act="demoAction" data-msg="Editar ${w.name}" title="Editar">${ICONS.edit}</button>
                <button type="button" class="ec-icon-btn is-sm is-danger" data-act="demoAction" data-msg="Excluir ${w.name}" title="Excluir">${ICONS.trash}</button>
              </div>
            </li>
          `
            )
            .join("")}
        </ul>
      </section>

      <section class="ec-panel" data-component-id="CMP-INV-03">
        <div class="ec-panel-head">
          <h2 class="ec-panel-title">Armaduras (${inv.armors.length})</h2>
          <button type="button" class="ec-btn ec-btn-xs" data-act="demoAction" data-msg="Adicionar nova Armadura">
            ${ICONS.plus}<span>Adicionar Armadura</span>
          </button>
        </div>
        <ul class="ec-item-list">
          ${inv.armors
            .map(
              (a) => `
            <li class="ec-item-row ${a.equipped ? "" : "is-inactive"}">
              <div class="ec-item-main">
                <div class="ec-item-title-row">
                  <span class="ec-item-title">${escapeHtml(a.name)}</span>
                  <span class="ec-badge ${a.equipped ? "is-good" : ""}">LR Fís +${a.physLr}${a.mentLr ? ` · LR Ment +${a.mentLr}` : ""}</span>
                </div>
                <span class="ec-item-meta">Cobertura: ${escapeHtml(a.coverage)}</span>
              </div>
              <div class="ec-row-actions">
                <button type="button" class="ec-icon-btn is-sm ${a.equipped ? "is-active" : ""}" data-act="toggleInvEquip" data-kind="armors" data-id="${a.id}" title="Equipar / Desequipar">${ICONS.shield}</button>
                <button type="button" class="ec-icon-btn is-sm" data-act="demoAction" data-msg="Editar ${a.name}" title="Editar">${ICONS.edit}</button>
                <button type="button" class="ec-icon-btn is-sm is-danger" data-act="demoAction" data-msg="Excluir ${a.name}" title="Excluir">${ICONS.trash}</button>
              </div>
            </li>
          `
            )
            .join("")}
        </ul>
      </section>

      <section class="ec-panel" data-component-id="CMP-INV-03">
        <div class="ec-panel-head">
          <h2 class="ec-panel-title">Equipamentos (${inv.gears.length})</h2>
          <button type="button" class="ec-btn ec-btn-xs" data-act="demoAction" data-msg="Adicionar novo Equipamento">
            ${ICONS.plus}<span>Adicionar Equipamento</span>
          </button>
        </div>
        <ul class="ec-item-list">
          ${inv.gears
            .map(
              (g) => `
            <li class="ec-item-row">
              <div class="ec-item-main">
                <div class="ec-item-title-row">
                  <span class="ec-item-title">${escapeHtml(g.name)}</span>
                  <span class="ec-badge">${escapeHtml(g.category)}</span>
                </div>
                <span class="ec-item-meta">Qtd: ${g.qty} · ${escapeHtml(g.note)}</span>
              </div>
              <div class="ec-row-actions">
                <div class="ec-stepper">
                  <button type="button" class="ec-step-btn" data-act="stepGearQty" data-id="${g.id}" data-delta="-1" ${g.qty <= 0 ? "disabled" : ""}>−</button>
                  <span class="ec-num-val">${g.qty}</span>
                  <button type="button" class="ec-step-btn" data-act="stepGearQty" data-id="${g.id}" data-delta="1">+</button>
                </div>
                <button type="button" class="ec-icon-btn is-sm ${g.equipped ? "is-active" : ""}" data-act="toggleInvEquip" data-kind="gears" data-id="${g.id}" title="Em uso">${ICONS.check}</button>
                <button type="button" class="ec-icon-btn is-sm is-danger" data-act="demoAction" data-msg="Excluir ${g.name}" title="Excluir">${ICONS.trash}</button>
              </div>
            </li>
          `
            )
            .join("")}
        </ul>
      </section>
    `;
  }

  // ---- SUPERFÍCIE 2: FICHA COMPACTA DE NPC ----
  function renderNpcSheet(npc, themeId, helpers) {
    const { ICONS, wrapWindow } = helpers;
    const hpUnits = Array.from({ length: npc.hpMax }, (_, i) => {
      const idx = i + 1;
      return `<button type="button" class="ec-hp-unit ${idx <= npc.hpValue ? "is-filled" : "is-empty"}" data-act="npcSetHp" data-val="${idx}" aria-label="PV ${idx}">${ICONS.heart}</button>`;
    }).join("");

    const body = `
      <div class="ec-scroll-body" data-scroll-key="npc-body">
        <header class="ec-npc-head" data-component-id="CMP-NPC-01">
          <div class="ec-portrait" style="width:62px;height:62px" title="Retrato NPC">
            <svg viewBox="0 0 96 96" fill="none"><rect width="96" height="96" fill="#0d1117"/><polygon points="48,18 76,72 20,72" stroke="var(--s-accent-bright)" stroke-width="1.6"/><text x="48" y="64" text-anchor="middle" fill="var(--s-text)" font-family="var(--s-font-mono)" font-size="11">NPC</text></svg>
          </div>
          <div class="ec-identity">
            <div class="ec-toolbar-row">
              <span class="ec-dossier-tag"><span class="ec-tag-accent">${escapeHtml(npc.code)}</span> · FICHA COMPACTA</span>
              <label class="ec-checkbox"><input type="checkbox" data-act="toggleNpcLimited" ${npc.limitedPreview ? "checked" : ""} /><span>Visão LIMITED</span></label>
            </div>
            <input class="ec-name-input" type="text" value="${escapeHtml(npc.name)}" data-npc-field="name" />
            <div class="ec-form-grid ec-cols-2">
              <label class="ec-field"><span>Tipo de Criatura</span><input class="ec-input" type="text" value="${escapeHtml(npc.creatureType)}" /></label>
              ${
                npc.limitedPreview
                  ? ""
                  : `<label class="ec-field"><span>Categoria</span>
                      <select class="ec-select" data-npc-field="category">
                        <option value="extra" ${npc.category === "extra" ? "selected" : ""}>Figurante</option>
                        <option value="relevant" ${npc.category === "relevant" ? "selected" : ""}>Relevante</option>
                        <option value="boss" ${npc.category === "boss" ? "selected" : ""}>Chefe</option>
                      </select>
                    </label>`
              }
            </div>
          </div>
        </header>

        ${
          npc.limitedPreview
            ? `<div class="ec-limited-banner"><span><strong>Permissão LIMITED:</strong> estatísticas, LR, ataques e notas do GM ocultos para jogadores.</span></div>`
            : `
          <section class="ec-panel" data-component-id="CMP-NPC-02">
            <div class="ec-form-grid ec-cols-3">
              <div class="ec-field">
                <span>Iniciativa</span>
                <div style="display:flex;gap:4px;min-width:0">
                  <input class="ec-input" type="number" value="${npc.initiativeBonus}" style="flex:1;min-width:0;width:100%" />
                  <button type="button" class="ec-icon-btn is-roll" data-act="demoAction" data-msg="Iniciativa NPC: 2d6 ${signed(npc.initiativeBonus)}" title="Rolar Iniciativa">${ICONS.dice}</button>
                </div>
              </div>
              <label class="ec-field"><span>Defesa Física</span><input class="ec-input" type="number" value="${npc.defPhys}" /></label>
              <label class="ec-field"><span>Defesa Mental</span><input class="ec-input" type="number" value="${npc.defMent}" /></label>
            </div>
            <div class="ec-economy-group">
              <button type="button" class="ec-res-toggle ${npc.resources.mainActionUsed ? "is-used" : ""}" data-act="npcToggleRes" data-res="mainActionUsed"><span class="ec-res-dot"></span><span>Ação</span></button>
              <button type="button" class="ec-res-toggle ${npc.resources.movementUsed ? "is-used" : ""}" data-act="npcToggleRes" data-res="movementUsed"><span class="ec-res-dot"></span><span>Movimento</span></button>
              <button type="button" class="ec-res-toggle ${npc.resources.reactionUsed ? "is-used" : ""}" data-act="npcToggleRes" data-res="reactionUsed"><span class="ec-res-dot"></span><span>Reação</span></button>
            </div>
          </section>

          <section class="ec-panel" data-component-id="CMP-NPC-03">
            <div class="ec-panel-head">
              <h2 class="ec-panel-title">Limiar de Resistência (LR)</h2>
              <label class="ec-checkbox"><input type="checkbox" data-act="npcToggleResilience" ${npc.supernaturalResilience ? "checked" : ""} /><span>Resiliência Sobrenatural</span></label>
            </div>
            <div class="ec-npc-lr-grid">
              <div class="ec-npc-lr-card">
                <label class="ec-field"><span>LR Físico</span><input class="ec-input" type="number" value="${npc.lrPhys}" data-npc-num="lrPhys" /></label>
                <div class="ec-npc-debil" title="Golpe Debilitante"><strong>${npc.lrPhys * 2}</strong></div>
              </div>
              <div class="ec-npc-lr-card">
                <label class="ec-field"><span>LR Mental</span><input class="ec-input" type="number" value="${npc.lrMent}" data-npc-num="lrMent" /></label>
                <div class="ec-npc-debil" title="Golpe Debilitante"><strong>${npc.lrMent * 2}</strong></div>
              </div>
            </div>
          </section>

          <section class="ec-panel" data-component-id="CMP-RES-01">
            <div class="ec-vitality-grid">
              <div class="ec-hp-panel">
                <div class="ec-hp-head">
                  <span class="ec-label">PV</span>
                  <span class="ec-hp-count">${npc.hpValue} / ${npc.hpMax}</span>
                  <div class="ec-hp-controls">
                    ${npc.hpValue < npc.hpMax ? `<button type="button" class="ec-icon-btn is-sm is-good" data-act="npcRecoverHp" title="Restaurar todos os PV">${ICONS.medkit}</button>` : ""}
                    <button type="button" class="ec-step-btn" data-act="npcStepHp" data-delta="-1" ${npc.hpValue <= 0 ? "disabled" : ""}>−</button>
                    <button type="button" class="ec-step-btn" data-act="npcStepHp" data-delta="1" ${npc.hpValue >= npc.hpMax ? "disabled" : ""}>+</button>
                  </div>
                </div>
                <div class="ec-hp-units">${hpUnits}</div>
              </div>
              <div class="ec-guard-panel">
                <span class="ec-label">Guarda</span>
                <button type="button" class="ec-guard-btn ${npc.guardHigh ? "is-high" : "is-open"}" data-act="npcToggleGuard">
                  ${npc.guardHigh ? ICONS.shield : ICONS.shieldOff}
                  <span>${npc.guardHigh ? "Guarda Alta" : "Guarda Aberta"}</span>
                </button>
              </div>
              <div class="ec-ds-panel">
                <button type="button" class="ec-btn ec-ds-btn" data-act="demoAction" data-msg="Death Save NPC enviado ao chat">
                  <span class="ec-ds-btn-main">${ICONS.heartPulse}<span>Death Save</span></span>
                </button>
              </div>
            </div>
          </section>

          <section class="ec-panel" data-component-id="CMP-NPC-04">
            <div class="ec-panel-head">
              <h2 class="ec-panel-title">Ataques (${npc.attacks.length})</h2>
              <button type="button" class="ec-btn ec-btn-xs" data-act="demoAction" data-msg="Adicionar ataque ao NPC">${ICONS.plus}<span>Adicionar Ataque</span></button>
            </div>
            <ul class="ec-item-list">
              ${npc.attacks
                .map(
                  (atk) => `
                <li class="ec-item-row">
                  <div class="ec-item-main">
                    <div class="ec-item-title-row">
                      <span class="ec-item-title">${escapeHtml(atk.name)}</span>
                      <span class="ec-badge">${signed(atk.bonus)}</span>
                      <span class="ec-badge">Let. ${atk.lethality}</span>
                    </div>
                    <span class="ec-item-meta">${escapeHtml(atk.damage)} · ${escapeHtml(atk.range)} · ${escapeHtml(atk.type)}</span>
                  </div>
                  <div class="ec-row-actions">
                    <button type="button" class="ec-btn ec-btn-primary ec-btn-xs" data-act="demoAction" data-msg="Ataque NPC: ${atk.name} (${signed(atk.bonus)})">${ICONS.crosshair}<span>Atacar</span></button>
                    <button type="button" class="ec-icon-btn is-sm is-roll" data-act="demoAction" data-msg="Dano NPC: ${atk.damage}" title="Rolar Dano">${ICONS.bolt}</button>
                  </div>
                </li>
              `
                )
                .join("")}
            </ul>
          </section>

          <section class="ec-panel" data-component-id="CMP-NPC-04">
            <div class="ec-panel-head">
              <h2 class="ec-panel-title">Testes Notáveis</h2>
              <button type="button" class="ec-btn ec-btn-xs" data-act="npcAddCheck">${ICONS.plus}<span>Adicionar Teste</span></button>
            </div>
            <div class="ec-item-list">
              ${npc.bonusChecks
                .map(
                  (chk) => `
                <div class="ec-bonus-row">
                  <input class="ec-input" type="text" value="${escapeHtml(chk.label)}" />
                  <input class="ec-input" type="number" value="${chk.bonus}" style="text-align:center;font-family:var(--s-font-mono)" />
                  <button type="button" class="ec-icon-btn is-sm is-roll" data-act="demoAction" data-msg="Teste NPC '${chk.label}': 2d6 ${signed(chk.bonus)}">${ICONS.dice}</button>
                  <button type="button" class="ec-icon-btn is-sm is-danger" data-act="npcRemoveCheck" data-id="${chk.id}">${ICONS.trash}</button>
                </div>
              `
                )
                .join("")}
            </div>
          </section>
        `
        }

        <section class="ec-panel">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Descrição Pública &amp; Notas do GM</h2>
            <span class="ec-panel-code">INTEL</span>
          </div>
          <label class="ec-field"><span>Descrição Pública</span><textarea class="ec-textarea" rows="2">${escapeHtml(npc.publicDescription)}</textarea></label>
          ${npc.limitedPreview ? "" : `<label class="ec-field"><span>Notas do GM (privado)</span><textarea class="ec-textarea" rows="2">${escapeHtml(npc.gmNotes)}</textarea></label>`}
        </section>
      </div>
    `;

    return wrapWindow(themeId, `NPC / Criatura: ${npc.name}`, npc.code, body);
  }

  // ---- SUPERFÍCIE 3: EDITOR DE MANIFESTAÇÃO ----
  function renderManifestationSheet(man, themeId, helpers) {
    const { ICONS, wrapWindow } = helpers;
    const basePm = man.effects.reduce((s, e) => s + (e.enabled ? (e.intensity === "minor" ? 2 : e.intensity === "major" ? 4 : 6) : 0), 0);
    const ctrlPm = man.pmCalc.controlTier === "refined" ? 1 : 0;
    const versPm = man.pmCalc.versatilityTier === "broad" ? 1 : man.pmCalc.versatilityTier === "veryBroad" ? 2 : 0;
    const limPm = man.pmCalc.limitationTier === "moderate" ? -1 : man.pmCalc.limitationTier === "severe" ? -2 : 0;
    const suggested = Math.max(1, basePm + ctrlPm + versPm + limPm);

    const body = `
      <div class="ec-scroll-body" data-scroll-key="man-body">
        <section class="ec-panel" data-component-id="CMP-MAN-01">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Manifestação · ${escapeHtml(man.name)}</h2>
            <span class="ec-badge">Custo Atual: ${man.pmCost} PM</span>
          </div>
          <div class="ec-form-grid ec-cols-3">
            <label class="ec-field"><span>Dom Pai</span><input class="ec-input" type="text" value="${escapeHtml(man.parentGift)}" readonly /></label>
            <label class="ec-field"><span>Custo em PM</span><input class="ec-input" type="number" min="0" value="${man.pmCost}" data-man-num="pmCost" /></label>
            <div class="ec-field" style="justify-content:flex-end">
              <label class="ec-checkbox"><input type="checkbox" data-act="manToggleActive" ${man.active ? "checked" : ""} /><span>Manifestação Ativa</span></label>
            </div>
            <label class="ec-field"><span>Ativação</span>
              <select class="ec-select"><option selected>Passiva</option><option>Ação Principal</option><option>Reação</option><option>Livre</option></select>
            </label>
            <label class="ec-field"><span>Usos por Cena</span><input class="ec-input" type="number" value="${man.usesPerScene}" /></label>
            <label class="ec-field"><span>Usos Restantes</span><input class="ec-input" type="number" value="${man.usesRemaining}" /></label>
            <label class="ec-field ec-span-full"><span>Descrição</span><textarea class="ec-textarea" rows="2">${escapeHtml(man.description)}</textarea></label>
          </div>
        </section>

        <section class="ec-panel" data-component-id="CMP-MAN-02">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Efeitos da Manifestação (${man.effects.length})</h2>
            <button type="button" class="ec-btn ec-btn-primary ec-btn-xs" data-act="openDialogTab" data-dlg="picker">
              ${ICONS.plus}<span>Abrir Biblioteca (33 Efeitos)</span>
            </button>
          </div>
          ${man.effects
            .map(
              (ef) => `
            <article class="ec-man-effect-card ${ef.enabled ? "" : "is-disabled"}">
              <div class="ec-toolbar-row">
                <div class="ec-tags-row">
                  <label class="ec-checkbox"><input type="checkbox" data-act="manToggleEffect" data-id="${ef.id}" ${ef.enabled ? "checked" : ""} /><strong style="color:var(--s-text)">${escapeHtml(ef.label)}</strong></label>
                  <span class="ec-auto-badge is-${ef.status}">${escapeHtml(ef.statusLabel)}</span>
                </div>
                <button type="button" class="ec-icon-btn is-sm is-danger" data-act="demoAction" data-msg="Remover efeito '${ef.label}'" title="Remover">${ICONS.trash}</button>
              </div>
              <p class="ec-item-meta" style="margin:0">${escapeHtml(ef.description)}</p>
              <div class="ec-form-grid ec-cols-2">
                <label class="ec-field"><span>Intensidade</span>
                  <select class="ec-select" data-man-eff-int="${ef.id}">
                    <option value="minor" ${ef.intensity === "minor" ? "selected" : ""}>Menor (+1 / 2–3 PM)</option>
                    <option value="major" ${ef.intensity === "major" ? "selected" : ""}>Maior (+2 / 4–6 PM)</option>
                    <option value="extreme" ${ef.intensity === "extreme" ? "selected" : ""}>Extrema (+3 / 6–9 PM)</option>
                  </select>
                </label>
                <label class="ec-field"><span>Escopo / Condição</span><input class="ec-input" type="text" value="${escapeHtml(ef.scope)}" /></label>
              </div>
            </article>
          `
            )
            .join("")}
        </section>

        <section class="ec-panel" data-component-id="CMP-MAN-03">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">6 Dimensões Independentes</h2>
            <span class="ec-panel-code">DIM-06</span>
          </div>
          <div class="ec-form-grid ec-cols-3">
            <label class="ec-field"><span>Alcance</span><select class="ec-select"><option selected>Pessoal</option><option>Imediata</option><option>Curta</option><option>Média</option></select></label>
            <label class="ec-field"><span>Área</span><select class="ec-select"><option selected>Alvo Único</option><option>Grupo</option><option>Área Pequena</option></select></label>
            <label class="ec-field"><span>Duração</span><select class="ec-select"><option selected>Instantânea</option><option>Rodada</option><option>Cena</option></select></label>
            <label class="ec-field"><span>Ativação</span><select class="ec-select"><option selected>Passiva</option><option>Ação Principal</option><option>Reação</option></select></label>
            <label class="ec-field"><span>Controle</span><input class="ec-input" type="text" value="${escapeHtml(man.dimensions.control)}" /></label>
            <label class="ec-field"><span>Versatilidade</span><input class="ec-input" type="text" value="${escapeHtml(man.dimensions.versatility)}" /></label>
          </div>
        </section>

        <section class="ec-pm-calc" data-component-id="CMP-MAN-03">
          <div class="ec-toolbar-row">
            <div class="ec-tags-row">
              <strong style="font-size:13px">Calculadora de PM Sugerido</strong>
              <span class="ec-badge is-soft-danger">Sugerido: ${suggested} PM</span>
            </div>
            <button type="button" class="ec-btn ec-btn-xs" data-act="manApplySuggestedPm" data-val="${suggested}">
              ${ICONS.check}<span>Aplicar ${suggested} PM</span>
            </button>
          </div>
          <div class="ec-form-grid ec-cols-3">
            <label class="ec-field"><span>Controle (PM)</span>
              <select class="ec-select" data-man-calc="controlTier">
                <option value="standard" ${man.pmCalc.controlTier === "standard" ? "selected" : ""}>Padrão (+0)</option>
                <option value="refined" ${man.pmCalc.controlTier === "refined" ? "selected" : ""}>Refinado (+1)</option>
              </select>
            </label>
            <label class="ec-field"><span>Versatilidade (PM)</span>
              <select class="ec-select" data-man-calc="versatilityTier">
                <option value="single" ${man.pmCalc.versatilityTier === "single" ? "selected" : ""}>Única (+0)</option>
                <option value="broad" ${man.pmCalc.versatilityTier === "broad" ? "selected" : ""}>Ampla (+1)</option>
                <option value="veryBroad" ${man.pmCalc.versatilityTier === "veryBroad" ? "selected" : ""}>Muito Ampla (+2)</option>
              </select>
            </label>
            <label class="ec-field"><span>Limitação (PM)</span>
              <select class="ec-select" data-man-calc="limitationTier">
                <option value="none" ${man.pmCalc.limitationTier === "none" ? "selected" : ""}>Nenhuma (+0)</option>
                <option value="moderate" ${man.pmCalc.limitationTier === "moderate" ? "selected" : ""}>Moderada (−1)</option>
                <option value="severe" ${man.pmCalc.limitationTier === "severe" ? "selected" : ""}>Severa (−2)</option>
              </select>
            </label>
          </div>
          <ul class="ec-pm-breakdown">
            <li class="ec-pm-row"><span>Efeitos ativos selecionados</span><strong>+${basePm} PM</strong></li>
            <li class="ec-pm-row"><span>Controle &amp; Versatilidade</span><strong>+${ctrlPm + versPm} PM</strong></li>
            <li class="ec-pm-row"><span>Limitação declarada</span><strong>${limPm} PM</strong></li>
            <li class="ec-pm-row" style="border-top:1px solid var(--s-line);padding-top:4px"><strong style="color:var(--s-text)">Total Consultivo</strong><strong style="color:var(--s-accent-bright)">${suggested} PM</strong></li>
          </ul>
        </section>
      </div>
    `;

    return wrapWindow(themeId, `Manifestação: ${man.name}`, "ITEM-MAN", body);
  }

  // ---- SUPERFÍCIE 4: CARDS DE CHAT & COMBATE ----
  function renderChatLog(chat, themeId, helpers) {
    const { ICONS, wrapWindow } = helpers;
    const isProposal = helpers.specMode === "proposal" || helpers.specMode === "v31";
    const isV31 = helpers.specMode === "v31";
    const defTarget = isProposal ? 16 : 12;
    const body = `
      <div class="ec-chat-stream" data-scroll-key="chat-stream">
        <!-- Card 1: Ataque e Dano Completo -->
        <div class="ec-chat-msg" data-component-id="CMP-CHT-01">
          <div class="ec-chat-msg-meta"><strong>Helena Vance</strong><span>agora</span></div>
          <article class="ec-chat-card">
            <header class="ec-chat-card-head">
              <span class="ec-chat-subtitle">ATAQUE E DANO · ${isProposal ? "2D10" : "2D6"}</span>
              <span class="ec-chat-title">Pistola de Serviço (9mm)</span>
              <div class="ec-tags-row">
                <span class="ec-badge">Físico</span>
                ${isV31 ? renderDamageBadgesHtml(["BA"]) : ""}
                <span class="ec-badge">Média</span>
                <span class="ec-badge ${chat.attackApplied ? "is-good" : "is-warn"}">${chat.attackApplied ? "Aplicado" : "Dano rolado"}</span>
                ${isProposal ? `<span class="ec-badge is-good">CRÍTICO 19–20</span>` : `<span class="ec-badge is-soft-danger">Ataque Adicional −2</span>`}
              </div>
            </header>

            <div class="ec-chat-target">
              <span>Alvo: <strong>Sentinela do Eco</strong> · Def. Física: <strong>${defTarget}</strong></span>
              <span>LR Alvo: <strong>12</strong> · <strong style="color:var(--s-accent-bright)">Debil. 24</strong></span>
            </div>

            <div class="ec-chat-dice-row">
              <div class="ec-chat-faces">
                <span class="ec-die ${isProposal ? "is-crit" : ""}">${isProposal ? "9" : "5"}</span>
                <span class="ec-die ${isProposal ? "is-crit" : ""}">${isProposal ? "10" : "6"}</span>
              </div>
              <div class="ec-chat-total is-hit">
                <span>ATAQUE</span>
                <strong>${isProposal ? "24" : "14"}</strong>
              </div>
            </div>

            <ul class="ec-chat-breakdown">
              <li><span>Reflexos</span><strong>+3</strong></li>
              <li><span>Pontaria</span><strong>+2</strong></li>
              ${isProposal ? "" : `<li class="is-pen"><span>Ataque Adicional</span><strong>−2</strong></li>`}
            </ul>

            <div class="ec-tags-row">
              <span class="ec-badge is-good">${isProposal ? "ACERTO CRÍTICO (19)" : "ACERTO"}</span>
              <span class="ec-badge">${isProposal ? "Shifts: +8 · Let. 5 (+5)" : "Shifts: +2 · Let. 5 (+2)"}</span>
            </div>

            <div class="ec-chat-dmg-sep">
              <div class="ec-chat-dice-row">
                <div class="ec-chat-faces">
                  ${isProposal
                    ? `<span class="ec-die is-damage">6</span><span class="ec-die is-damage">4</span><span class="ec-die is-damage">7</span><span class="ec-die is-damage">5</span>`
                    : `<span class="ec-die is-damage">4</span><span class="ec-die is-damage">5</span>`}
                </div>
                <div class="ec-chat-total is-damage">
                  <span>DANO</span>
                  <strong>${isProposal ? "28" : "12"}</strong>
                </div>
              </div>
              <ul class="ec-chat-breakdown">
                <li><span>${isProposal ? "Dados da Arma (4d8 — Crítico 2×)" : "Dados da Arma (2d8)"}</span><strong>${isProposal ? "22" : "9"}</strong></li>
                <li><span>Dano Fixo ${isProposal ? "(não dobra)" : ""}</span><strong>+1</strong></li>
                <li><span>${isProposal ? "Shifts (5 · Let. 5)" : "Shifts (2 · Let. 5)"}</span><strong>${isProposal ? "+5" : "+2"}</strong></li>
              </ul>
              <div class="ec-chat-resolved">
                <strong>${isProposal ? "Dano 28 · GOLPE DEBILITANTE (≥ 24) · Incapacitado" : "Dano 12 · Acima do LR (12) · −1 PV"}</strong>
              </div>
              ${
                chat.attackApplied
                  ? `<div class="ec-alert-box is-good">${ICONS.check}<span>Aplicado em Sentinela do Eco</span></div>`
                  : `<div class="ec-chat-split">
                      <button type="button" class="ec-btn ec-btn-primary" data-act="chatApplyAttack">${ICONS.shield}<span>${isProposal ? "Aplicar Debilitante" : "Aplicar −1 PV"}</span></button>
                      <button type="button" class="ec-icon-btn" data-act="demoAction" data-msg="Configurar aplicação manual de consequência/dano" title="Configurar aplicação">${ICONS.sliders}</button>
                    </div>`
              }
            </div>
          </article>
        </div>

        <!-- Card 2: Teste com Crítico Natural -->
        <div class="ec-chat-msg" data-component-id="CMP-CHT-02">
          <div class="ec-chat-msg-meta"><strong>Helena Vance</strong><span>2m atrás</span></div>
          <article class="ec-chat-card">
            <header class="ec-chat-card-head">
              <span class="ec-chat-subtitle">TESTE ${isProposal ? "2D10" : "2D6"}</span>
              <span class="ec-chat-title">Investigação (INT) · CD ${isProposal ? "18" : "14"}</span>
            </header>
            <div class="ec-chat-dice-row">
              <div class="ec-chat-faces">
                <span class="ec-die is-crit">${isProposal ? "10" : "6"}</span>
                <span class="ec-die is-crit">${isProposal ? "9" : "6"}</span>
              </div>
              <div class="ec-chat-total is-hit">
                <span>TOTAL</span>
                <strong>${isProposal ? "24" : "17"}</strong>
              </div>
            </div>
            <div class="ec-alert-box is-good">${ICONS.sparkles}<span><strong>${isProposal ? "CRÍTICO NATURAL (19)" : "CRÍTICO (6, 6)"}</strong> · ${isProposal ? "Sucesso Automático (+6 Shifts · sem dado extra)" : "Sucesso com +3 Shifts"}</span></div>
            <ul class="ec-chat-breakdown">
              <li><span>Intelecto</span><strong>+2</strong></li>
              <li><span>Investigação</span><strong>+3</strong></li>
            </ul>
            <button type="button" class="ec-btn ec-btn-xs" data-act="chatTogglePdReroll">
              ${ICONS.bolt}<span>${chat.pdRerolled ? "Rerrolado com 1 PD" : "Rerrolar com 1 PD"}</span>
            </button>
          </article>
        </div>

        <!-- Card 3: Death Save 1d20 in-place -->
        <div class="ec-chat-msg" data-component-id="CMP-CHT-03">
          <div class="ec-chat-msg-meta"><strong>Arthur Pendelton</strong><span>4m atrás</span></div>
          <article class="ec-chat-card">
            <header class="ec-chat-card-head">
              <span class="ec-chat-subtitle">DEATH SAVE · 1D20</span>
              <span class="ec-chat-title">Arthur Pendelton</span>
              <div class="ec-tags-row">
                <span class="ec-badge ${chat.deathSaveRegistered ? "is-good" : "is-warn"}">${chat.deathSaveRegistered ? "Registrado" : "Pendente"}</span>
              </div>
            </header>
            <div class="ec-chat-dice-row">
              <div class="ec-chat-faces"><span class="ec-die is-d20">14</span></div>
              <div class="ec-chat-total is-hit"><span>1D20</span><strong>14</strong></div>
            </div>
            <span class="ec-item-meta">Resultado: <strong style="color:var(--s-good)">Sucesso</strong></span>
            ${
              chat.deathSaveRegistered
                ? `<div class="ec-ds-tracker" data-component-id="CMP-CHT-03">
                    <div class="ec-ds-tracker-head">
                      ${ICONS.check}
                      <span>Death Save registrado na ficha</span>
                    </div>
                    <div class="ec-ds-tracker-rows">
                      <div class="ec-ds-tracker-row">
                        <span class="ec-ds-tracker-label">Sucessos</span>
                        <div class="ec-ds-tracker-pips">
                          <span class="ec-ds-pip is-suc is-filled"></span>
                          <span class="ec-ds-pip is-suc is-filled"></span>
                          <span class="ec-ds-pip is-suc"></span>
                        </div>
                        <span class="ec-ds-tracker-count">2 / 3</span>
                      </div>
                      <div class="ec-ds-tracker-row">
                        <span class="ec-ds-tracker-label">Falhas</span>
                        <div class="ec-ds-tracker-pips">
                          <span class="ec-ds-pip is-fail is-filled"></span>
                          <span class="ec-ds-pip is-fail is-filled"></span>
                          <span class="ec-ds-pip is-fail"></span>
                        </div>
                        <span class="ec-ds-tracker-count">2 / 3</span>
                      </div>
                    </div>
                  </div>`
                : `<div style="display:flex;flex-direction:column;gap:4px">
                    <button type="button" class="ec-btn ec-btn-primary ec-btn-xs" data-act="chatRegisterDs">${ICONS.check}<span>Registrar Death Save</span></button>
                    <button type="button" class="ec-btn ec-btn-xs" data-act="demoAction" data-msg="Rerrolar Death Save gastando 2 PD">${ICONS.rotate}<span>Rerrolar (2 PD)</span></button>
                  </div>`
            }
          </article>
        </div>
      </div>
    `;

    return wrapWindow(themeId, "Log de Chat (Coluna Lateral ~280px)", "CHAT-LOG", body);
  }

  // ---- SUPERFÍCIE 5: ARENA DE DUELOS (10 MOMENTUM) ----
  function renderDuelArena(duel, themeId, helpers) {
    const { ICONS, wrapWindow } = helpers;
    const isProposal = helpers.specMode === "proposal";
    const tensionLimit = isProposal ? 9 : 6;

    function renderDuelistPanel(side, d) {
      const momPips = Array.from({ length: 10 }, (_, i) => {
        const n = i + 1;
        return `<span class="ec-m-pip is-mom ${n <= d.momentum ? "is-filled" : ""} ${n === 3 ? "is-m3" : ""} ${n === 5 ? "is-m5" : ""}" title="${n}/10${n === 3 ? " (Marco +1)" : n === 5 ? " (Marco +2)" : ""}"></span>`;
      }).join("");
      const tensPips = Array.from({ length: tensionLimit }, (_, i) => {
        const n = i + 1;
        return `<span class="ec-m-pip is-tens ${n <= d.tension ? "is-filled" : ""}" title="Tensão ${n}/${tensionLimit}"></span>`;
      }).join("");
      const stageBonus = d.momentum >= 5 ? 2 : d.momentum >= 3 ? 1 : 0;

      return `
        <section class="ec-duelist ${d.priority ? "has-priority" : ""}" data-component-id="CMP-DUE-02">
          <div class="ec-toolbar-row">
            <div>
              <strong style="font-size:14px">${escapeHtml(d.name)}</strong>
              <div class="ec-item-meta">${escapeHtml(d.competency)}</div>
            </div>
            <div class="ec-tags-row">
              <span class="ec-badge">Init. ${d.baseInit}</span>
              ${d.priority ? `<span class="ec-badge is-danger">PRIORIDADE</span>` : ""}
              ${stageBonus ? `<span class="ec-badge is-good">Vantagem +${stageBonus}</span>` : ""}
            </div>
          </div>

          <div class="ec-track-grid">
            <div class="ec-track-box">
              <div class="ec-track-head"><span>Momentum ${d.momentum}/10</span><span>3:+1 · 5:+2</span></div>
              <div class="ec-track-pips">${momPips}</div>
            </div>
            <div class="ec-track-box">
              <div class="ec-track-head"><span>Tensão ${d.tension}/${tensionLimit}</span></div>
              <div class="ec-track-pips">${tensPips}</div>
            </div>
          </div>

          <div class="ec-choice-box">
            ${
              d.locked
                ? `<div class="ec-locked-notice">${ICONS.lock}<span>Escolha Secreta Travada</span></div>`
                : `
              <span class="ec-label">Postura Secreta (Jokenpô)</span>
              <div class="ec-choice-row">
                ${[
                  { id: "aggressive", label: "Agressiva" },
                  { id: "defensive", label: "Defensiva" },
                  { id: "technical", label: "Técnica" }
                ]
                  .map(
                    (st) => `<button type="button" class="ec-btn ec-btn-xs ${d.stance === st.id ? "ec-btn-primary" : ""}" data-act="duelStance" data-side="${side}" data-val="${st.id}">${st.label}</button>`
                  )
                  .join("")}
              </div>
              <span class="ec-label">Aposta Secreta</span>
              <div class="ec-choice-row">
                ${[
                  { id: 0, label: "Prudente (+0)" },
                  { id: 1, label: "Determ. (+1T/+2)" },
                  { id: 2, label: "Temer. (+2T/+4)" }
                ]
                  .map(
                    (bd) => `<button type="button" class="ec-btn ec-btn-xs ${d.bid === bd.id ? "ec-btn-primary" : ""}" data-act="duelBid" data-side="${side}" data-val="${bd.id}">${bd.label}</button>`
                  )
                  .join("")}
              </div>
              <button type="button" class="ec-btn ec-btn-primary" data-act="duelLock" data-side="${side}">
                ${ICONS.check}<span>Confirmar Escolha Secreta</span>
              </button>
            `
            }
          </div>
        </section>
      `;
    }

    const body = `
      <div class="ec-scroll-body" data-scroll-key="duel-body">
        <header class="ec-duel-bar" data-component-id="CMP-DUE-01">
          <div class="ec-tags-row">
            <span class="ec-dossier-tag"><span class="ec-tag-accent">${isProposal ? "2D10 · TENSÃO 9" : "2D6 · TENSÃO 6"}</span> · TROCA ${duel.round}</span>
            <span class="ec-badge">Aguardando Escolhas</span>
            ${isProposal ? `<span class="ec-badge is-good" title="Regras v3.0 (D3–D5, D8): Empates e Críticos simultâneos (19–20) concedem +1 ambos; 10M simultâneos vão para Troca de Desempate 2d10.">Empate / Crítico Duplo: +1 · D8: T9</span>` : ""}
          </div>
          <div class="ec-duel-actions">
            <button type="button" class="ec-btn ec-btn-xs ${duel.mode === "active" ? "is-active" : ""}" data-act="duelToggleMode">
              ${duel.mode === "active" ? "Ver Tela de Setup" : "Voltar à Troca Ativa"}
            </button>
            <button type="button" class="ec-btn ec-btn-xs" data-act="duelToggleShow">${duel.showToAll ? "Visível p/ Todos" : "Oculto"}</button>
            <button type="button" class="ec-btn ec-btn-xs" data-act="duelToggleChat">${duel.publishChat ? "Chat: ON" : "Chat: OFF"}</button>
            <button type="button" class="ec-btn ec-btn-xs" data-act="duelUnlockAll">Destravar Troca</button>
            <span class="ec-action-sep" aria-hidden="true"></span>
            <button type="button" class="ec-btn ec-btn-ghost ec-btn-xs" style="color:var(--s-accent-bright)" data-act="demoAction" data-msg="Confirmar encerramento e início de Novo Duelo">Novo Duelo</button>
          </div>
        </header>

        ${
          duel.mode === "setup"
            ? `
          <section class="ec-panel">
            <div class="ec-panel-head"><h2 class="ec-panel-title">Iniciar Protocolo de Duelo</h2><span class="ec-panel-code">SETUP</span></div>
            <p class="ec-muted-text">Selecione os dois duelistas e suas competências. A Iniciativa-base é rolada uma única vez no início.</p>
            <div class="ec-form-grid ec-cols-2">
              <div class="ec-panel">
                <span class="ec-label">Duelista A</span>
                <select class="ec-select"><option selected>Helena Vance</option><option>Arthur Pendelton</option></select>
                <div class="ec-form-grid ec-cols-2">
                  <select class="ec-select"><option selected>Reflexos</option><option>Físico</option></select>
                  <select class="ec-select"><option selected>Pontaria</option><option>Armas Brancas</option></select>
                </div>
              </div>
              <div class="ec-panel">
                <span class="ec-label">Duelista B</span>
                <select class="ec-select"><option selected>Sentinela do Eco</option><option>Viktor Cross</option></select>
                <div class="ec-form-grid ec-cols-2">
                  <select class="ec-select"><option selected>Bônus NPC (+5)</option></select>
                  <select class="ec-select"><option selected>Armas Brancas</option></select>
                </div>
              </div>
            </div>
            <div class="ec-toolbar-row">
              <div class="ec-tags-row">
                <label class="ec-checkbox"><input type="checkbox" checked /><span>Mostrar para Todos (espectadores)</span></label>
                <label class="ec-checkbox"><input type="checkbox" checked /><span>Publicar resumos no Chat</span></label>
              </div>
              <button type="button" class="ec-btn ec-btn-primary" data-act="duelToggleMode">${ICONS.swords}<span>Iniciar Duelo</span></button>
            </div>
          </section>
        `
            : `
          ${
            duel.showPopup
              ? `<aside class="ec-duel-popup">
                  <div class="ec-tags-row">
                    <span class="ec-badge is-good">TROCA 2 · VENCEDORA</span>
                    <strong>Helena Vance (+2 Momentum)</strong>
                    <span class="ec-badge">15 × 12</span>
                    <span class="ec-item-meta">Mom. 5–3 · Tens. 2–3</span>
                  </div>
                  <button type="button" class="ec-icon-btn is-sm" data-act="duelDismissPopup" title="Fechar aviso">✕</button>
                </aside>`
              : ""
          }

          <div class="ec-duel-grid">
            ${renderDuelistPanel("A", duel.duelistA)}
            <div class="ec-duel-center">
              <span class="ec-duel-vs">VS</span>
              <span class="ec-item-meta">Agr &gt; Téc &gt; Def &gt; Agr (+2)</span>
            </div>
            ${renderDuelistPanel("B", duel.duelistB)}
          </div>

          <section class="ec-panel" data-component-id="CMP-DUE-03">
            <div class="ec-panel-head">
              <h2 class="ec-panel-title">Histórico das Trocas (${duel.history.length})</h2>
              <span class="ec-panel-code">LOG</span>
            </div>
            <ul class="ec-item-list">
              ${duel.history
                .map(
                  (h) => `
                <li class="ec-item-row ec-history-row">
                  <div class="ec-tags-row">
                    <span class="ec-badge">T${h.round}</span>
                    <span class="ec-badge is-good">${escapeHtml(h.winner)} (+${h.gain} Mom. · Δ+${h.margin})</span>
                    <span class="ec-badge">${h.scoreA} × ${h.scoreB}</span>
                    <span class="ec-item-meta">Mom. ${h.momAfter} · Tens. ${h.tensAfter}</span>
                  </div>
                  <p class="ec-muted-text" style="color:var(--s-text)">${escapeHtml(h.narrative)}</p>
                  <span class="ec-item-meta"><strong>A:</strong> ${escapeHtml(h.metaA)} · <strong>B:</strong> ${escapeHtml(h.metaB)}</span>
                </li>
              `
                )
                .join("")}
            </ul>
          </section>
        `
        }
      </div>
    `;

    return wrapWindow(themeId, "Arena de Duelo — Echoes 10 Momentum", "DUEL-10M", body);
  }

  // ---- SUPERFÍCIE 6: PAINEL TÁTICO ----
  function renderTacticalPanel(tac, themeId, helpers) {
    const { ICONS, wrapWindow, actor, isProposal } = helpers;
    const vt = actor ? Number(actor.tacticalAdvantage) || 0 : 0;
    const vtStrip = isProposal && actor
      ? `
        <div class="ec-panel" data-component-id="CMP-STS-06">
          <div class="ec-tac-adv-row">
            <div class="ec-tac-adv-status">
              <span class="ec-label">Vantagem Tática (${escapeHtml(actor.name)})</span>
              <span class="ec-tac-adv-val ${vt > 0 ? "is-active" : ""}">${vt > 0 ? `+${vt}` : "0"}</span>
            </div>
            <div class="ec-tac-adv-actions">
              <button type="button" class="ec-btn ec-btn-xs ec-btn-primary" data-act="openModal" data-dlg="tacticalAnalysis">${ICONS.crosshair}<span>Realizar Análise</span></button>
              ${vt > 0 ? `<button type="button" class="ec-btn ec-btn-xs ec-btn-ghost" data-act="clearTacticalAdv" title="Remover vantagem ou encerrar cena">Remover</button>` : ""}
            </div>
          </div>
        </div>`
      : "";

    const body = `
      <div class="ec-scroll-body" data-scroll-key="tac-body">
        <div class="ec-summary-strip">
          <div class="ec-tags-row">
            <span class="ec-dossier-tag"><span class="ec-tag-accent">COMBAT TRACKER</span></span>
            <strong>Rodada ${tac.round} · Turno ${tac.turn}</strong>
          </div>
          <span class="ec-item-meta">Regras explícitas · Flanco e Engajamento sincronizados</span>
        </div>

        ${vtStrip}

        <section class="ec-panel" data-component-id="CMP-TAC-01">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Combatentes (${tac.combatants.length})</h2>
            <span class="ec-panel-code">OPS-GRID</span>
          </div>
          <ul class="ec-item-list">
            ${tac.combatants
              .map(
                (c) => `
              <li class="ec-item-row ec-tac-row ${c.active ? "is-active-turn" : ""}">
                <div class="ec-item-main">
                  <div class="ec-item-title-row">
                    <span class="ec-item-title">${escapeHtml(c.name)}</span>
                    ${c.active ? `<span class="ec-badge is-danger">TURNO ATIVO</span>` : ""}
                    <span class="ec-badge">${escapeHtml(c.team)}</span>
                    <span class="ec-badge">Init ${c.init}</span>
                    <span class="ec-badge">Mov ${c.move}</span>
                    ${c.flankBonus ? `<span class="ec-badge is-soft-danger">Flanqueado +${c.flankBonus}</span>` : ""}
                  </div>
                  <div class="ec-tac-controls">
                    <button type="button" class="ec-res-toggle ${c.res.mainActionUsed ? "is-used" : ""}" data-act="tacToggleRes" data-id="${c.id}" data-res="mainActionUsed"><span class="ec-res-dot"></span><span>Ação</span></button>
                    <button type="button" class="ec-res-toggle ${c.res.movementUsed ? "is-used" : ""}" data-act="tacToggleRes" data-id="${c.id}" data-res="movementUsed"><span class="ec-res-dot"></span><span>Movimento</span></button>
                    <button type="button" class="ec-res-toggle ${c.res.reactionUsed ? "is-used" : ""}" data-act="tacToggleRes" data-id="${c.id}" data-res="reactionUsed"><span class="ec-res-dot"></span><span>Reação</span></button>
                    <button type="button" class="ec-btn ec-btn-xs" data-act="demoAction" data-msg="Corrida executada por ${c.name}">Corrida</button>
                    <button type="button" class="ec-btn ec-btn-xs" data-act="demoAction" data-msg="Recuo Cuidadoso por ${c.name}">Recuo Cuidadoso</button>
                    ${c.engagedWith.length ? `<button type="button" class="ec-btn ec-btn-ghost ec-btn-xs" data-act="demoAction" data-msg="Recuo Descuidado (provoca AoO) por ${c.name}">Recuo Descuidado</button>` : ""}
                  </div>
                  ${c.engagedWith.length ? `<span class="ec-item-meta">Engajado com: <strong>${c.engagedWith.map(escapeHtml).join(", ")}</strong></span>` : ""}
                </div>
                <div class="ec-row-actions">
                  <button type="button" class="ec-icon-btn is-sm is-roll" data-act="demoAction" data-msg="Rolar Iniciativa de ${c.name}" title="Iniciativa">${ICONS.dice}</button>
                  <button type="button" class="ec-icon-btn is-sm" data-act="tacResetRes" data-id="${c.id}" title="Resetar A/M/R">${ICONS.rotate}</button>
                </div>
              </li>
            `
              )
              .join("")}
          </ul>
        </section>

        <section class="ec-panel" data-component-id="CMP-TAC-02">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Engajamentos Explícitos &amp; Ataque de Oportunidade</h2>
            <span class="ec-panel-code">ENG-AOO</span>
          </div>
          <div class="ec-tags-row">
            ${tac.engagements
              .map(
                (eng) => `
              <span class="ec-effect-chip">
                <span>${escapeHtml(eng.a)} ⇄ ${escapeHtml(eng.b)} (Flanco +${eng.flank})</span>
                <button type="button" class="ec-icon-btn is-sm" style="width:18px;height:18px;border:0;background:transparent" data-act="tacRemoveEng" data-id="${eng.id}" title="Remover engajamento">✕</button>
              </span>
            `
              )
              .join("")}
          </div>
          <div class="ec-form-grid ec-cols-3">
            <label class="ec-field"><span>Reator (Reação)</span><select class="ec-select"><option>Sentinela do Eco</option><option>Helena Vance</option></select></label>
            <label class="ec-field"><span>Alvo em Recuo</span><select class="ec-select"><option>Arthur Pendelton</option><option>Helena Vance</option></select></label>
            <div class="ec-field" style="justify-content:flex-end">
              <button type="button" class="ec-btn ec-btn-primary" data-act="demoAction" data-msg="Ataque de Oportunidade disparado (consome Reação)">${ICONS.bolt}<span>Ataque de Oportunidade</span></button>
            </div>
          </div>
        </section>

        <section class="ec-panel" data-component-id="CMP-TAC-02">
          <div class="ec-panel-head">
            <h2 class="ec-panel-title">Faixas Abstratas Declaradas</h2>
            <span class="ec-panel-code">RANGE</span>
          </div>
          <div class="ec-tags-row">
            ${tac.ranges.map((r) => `<span class="ec-dim-chip">${escapeHtml(r.a)} ↔ ${escapeHtml(r.b)}: <strong>${escapeHtml(r.band)}</strong></span>`).join("")}
          </div>
        </section>
      </div>
    `;

    return wrapWindow(themeId, "Painel Tático — Echoes", "TAC-OPS", body);
  }

  // ---- SUPERFÍCIE 7: DIÁLOGOS AUXILIARES (DialogV2) ----
  // ---- SUPERFÍCIE 7 + MODAL COMPARTILHADO: DIÁLOGOS AUXILIARES ----
  function renderRollResultCard(res, ICONS, kind) {
    if (!res) return "";
    const isCrit = res.d1 === 6 && res.d2 === 6;
    const isFumble = res.d1 === 1 && res.d2 === 1;
    return `
      <article class="ec-chat-card" style="margin-top:4px">
        <header class="ec-chat-card-head">
          <span class="ec-chat-subtitle">${escapeHtml(res.subtitle)}</span>
          <span class="ec-chat-title">${escapeHtml(res.title)}</span>
          <div class="ec-tags-row">
            <span class="ec-badge ${res.success ? "is-good" : "is-danger"}">${res.outcomeLabel}</span>
            ${res.rerolled ? `<span class="ec-badge is-warn">Rerrolado (1 PD)</span>` : ""}
          </div>
        </header>
        <div class="ec-chat-dice-row">
          <div class="ec-chat-faces">
            <span class="ec-die ${isCrit ? "is-crit" : ""}">${res.d1}</span>
            <span class="ec-die ${isCrit ? "is-crit" : ""}">${res.d2}</span>
          </div>
          <div class="ec-chat-total ${res.success ? "is-hit" : ""}">
            <span>TOTAL</span>
            <strong>${res.total}</strong>
          </div>
        </div>
        ${isCrit ? `<div class="ec-alert-box is-good">${ICONS.sparkles}<span><strong>CRÍTICO (6, 6)</strong> · Sucesso automático (+5 Shifts)</span></div>` : ""}
        ${isFumble ? `<div class="ec-alert-box is-error">${ICONS.alert}<span><strong>FALHA CRÍTICA (1, 1)</strong></span></div>` : ""}
        <ul class="ec-chat-breakdown">
          ${res.breakdown.map((b) => `<li class="${b.val < 0 ? "is-pen" : ""}"><span>${escapeHtml(b.label)}</span><strong>${signed(b.val)}</strong></li>`).join("")}
        </ul>
        ${res.extraNote ? `<div class="ec-chat-resolved">${escapeHtml(res.extraNote)}</div>` : ""}
        ${
          !res.rerolled
            ? `<button type="button" class="ec-btn ec-btn-xs" data-act="rerollDialogResult" data-kind="${kind}">
                ${ICONS.bolt}<span>Rerrolar com 1 PD${res.advantageBonus ? ` (preserva +${res.advantageBonus} VT)` : ""}</span>
              </button>`
            : ""
        }
      </article>
    `;
  }

  function renderDialogContent(active, dlgs, DATA, ICONS, opts = {}) {
    const actor = opts.actor;
    const ally = opts.ally;
    const isProposal = opts.isProposal !== false;
    const vt = actor ? Number(actor.tacticalAdvantage) || 0 : 0;

    if (active === "roll") {
      const r = dlgs.roll;
      const attrObj = DATA.ATTRIBUTES.find((a) => a.id === r.attr) || DATA.ATTRIBUTES[1];
      const skillObj = DATA.SKILLS.find((s) => s.id === r.skill) || DATA.SKILLS[9];
      const attrVal = actor ? (actor.attributes[attrObj.id] || 0) : 3;
      const skillVal = actor ? (actor.skills[skillObj.id] || 0) : 3;
      const useAdv = isProposal && vt > 0 && Boolean(r.useAdvantage);
      const totalMod = attrVal + skillVal + Number(r.situational) + (r.includeMan ? 1 : 0) + (r.applySeq ? -2 : 0) + (useAdv ? vt : 0);
      const diceLabel = isProposal ? "2d10" : "2d6";
      const diffOptions = isProposal ? DATA.DIFFICULTIES_V3 : DATA.DIFFICULTIES_V2;
      const curDiff = diffOptions.some((d) => String(d.value) === String(r.diff)) ? Number(r.diff) : (isProposal ? 16 : 11);

      return {
        title: `Rolagem de Teste ${diceLabel} (DialogV2)`,
        inner: `
          <div class="ec-form-grid ec-cols-2">
            <label class="ec-field"><span>Atributo</span>
              <select class="ec-select" data-dlg-roll-str="attr">
                ${DATA.ATTRIBUTES.map((at) => `<option value="${at.id}" ${r.attr === at.id ? "selected" : ""}>${at.label} (${signed(actor ? actor.attributes[at.id] : 3)})</option>`).join("")}
              </select>
            </label>
            <label class="ec-field"><span>Skill</span>
              <select class="ec-select" data-dlg-roll-str="skill">
                ${DATA.SKILLS.map((sk) => `<option value="${sk.id}" ${r.skill === sk.id ? "selected" : ""}>${sk.label} (${signed(actor ? actor.skills[sk.id] : 2)})</option>`).join("")}
              </select>
            </label>
            <label class="ec-field"><span>Dificuldade (CD)</span>
              <select class="ec-select" data-dlg-roll-str="diff">
                ${diffOptions.map((d) => `<option value="${d.value}" ${curDiff === d.value ? "selected" : ""}>${d.label}</option>`).join("")}
              </select>
            </label>
            <label class="ec-field"><span>Bônus Situacional</span>
              <input class="ec-input" type="number" value="${r.situational}" data-dlg-roll="situational" />
            </label>
          </div>
          ${
            isProposal && vt > 0
              ? `<div class="ec-panel" style="border-color:rgba(61,168,106,0.45)">
                  <label class="ec-checkbox">
                    <input type="checkbox" data-dlg-roll-bool="useAdvantage" ${useAdv ? "checked" : ""} />
                    <span>Utilizar <strong>Vantagem Tática (+${vt})</strong> — consumida ao rolar</span>
                  </label>
                </div>`
              : ""
          }
          <div class="ec-panel">
            <div class="ec-toolbar-row">
              <span class="ec-label">Manifestações Aplicáveis</span>
              <label class="ec-checkbox"><input type="checkbox" data-dlg-roll-bool="includeMan" ${r.includeMan ? "checked" : ""} /><span>Aplicar (+1)</span></label>
            </div>
            <label class="ec-checkbox"><input type="checkbox" data-dlg-roll-bool="applySeq" ${r.applySeq ? "checked" : ""} /><span>Aplicar penalidade de Sequela ativa (<strong>−2</strong>)</span></label>
            ${isProposal ? `<span class="ec-item-meta">Críticos 2d10: <strong>2–3</strong> falha automática · <strong>19–20</strong> sucesso automático (0 Shifts se abaixo da CD).</span>` : ""}
          </div>
          <div class="ec-preview-strip">
            <div>
              <span class="ec-label">Prévia da Fórmula</span>
              <div class="ec-item-meta">${attrObj.short} ${signed(attrVal)} · ${skillObj.label} ${signed(skillVal)}${useAdv ? ` · Vantagem Tática +${vt}` : ""}</div>
            </div>
            <span class="ec-preview-formula">${diceLabel} ${signed(totalMod)} · CD ${curDiff}</span>
          </div>
          ${renderRollResultCard(r.lastResult, ICONS, "roll")}
        `,
        footer: `
          <button type="button" class="ec-btn ec-btn-ghost" data-act="cancelDialog">Cancelar</button>
          <button type="button" class="ec-btn ec-btn-primary" data-act="execRollDialog">${ICONS.dice}<span>Rolar Teste (${diceLabel})</span></button>
        `
      };
    }

    if (active === "attack") {
      const a = dlgs.attack;
      const useAdv = isProposal && vt > 0 && Boolean(a.useAdvantage);
      const baseAtk = actor ? ((actor.attributes.reflexes || 0) + (actor.skills.ranged || 0)) : 5;
      const atkBonus = baseAtk + (a.reckless ? 2 : 0) + (a.extraAttack ? -2 : 0) + (a.engaged ? -1 : 0) + (a.surprise ? 4 : 0) + Number(a.sitAtk) + (useAdv ? vt : 0);
      const diceLabel = isProposal ? "2d10" : "2d6";
      const targetDef = isProposal ? 16 : 12;

      return {
        title: `Ataque Contextual · ${diceLabel.toUpperCase()} (DialogV2)`,
        inner: `
          <div class="ec-summary-strip">
            <div>
              <strong>Pistola de Serviço (9mm)</strong>
              <div class="ec-item-meta">2d8 + 1 · Letalidade 5 · Físico · Alcance: Média · Arma Curta</div>
            </div>
            <span class="ec-badge">LR Alvo: 12 · Debil. 24</span>
          </div>
          <div class="ec-form-grid ec-cols-2">
            <label class="ec-field"><span>Alvo</span><select class="ec-select"><option selected>Sentinela do Eco (Def. ${targetDef})</option><option>— Sem alvo —</option></select></label>
            <label class="ec-field"><span>Distância do Alvo</span><select class="ec-select"><option>Imediata</option><option selected>Curta</option><option>Média</option><option>Longa (−2)</option></select></label>
          </div>
          ${
            isProposal && vt > 0
              ? `<div class="ec-panel" style="border-color:rgba(61,168,106,0.45)">
                  <label class="ec-checkbox">
                    <input type="checkbox" data-dlg-atk-bool="useAdvantage" ${useAdv ? "checked" : ""} />
                    <span>Utilizar <strong>Vantagem Tática (+${vt})</strong> — consumida ao atacar</span>
                  </label>
                </div>`
              : ""
          }
          <div class="ec-risk-box">
            <span class="ec-label" style="color:var(--s-accent-bright)">Risco Tático Elevado (Abre Guarda Alta)</span>
            <label class="ec-checkbox"><input type="checkbox" data-dlg-atk-bool="reckless" ${a.reckless ? "checked" : ""} /><span><strong>Ataque Inconsequente (+2 no acerto)</strong> — consome sua Guarda Alta imediatamente</span></label>
          </div>
          <div class="ec-panel">
            <span class="ec-label">Modificadores Situacionais</span>
            <label class="ec-checkbox"><input type="checkbox" data-dlg-atk-bool="extraAttack" ${a.extraAttack ? "checked" : ""} /><span>Ataque Adicional (−2 no acerto)</span></label>
            <label class="ec-checkbox"><input type="checkbox" data-dlg-atk-bool="engaged" ${a.engaged ? "checked" : ""} /><span>Engajado em corpo a corpo (<strong>−1</strong> Arma Curta)</span></label>
            <label class="ec-checkbox"><input type="checkbox" data-dlg-atk-bool="surprise" ${a.surprise ? "checked" : ""} /><span>Surpresa (+4 somente no acerto)</span></label>
            <label class="ec-checkbox"><input type="checkbox" data-dlg-atk-bool="armorApplicable" ${a.armorApplicable ? "checked" : ""} /><span>Armadura do alvo aplicável no LR</span></label>
          </div>
          <div class="ec-preview-strip">
            <div>
              <span class="ec-label">Ataque (${diceLabel})</span>
              <div class="ec-preview-formula">${diceLabel} ${signed(atkBonus)}</div>
              ${useAdv ? `<div class="ec-item-meta">Inclui Vantagem Tática (+${vt})</div>` : ""}
            </div>
            <div style="text-align:right">
              <span class="ec-label">Dano Base · Letalidade 5</span>
              <div class="ec-preview-formula">2d8 + 1</div>
              ${isProposal ? `<div class="ec-item-meta">Crítico (19–20): <strong>4d8 + 1</strong></div>` : ""}
            </div>
          </div>
          ${renderRollResultCard(a.lastResult, ICONS, "attack")}
        `,
        footer: `
          <button type="button" class="ec-btn ec-btn-ghost" data-act="cancelDialog">Cancelar</button>
          <button type="button" class="ec-btn ec-btn-primary" data-act="execAttackDialog">${ICONS.crosshair}<span>Executar Ataque</span></button>
        `
      };
    }

    if (active === "tacticalAnalysis") {
      const ta = dlgs.tacticalAnalysis;
      const intVal = actor ? (actor.attributes.intellect || 0) : 3;
      const skillObj = DATA.SKILLS.find((s) => s.id === ta.skill) || DATA.SKILLS[7];
      const skillVal = actor ? (actor.skills[skillObj.id] || 0) : 3;
      const totalMod = intVal + skillVal + (Number(ta.situational) || 0) + (ta.applySeq ? -2 : 0);
      const allyName = ally ? ally.name : "Marcus Cole";
      const selfName = actor ? actor.name : "Helena Vance";
      const pdNow = actor ? Number(actor.pd) || 0 : 3;
      const usedThisTurn = Boolean(actor && actor.tacticalAnalysisUsedThisTurn);

      return {
        title: "Análise Tática · 2d10 (DialogV2)",
        inner: `
          <div class="ec-summary-strip" data-component-id="CMP-DLG-04">
            <div>
              <strong>Criar Vantagem Tática</strong>
              <div class="ec-item-meta">Ação Livre · Custo: <strong>1 PD</strong> · Limite: <strong>1/turno</strong> em combate (fora de combate com autorização do GM)</div>
            </div>
            <span class="ec-badge ${pdNow > 0 ? "is-good" : "is-soft-danger"}">PD: ${pdNow}/3</span>
          </div>
          ${usedThisTurn ? `<div class="ec-alert-box is-warn">${ICONS.alert}<span>Análise Tática já utilizada neste turno. <button type="button" class="ec-btn ec-btn-xs" data-act="resetTacticalTurn">Simular Novo Turno</button></span></div>` : ""}
          <div class="ec-form-grid ec-cols-2">
            <label class="ec-field"><span>Skill Escolhida</span>
              <select class="ec-select" data-dlg-ta-str="skill">
                ${DATA.SKILLS.map((sk) => `<option value="${sk.id}" ${ta.skill === sk.id ? "selected" : ""}>${sk.label} (${signed(actor ? actor.skills[sk.id] : 2)})</option>`).join("")}
              </select>
            </label>
            <label class="ec-field"><span>Dificuldade (CD)</span>
              <select class="ec-select" data-dlg-ta-num="diff">
                ${DATA.DIFFICULTIES_V3.map((d) => `<option value="${d.value}" ${Number(ta.diff) === d.value ? "selected" : ""}>${d.label}</option>`).join("")}
              </select>
            </label>
            <label class="ec-field"><span>Beneficiário</span>
              <select class="ec-select" data-dlg-ta-str="beneficiary">
                <option value="self" ${ta.beneficiary === "self" ? "selected" : ""}>Próprio (${escapeHtml(selfName)})</option>
                <option value="ally" ${ta.beneficiary === "ally" ? "selected" : ""}>Aliado (${escapeHtml(allyName)})</option>
              </select>
            </label>
            <label class="ec-field"><span>Bônus Situacional</span>
              <input class="ec-input" type="number" value="${ta.situational}" data-dlg-ta-num="situational" />
            </label>
          </div>
          <div class="ec-panel">
            <label class="ec-checkbox"><input type="checkbox" data-dlg-ta-bool="applySeq" ${ta.applySeq ? "checked" : ""} /><span>Aplicar penalidade de Sequela ativa (<strong>−2</strong>)</span></label>
            <span class="ec-item-meta">Sucesso: <strong>+2</strong> · 4+ Shifts: <strong>+3</strong> · Crítico abaixo da CD: 0 Shifts (+2) · Falha consome 1 PD e preserva vantagem anterior · Não usa Vantagem Tática.</span>
          </div>
          <div class="ec-preview-strip">
            <div>
              <span class="ec-label">Prévia da Fórmula</span>
              <div class="ec-item-meta">INT ${signed(intVal)} · ${skillObj.label} ${signed(skillVal)}${ta.applySeq ? " · Sequela −2" : ""}</div>
            </div>
            <span class="ec-preview-formula">2d10 ${signed(totalMod)} · CD ${ta.diff}</span>
          </div>
          ${renderRollResultCard(ta.lastResult, ICONS, "tacticalAnalysis")}
        `,
        footer: `
          <button type="button" class="ec-btn ec-btn-ghost" data-act="cancelDialog">Cancelar</button>
          <button type="button" class="ec-btn ec-btn-primary" data-act="execTacticalAnalysis" ${pdNow <= 0 || usedThisTurn ? "disabled" : ""}>${ICONS.crosshair}<span>Rolar Análise Tática (−1 PD)</span></button>
        `
      };
    }

    // picker
    const p = dlgs.picker;
    const q = p.query.trim().toLowerCase();
    const filtered = DATA.EFFECT_CATALOG_SAMPLE.filter((item) => {
      const matchCat = p.category === "all" || item.cat === p.category;
      const matchQ = !q || item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
    return {
      title: "Biblioteca de 33 Efeitos (DialogV2)",
      inner: `
        <div class="ec-toolbar-row">
          <input class="ec-input" type="search" value="${escapeHtml(p.query)}" data-dlg-picker-search placeholder="Pesquisar efeitos (ex.: Defesa, Letalidade, Ataque)..." style="flex:1;min-width:200px" />
          <div class="ec-tags-row">
            <span class="ec-badge">Visíveis: ${filtered.length}/${DATA.EFFECT_CATALOG_SAMPLE.length}</span>
            <span class="ec-badge is-soft-danger">Selecionados: ${p.selected.length}</span>
          </div>
        </div>
        <div class="ec-tags-row">
          ${[
            { id: "all", label: "Todos" },
            { id: "amp", label: "Amplificação & Resistência" },
            { id: "off", label: "Ofensiva & Combate" },
            { id: "ctrl", label: "Controle & Utilidade" }
          ]
            .map((c) => `<button type="button" class="ec-btn ec-btn-xs ${p.category === c.id ? "ec-btn-primary" : ""}" data-act="pickerCat" data-val="${c.id}">${c.label}</button>`)
            .join("")}
        </div>
        <div class="ec-picker-grid">
          ${filtered
            .map((ef) => {
              const sel = p.selected.includes(ef.id);
              return `
              <label class="ec-picker-opt ${sel ? "is-selected" : ""}">
                <input type="checkbox" data-act="pickerToggle" data-id="${ef.id}" ${sel ? "checked" : ""} />
                <div class="ec-item-main">
                  <div class="ec-item-title-row">
                    <span class="ec-item-title">${escapeHtml(ef.label)}</span>
                    <span class="ec-auto-badge is-${ef.status}">${escapeHtml(ef.statusLabel)}</span>
                  </div>
                  <span class="ec-item-meta">${escapeHtml(ef.desc)}</span>
                </div>
              </label>
            `;
            })
            .join("")}
        </div>
      `,
      footer: `
        <button type="button" class="ec-btn ec-btn-ghost" data-act="cancelDialog">Cancelar</button>
        <button type="button" class="ec-btn ec-btn-primary" data-act="demoAction" data-msg="${p.selected.length} efeito(s) adicionado(s) à Manifestação">${ICONS.plus}<span>Adicionar Selecionados (${p.selected.length})</span></button>
      `
    };
  }

  function renderDialogs(dlgs, DATA, themeId, helpers) {
    const { ICONS, wrapWindow, actor, ally, isProposal } = helpers;
    const active = dlgs.activeDialog;
    const { title, inner, footer } = renderDialogContent(active, dlgs, DATA, ICONS, { actor, ally, isProposal });

    const body = `
      <div class="ec-subtabs">
        <button type="button" class="ec-btn ec-btn-xs ${active === "attack" ? "ec-btn-primary" : ""}" data-act="openDialogTab" data-dlg="attack">Ataque Contextual</button>
        <button type="button" class="ec-btn ec-btn-xs ${active === "roll" ? "ec-btn-primary" : ""}" data-act="openDialogTab" data-dlg="roll">Rolagem 2d6</button>
        ${isProposal ? `<button type="button" class="ec-btn ec-btn-xs ${active === "tacticalAnalysis" ? "ec-btn-primary" : ""}" data-act="openDialogTab" data-dlg="tacticalAnalysis">Análise Tática</button>` : ""}
        <button type="button" class="ec-btn ec-btn-xs ${active === "picker" ? "ec-btn-primary" : ""}" data-act="openDialogTab" data-dlg="picker">Seletor de 33 Efeitos</button>
      </div>
      <div class="ec-scroll-body" data-scroll-key="dlg-body" data-component-id="CMP-DLG-01">${inner}</div>
      <footer class="ec-dialog-footer">${footer}</footer>
    `;

    return wrapWindow(themeId, title, "DIALOG-V2", body);
  }

  function renderModalOverlay(active, dlgs, DATA, ICONS, opts) {
    const { title, inner, footer } = renderDialogContent(active, dlgs, DATA, ICONS, opts);
    return `
      <div class="ec-modal-backdrop" data-act="closeModalBackdrop">
        <div class="ec-modal-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
          <header class="ec-modal-head">
            <span>${escapeHtml(title)}</span>
            <button type="button" class="ec-icon-btn is-sm" data-act="cancelDialog" aria-label="Fechar">✕</button>
          </header>
          <div class="ec-modal-body">${inner}</div>
          <footer class="ec-modal-footer">${footer}</footer>
        </div>
      </div>
    `;
  }

  // ---- PC ABA 5 (v3.1): PROTEÇÕES, VULNERABILIDADES & IMUNIDADES ----
  function renderPcProtections(actor, ICONS, opts = {}) {
    const L = window.ECHOES_LUCIDE;
    const DATA = opts.DATA;
    const isGM = opts.isGM !== false;
    const affinities = Array.isArray(actor.defensiveAffinities) ? actor.defensiveAffinities : [];
    const form = opts.affinityForm || {
      editingId: null,
      name: "",
      kind: "protection",
      value: 2,
      nature: "physical",
      origin: "natural",
      sourceName: "Concessão GM",
      damageTags: ["BA"]
    };

    const natureLabels = { physical: "Física", mental: "Mental", both: "Ambas" };
    const originLabels = { equipment: "Equipamento", natural: "Natural", supernatural: "Sobrenatural" };
    const sourceBadge = (af) => {
      if (af.sourceType === "equip") return `<span class="ec-badge is-good">Equipamento · ${escapeHtml(af.sourceName || "Item")}</span>`;
      if (af.sourceType === "man") return `<span class="ec-badge is-warn">Manifestação · ${escapeHtml(af.sourceName || "Dom")}</span>`;
      return `<span class="ec-badge">Manual · ${escapeHtml(af.sourceName || "GM")}</span>`;
    };

    const intensityLabel = (af) => {
      if (af.kind === "protection") return `+${af.value} LR`;
      if (af.kind === "vulnerable") return `−2 LR (Vulnerável)`;
      if (af.kind === "severe") return `−4 LR (Severa)`;
      if (af.kind === "extreme") return `−4 LR · ×2 (Extrema)`;
      if (af.kind === "immune") return `Imune`;
      return "";
    };

    const renderAffinityGroup = (title, componentId, elementKey, list, emptyText) => `
      <section class="ec-panel" data-component-id="${componentId}">
        <div class="ec-panel-head">
          <h2 class="ec-panel-title ec-title-with-icon">
            ${L ? L.renderElementIcon(elementKey, { size: 15 }) : ICONS.shield}
            <span>${escapeHtml(title)} (${list.length})</span>
          </h2>
          <span class="ec-panel-code">${componentId}</span>
        </div>
        ${
          list.length === 0
            ? `<p class="ec-muted-text" style="margin:0">${escapeHtml(emptyText)}</p>`
            : `<ul class="ec-item-list">
                ${list
                  .map(
                    (af) => `
                  <li class="ec-item-row ${af.active === false ? "is-inactive" : ""}" data-affinity-id="${escapeHtml(af.id)}">
                    <div class="ec-item-main">
                      <div class="ec-item-title-row">
                        <span class="ec-item-title">${escapeHtml(af.name)}</span>
                        <span class="ec-badge ${af.kind === "protection" ? "is-good" : af.kind === "immune" ? "is-accent" : "is-danger"}">${escapeHtml(intensityLabel(af))}</span>
                        <span class="ec-badge">Escopo: ${escapeHtml(natureLabels[af.nature] || "Ambas")}</span>
                        <span class="ec-badge">${escapeHtml(originLabels[af.origin] || af.origin)}</span>
                        ${sourceBadge(af)}
                      </div>
                      <div class="ec-tags-row">${renderDamageBadgesHtml(af.damageTags)}</div>
                    </div>
                    <div class="ec-row-actions">
                      <button type="button" class="ec-icon-btn is-sm ${af.active !== false ? "is-active" : ""}" data-act="toggleAffinityActive" data-id="${escapeHtml(af.id)}" title="${af.active !== false ? "Desativar afinidade" : "Ativar afinidade"}">${ICONS.power}</button>
                      ${
                        af.sourceType === "manual"
                          ? `<button type="button" class="ec-icon-btn is-sm" data-act="editManualAffinity" data-id="${escapeHtml(af.id)}" title="Editar afinidade manual">${ICONS.edit}</button>
                             <button type="button" class="ec-icon-btn is-sm is-danger" data-act="deleteAffinity" data-id="${escapeHtml(af.id)}" title="Remover afinidade">${ICONS.trash}</button>`
                          : `<span class="ec-item-meta" title="Derivada de Equipamento ou Manifestação">Origem fixa</span>`
                      }
                    </div>
                  </li>`
                  )
                  .join("")}
              </ul>`
        }
      </section>
    `;

    const protections = affinities.filter((a) => a.kind === "protection");
    const vulnerabilities = affinities.filter((a) => ["vulnerable", "severe", "extreme"].includes(a.kind));
    const immunities = affinities.filter((a) => a.kind === "immune");

    const tagButtons = L
      ? L.DAMAGE_TYPES.map((dt) => {
          const checked = (form.damageTags || []).includes(dt.code);
          return `<button type="button" class="ec-tag-toggle ${checked ? "is-selected" : ""}" data-act="toggleFormDamageTag" data-code="${dt.code}" style="--dmg-color:${dt.color}" title="${escapeHtml(dt.label)} (${dt.code})">${L.renderDamageIcon(dt.code, { size: 12 })}<span>${dt.code}</span></button>`;
        }).join("")
      : "";

    return `
      <div class="ec-toolbar-row">
        <span class="ec-muted-text">Afinidades consolidadas por tipo de dano (maior proteção menos maior vulnerabilidade; imunidade prevalece). Alterações atualizam imediatamente as pílulas de LR no cabeçalho.</span>
        ${
          isGM
            ? `<button type="button" class="ec-btn ec-btn-primary ec-btn-xs" data-act="openAffinityForm">${ICONS.plus}<span>${form.open || form.editingId ? "Fechar Formulário" : "Nova Afinidade"}</span></button>`
            : `<span class="ec-badge is-warn">Visão Jogador (leitura de concessões manuais)</span>`
        }
      </div>

      ${
        isGM && (form.open || form.editingId)
          ? `<section class="ec-panel ec-affinity-editor" data-component-id="CMP-PRT-00">
              <div class="ec-panel-head">
                <h2 class="ec-panel-title">${form.editingId ? "Editar Afinidade Manual" : "Adicionar Afinidade Manual"}</h2>
                <span class="ec-panel-code">${form.editingId ? "EDIT-AF" : "NEW-AF"}</span>
              </div>
              <div class="ec-form-grid ec-cols-3">
                <label class="ec-field"><span>Nome</span><input class="ec-input" type="text" value="${escapeHtml(form.name)}" placeholder="Ex.: Resistência Térmica" data-af-form="name" /></label>
                <label class="ec-field"><span>Categoria</span>
                  <select class="ec-select" data-af-form="kind">
                    ${(DATA?.AFFINITY_KINDS || []).map((k) => `<option value="${k.id}" ${form.kind === k.id ? "selected" : ""}>${escapeHtml(k.label)}</option>`).join("")}
                  </select>
                </label>
                <label class="ec-field"><span>Valor (Proteção)</span><input class="ec-input" type="number" min="1" max="15" value="${Number(form.value) || 2}" data-af-form="value" ${form.kind !== "protection" ? "disabled" : ""} /></label>
                <label class="ec-field"><span>Escopo</span>
                  <select class="ec-select" data-af-form="nature">
                    ${(DATA?.AFFINITY_NATURES || []).map((n) => `<option value="${n.id}" ${form.nature === n.id ? "selected" : ""}>${escapeHtml(n.label)}</option>`).join("")}
                  </select>
                </label>
                <label class="ec-field"><span>Origem</span>
                  <select class="ec-select" data-af-form="origin">
                    ${(DATA?.AFFINITY_ORIGINS || []).map((o) => `<option value="${o.id}" ${form.origin === o.id ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
                  </select>
                </label>
                <label class="ec-field"><span>Fonte</span><input class="ec-input" type="text" value="${escapeHtml(form.sourceName)}" placeholder="Concessão GM / Traço" data-af-form="sourceName" /></label>
              </div>
              <div class="ec-field" style="margin-top:8px">
                <span>Tags de Dano</span>
                <div class="ec-tag-picker">${tagButtons}</div>
              </div>
              <div class="ec-toolbar-row" style="justify-content:flex-end;margin-top:8px">
                ${form.open || form.editingId ? `<button type="button" class="ec-btn ec-btn-ghost ec-btn-xs" data-act="cancelEditAffinity">Cancelar</button>` : ""}
                <button type="button" class="ec-btn ec-btn-primary ec-btn-xs" data-act="saveManualAffinity">${ICONS.plus}<span>${form.editingId ? "Salvar Alteração" : "Adicionar Afinidade"}</span></button>
              </div>
            </section>`
          : ""
      }

      ${renderAffinityGroup("Proteções", "CMP-PRT-01", "protections", protections, "Nenhuma proteção ativa.")}
      ${renderAffinityGroup("Vulnerabilidades", "CMP-PRT-02", "vulnerabilities", vulnerabilities, "Nenhuma vulnerabilidade ativa.")}
      ${renderAffinityGroup("Imunidades", "CMP-PRT-03", "immunities", immunities, "Nenhuma imunidade ativa.")}
    `;
  }

  // ---- PC ABA 6 (v3.1): SAÚDE (SEQUELAS & CICATRIZES, SEM MAPA CORPORAL) ----
  function renderPcHealth(actor, ICONS, opts = {}) {
    const L = window.ECHOES_LUCIDE;
    const DATA = opts.DATA;
    const sequelas = Array.isArray(actor.sequelas) ? actor.sequelas : [];
    const scars = Array.isArray(actor.scars) ? actor.scars : [];

    return `
      <div class="ec-toolbar-row">
        <span class="ec-muted-text">Registro dedicado de Sequelas ativas e Cicatrizes Permanentes (removidas do cabeçalho e da Biografia na v3.1).</span>
      </div>

      <section class="ec-panel" data-component-id="CMP-HLT-01">
        <div class="ec-panel-head">
          <h2 class="ec-panel-title ec-title-with-icon">
            ${L ? L.renderElementIcon("health", { size: 15 }) : ICONS.heartPulse}
            <span>Sequelas Ativas (${sequelas.length})</span>
          </h2>
          <button type="button" class="ec-btn ec-btn-primary ec-btn-xs" data-act="addSequela">${ICONS.plus}<span>Nova Sequela</span></button>
        </div>
        ${
          sequelas.length === 0
            ? `<p class="ec-muted-text" style="margin:0">Nenhuma sequela ativa registrada.</p>`
            : `<ul class="ec-item-list">
                ${sequelas
                  .map((seq) => {
                    const isMent = seq.kind === "mental";
                    const seqIcon = L ? L.renderElementIcon(isMent ? "sequelaMental" : "sequelaPhysical", { size: 15 }) : ICONS.alert;
                    return `
                    <li class="ec-item-row ec-health-row" data-seq-row="${escapeHtml(seq.id)}">
                      <div class="ec-health-icon" title="${isMent ? "Sequela Mental" : "Sequela Física"}">${seqIcon}</div>
                      <div class="ec-item-main">
                        <div class="ec-form-grid ec-cols-3">
                          <label class="ec-field"><span>Categoria</span>
                            <select class="ec-select" data-seq-id="${escapeHtml(seq.id)}" data-seq-field="kind">
                              <option value="physical" ${seq.kind === "physical" ? "selected" : ""}>Física</option>
                              <option value="mental" ${seq.kind === "mental" ? "selected" : ""}>Mental</option>
                            </select>
                          </label>
                          <label class="ec-field"><span>Localização</span>
                            <input class="ec-input" type="text" value="${escapeHtml(seq.location || "")}" data-seq-id="${escapeHtml(seq.id)}" data-seq-field="location" placeholder="Ex.: Ombro Esquerdo / Memória" />
                          </label>
                          <label class="ec-field"><span>Atributo Afetado</span>
                            <select class="ec-select" data-seq-id="${escapeHtml(seq.id)}" data-seq-field="affectedAttribute">
                              <option value="none" ${seq.affectedAttribute === "none" ? "selected" : ""}>Nenhum</option>
                              ${(DATA?.ATTRIBUTES || []).map((at) => `<option value="${at.id}" ${seq.affectedAttribute === at.id ? "selected" : ""}>${escapeHtml(at.label)}</option>`).join("")}
                            </select>
                          </label>
                        </div>
                        <label class="ec-field" style="margin-top:6px"><span>Descrição</span>
                          <input class="ec-input" type="text" value="${escapeHtml(seq.description || "")}" data-seq-id="${escapeHtml(seq.id)}" data-seq-field="description" placeholder="Descreva a sequela e seu contexto..." />
                        </label>
                      </div>
                      <div class="ec-row-actions">
                        <span class="ec-sequela-pen" title="Penalidade contextual">−2</span>
                        <button type="button" class="ec-icon-btn is-sm is-good" data-act="recoverSequela" data-seq-id="${escapeHtml(seq.id)}" title="Recuperar sequela">${ICONS.bandage}</button>
                        <button type="button" class="ec-icon-btn is-sm is-danger" data-act="deleteSequela" data-seq-id="${escapeHtml(seq.id)}" title="Remover sequela">${ICONS.trash}</button>
                      </div>
                    </li>`;
                  })
                  .join("")}
              </ul>`
        }
      </section>

      <section class="ec-panel" data-component-id="CMP-HLT-02">
        <div class="ec-panel-head">
          <h2 class="ec-panel-title ec-title-with-icon">
            ${L ? L.renderElementIcon("scars", { size: 15 }) : ICONS.bandage}
            <span>Cicatrizes Permanentes (${scars.length})</span>
          </h2>
          <button type="button" class="ec-btn ec-btn-xs" data-act="addScar">${ICONS.plus}<span>Nova Cicatriz</span></button>
        </div>
        ${
          scars.length === 0
            ? `<p class="ec-muted-text" style="margin:0">Nenhuma cicatriz permanente registrada.</p>`
            : `<ul class="ec-item-list">
                ${scars
                  .map(
                    (scar) => `
                  <li class="ec-item-row ec-health-row" data-scar-row="${escapeHtml(scar.id)}">
                    <div class="ec-health-icon" title="Cicatriz Permanente">${L ? L.renderElementIcon("scars", { size: 15 }) : ICONS.bandage}</div>
                    <div class="ec-item-main">
                      <div class="ec-form-grid ec-cols-3">
                        <label class="ec-field"><span>Localização</span>
                          <input class="ec-input" type="text" value="${escapeHtml(scar.location || "")}" data-scar-id="${escapeHtml(scar.id)}" data-scar-field="location" placeholder="Ex.: Antebraço Direito" />
                        </label>
                        <label class="ec-field"><span>Categoria</span>
                          <input class="ec-input" type="text" value="${escapeHtml(scar.kind || "")}" data-scar-id="${escapeHtml(scar.id)}" data-scar-field="kind" placeholder="Ex.: Física / Cronal" />
                        </label>
                        <label class="ec-field"><span>Origem / Evento</span>
                          <input class="ec-input" type="text" value="${escapeHtml(scar.source || "")}" data-scar-id="${escapeHtml(scar.id)}" data-scar-field="source" placeholder="Ex.: Whitechapel, 2024" />
                        </label>
                      </div>
                      <label class="ec-field" style="margin-top:6px"><span>Descrição</span>
                        <input class="ec-input" type="text" value="${escapeHtml(scar.description || "")}" data-scar-id="${escapeHtml(scar.id)}" data-scar-field="description" placeholder="Descreva a marca permanente..." />
                      </label>
                    </div>
                    <div class="ec-row-actions">
                      <button type="button" class="ec-icon-btn is-sm is-danger" data-act="deleteScar" data-scar-id="${escapeHtml(scar.id)}" title="Remover cicatriz">${ICONS.trash}</button>
                    </div>
                  </li>`
                  )
                  .join("")}
              </ul>`
        }
      </section>
    `;
  }

  return {
    renderPcBio,
    renderPcGifts,
    renderPcInventory,
    renderPcProtections,
    renderPcHealth,
    renderNpcSheet,
    renderManifestationSheet,
    renderChatLog,
    renderDuelArena,
    renderTacticalPanel,
    renderDialogs,
    renderModalOverlay
  };
})();
