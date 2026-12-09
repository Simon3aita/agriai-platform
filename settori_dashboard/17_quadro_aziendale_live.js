// =========================================================================
// 17_quadro_aziendale_live.js — Quadro Grafico Riassuntivo Live Aziendale
// Accessibile cliccando sul logo AiGrario in alto a sinistra
// =========================================================================

window._quadroLiveOrdiniCache = [];

function _qlEsc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _qlFmtQli(kg) {
  const val = Number(kg || 0) / 100;
  return val.toFixed(3).replace('.', ',') + ' Q.li';
}

function _qlTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function renderQuadroAziendaleLive(refreshFromServer = false) {
  const cont = document.getElementById('quadroLiveContainer');
  if (!cont) return;

  if (refreshFromServer) {
    try {
      const promises = [
        fetch('/api/ordini-lavorazione?t=' + Date.now(), { cache: 'no-store' })
          .then(r => (r.ok ? r.json() : null))
          .then(d => {
            if (d && Array.isArray(d.ordini)) {
              window._quadroLiveOrdiniCache = d.ordini;
            }
          })
          .catch(() => {})
      ];
      if (typeof fetchLiveTelegramUpdates === 'function') {
        promises.push(fetchLiveTelegramUpdates().catch(() => {}));
      }
      await Promise.all(promises);
    } catch (_) {}
  }

  const today = _qlTodayStr();
  const nowTime = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // 1) Raccolto Oggi (per campo)
  const fields = Array.isArray(window.farmFields) ? window.farmFields : [];
  const activeFields = fields.filter(f => f && String(f.raccoltoDestinato || '').trim());
  const lotti = Array.isArray(window.lottiRaccolto) ? window.lottiRaccolto : [];
  const todayLots = lotti.filter(l => String(l.timestamp || l.data || '').slice(0, 10) === today);

  const harvestByField = {};
  let totalHarvestUnita = 0;
  let totalHarvestKg = 0;
  todayLots.forEach(l => {
    const campo = String(l.campo || 'Campo').trim();
    const coltura = String(l.coltura || l.prodotto || '').trim();
    const unita = Number(l.unita || 0);
    const kg = Number(l.kg_stimati || l.kgStimati || 0);
    totalHarvestUnita += unita;
    totalHarvestKg += kg;
    if (!harvestByField[campo]) {
      harvestByField[campo] = { campo, coltura, unita: 0, kg: 0 };
    }
    harvestByField[campo].unita += unita;
    harvestByField[campo].kg += kg;
    if (!harvestByField[campo].coltura && coltura) harvestByField[campo].coltura = coltura;
  });
  const harvestRows = Object.values(harvestByField).sort((a, b) => b.kg - a.kg || b.unita - a.unita);
  const maxFieldMetric = Math.max(1, ...harvestRows.map(r => (r.kg > 0 ? r.kg : r.unita)));

  // 2) Giacenza Cella Frigorifera (da pesateMagazzino)
  const pesate = Array.isArray(window.pesateMagazzino) ? window.pesateMagazzino : [];
  const frigoByProd = {};
  let totalFrigoKg = 0;
  let totalFrigoPedane = 0;
  pesate.forEach(p => {
    if (!p) return;
    const prod = String(p.prodotto || 'Prodotto').trim();
    const kg = Number(p.pesoNetto || p.pesoLordo || 0);
    const ped = Number(p.numeroMezzi || 1);
    totalFrigoKg += kg;
    totalFrigoPedane += ped;
    if (!frigoByProd[prod]) frigoByProd[prod] = { prod, kg: 0, pedane: 0 };
    frigoByProd[prod].kg += kg;
    frigoByProd[prod].pedane += ped;
  });
  const frigoRows = Object.values(frigoByProd).sort((a, b) => b.kg - a.kg);

  // 3) Ordini di Lavorazione & Spedizioni
  const ordini = Array.isArray(window._quadroLiveOrdiniCache) && window._quadroLiveOrdiniCache.length
    ? window._quadroLiveOrdiniCache
    : (Array.isArray(window._ordiniLavorazioneDBCache) ? window._ordiniLavorazioneDBCache : []);

  const totalOrd = ordini.length;
  const ordWithNum = ordini.map((o, idx) => ({ ...o, _prog: totalOrd - idx }));

  const daLavorare = ordWithNum.filter(o => o.stato === 'DA_LAVORARE');
  const inLavorazione = ordWithNum.filter(o => o.stato === 'IN_LAVORAZIONE');
  const prontiSpedizione = ordWithNum.filter(o => o.stato === 'PRONTO_PER_SPEDIZIONE');
  const speditiOggi = ordWithNum.filter(o => o.stato === 'SPEDITO' && String(o.timestamp_aggiornamento || '').slice(0, 10) === today);

  // Grafico a barra unica di distribuzione stati ordini attivi
  const activePipelineCount = daLavorare.length + inLavorazione.length + prontiSpedizione.length;
  const pctDaLav = activePipelineCount ? Math.round((daLavorare.length / activePipelineCount) * 100) : 0;
  const pctInLav = activePipelineCount ? Math.round((inLavorazione.length / activePipelineCount) * 100) : 0;
  const pctPronti = activePipelineCount ? Math.max(0, 100 - pctDaLav - pctInLav) : 0;

  cont.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:18px; padding-bottom:24px;">
      <!-- HEADER LIVE -->
      <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; background:linear-gradient(135deg, rgba(16,185,129,0.14), rgba(14,165,233,0.08)); border:1px solid rgba(52,211,153,0.3); border-radius:16px; padding:18px 22px;">
        <div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <h2 style="margin:0; font-size:21px; font-weight:900; color:#F8FAFC;">Quadro Aziendale Live</h2>
            <span style="display:inline-flex; align-items:center; gap:6px; font-size:11px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.18); border:1px solid rgba(52,211,153,0.4); padding:3px 10px; border-radius:999px;">
              <span style="width:7px; height:7px; border-radius:50%; background:#34D399; display:inline-block;"></span>
              IN TEMPO REALE • ${nowTime}
            </span>
          </div>
          <p style="margin:5px 0 0 0; font-size:13px; color:#94A3B8;">
            Panoramica immediata dal raccolto in campo alle lavorazioni sulle linee fino alle spedizioni pronte a partire.
          </p>
        </div>
        <button type="button" onclick="renderQuadroAziendaleLive(true)"
          style="padding:9px 16px; border-radius:10px; border:1px solid rgba(52,211,153,0.45); background:rgba(16,185,129,0.18); color:#A7F3D0; font-size:13px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:7px;">
          <span>🔄</span><span>Aggiorna</span>
        </button>
      </div>

      <!-- 4 KPI CARDS CLICCABILI -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:14px;">
        <div onclick="openSector('simulatore-campo', document.querySelector('.sector-btn[data-sector=&quot;simulatore-campo&quot;]'))"
          style="cursor:pointer; background:rgba(15,23,42,0.72); border:1px solid rgba(52,211,153,0.3); border-radius:14px; padding:16px 18px; transition:transform 0.15s;"
          onmouseenter="this.style.transform='translateY(-2px)'" onmouseleave="this.style.transform='none'">
          <div style="font-size:12px; font-weight:800; color:#6EE7B7; text-transform:uppercase; letter-spacing:0.04em;">🌾 Raccolto Oggi</div>
          <div style="font-size:26px; font-weight:900; color:#F8FAFC; margin:6px 0 2px 0;">${totalHarvestKg > 0 ? _qlFmtQli(totalHarvestKg) : totalHarvestUnita + ' colli'}</div>
          <div style="font-size:12px; color:#94A3B8;">${totalHarvestUnita} colli • ${activeFields.length} campi attivi</div>
        </div>

        <div onclick="openSector('magazzino-frigo', document.querySelector('.sector-btn[data-sector=&quot;magazzino-frigo&quot;]'))"
          style="cursor:pointer; background:rgba(15,23,42,0.72); border:1px solid rgba(56,189,248,0.3); border-radius:14px; padding:16px 18px; transition:transform 0.15s;"
          onmouseenter="this.style.transform='translateY(-2px)'" onmouseleave="this.style.transform='none'">
          <div style="font-size:12px; font-weight:800; color:#7DD3FC; text-transform:uppercase; letter-spacing:0.04em;">❄️ Cella Frigorifera</div>
          <div style="font-size:26px; font-weight:900; color:#F8FAFC; margin:6px 0 2px 0;">${_qlFmtQli(totalFrigoKg)}</div>
          <div style="font-size:12px; color:#94A3B8;">${totalFrigoPedane} pedane/bins • ${frigoRows.length} prodotti</div>
        </div>

        <div onclick="openSector('magazzino-lavorazioni', document.querySelector('.sector-btn[data-sector=&quot;magazzino-lavorazioni&quot;]'))"
          style="cursor:pointer; background:rgba(15,23,42,0.72); border:1px solid rgba(251,191,36,0.35); border-radius:14px; padding:16px 18px; transition:transform 0.15s;"
          onmouseenter="this.style.transform='translateY(-2px)'" onmouseleave="this.style.transform='none'">
          <div style="font-size:12px; font-weight:800; color:#FCD34D; text-transform:uppercase; letter-spacing:0.04em;">⚙️ Lavorazioni</div>
          <div style="font-size:26px; font-weight:900; color:#F8FAFC; margin:6px 0 2px 0;">${inLavorazione.length} in corso</div>
          <div style="font-size:12px; color:#94A3B8;">${daLavorare.length} in attesa di assegnazione</div>
        </div>

        <div onclick="openSector('spedizioni-pronte', document.querySelector('.sector-btn[data-sector=&quot;spedizioni-pronte&quot;]'))"
          style="cursor:pointer; background:rgba(15,23,42,0.72); border:1px solid rgba(34,197,94,0.4); border-radius:14px; padding:16px 18px; transition:transform 0.15s;"
          onmouseenter="this.style.transform='translateY(-2px)'" onmouseleave="this.style.transform='none'">
          <div style="font-size:12px; font-weight:800; color:#4ADE80; text-transform:uppercase; letter-spacing:0.04em;">🚚 Spedizioni Pronte</div>
          <div style="font-size:26px; font-weight:900; color:#F8FAFC; margin:6px 0 2px 0;">${prontiSpedizione.length} pronte</div>
          <div style="font-size:12px; color:#94A3B8;">${speditiOggi.length} già spedite oggi</div>
        </div>
      </div>

      <!-- BARRA VISIVA AVANZAMENTO FILIERA ORDINI -->
      <div style="background:rgba(15,23,42,0.72); border:1px solid rgba(255,255,255,0.08); border-radius:14px; padding:16px 20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <div style="font-size:14px; font-weight:850; color:#F8FAFC;">📊 Avanzamento Pipeline Ordini Attivi (${activePipelineCount})</div>
          <div style="display:flex; gap:14px; font-size:12px; font-weight:700; flex-wrap:wrap;">
            <span style="color:#FB923C;">● Da lavorare: ${daLavorare.length}</span>
            <span style="color:#FACC15;">● In lavorazione: ${inLavorazione.length}</span>
            <span style="color:#4ADE80;">● Pronti a partire: ${prontiSpedizione.length}</span>
          </div>
        </div>
        <div style="width:100%; height:14px; border-radius:999px; background:rgba(255,255,255,0.07); overflow:hidden; display:flex;">
          ${activePipelineCount === 0
            ? '<div style="width:100%; background:rgba(148,163,184,0.2);"></div>'
            : `
              <div style="width:${pctDaLav}%; background:#F97316; transition:width 0.3s;"></div>
              <div style="width:${pctInLav}%; background:#EAB308; transition:width 0.3s;"></div>
              <div style="width:${pctPronti}%; background:#22C55E; transition:width 0.3s;"></div>
            `}
        </div>
      </div>

      <!-- 3 COLONNE OPERATIVE: RACCOLTO | LAVORAZIONI | SPEDIZIONI -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:16px; align-items:start;">
        <!-- COLONNA 1: AVANZAMENTO RACCOLTO -->
        <div style="background:rgba(15,23,42,0.72); border:1px solid rgba(52,211,153,0.22); border-radius:14px; padding:16px 18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div style="font-size:15px; font-weight:850; color:#6EE7B7;">🌾 1. Raccolto nei Campi</div>
            <span style="font-size:11.5px; color:#94A3B8; font-weight:700;">Oggi</span>
          </div>
          ${harvestRows.length === 0
            ? `<div style="font-size:13px; color:#94A3B8; padding:10px 0;">Nessun carico registrato oggi nei campi.</div>`
            : harvestRows.map(r => {
                const metric = r.kg > 0 ? r.kg : r.unita;
                const pct = Math.max(8, Math.round((metric / maxFieldMetric) * 100));
                return `
                  <div style="margin-bottom:12px;">
                    <div style="display:flex; justify-content:space-between; font-size:13px; margin-bottom:4px;">
                      <strong style="color:#F8FAFC;">${_qlEsc(r.campo)}${r.coltura ? ' <span style="color:#94A3B8; font-weight:600;">(' + _qlEsc(r.coltura) + ')</span>' : ''}</strong>
                      <span style="color:#34D399; font-weight:800;">${r.kg > 0 ? _qlFmtQli(r.kg) : r.unita + ' colli'}</span>
                    </div>
                    <div style="width:100%; height:8px; border-radius:999px; background:rgba(255,255,255,0.08); overflow:hidden;">
                      <div style="width:${pct}%; height:100%; border-radius:999px; background:linear-gradient(90deg, #10B981, #34D399);"></div>
                    </div>
                  </div>
                `;
              }).join('')}
        </div>

        <!-- COLONNA 2: STATO LAVORAZIONI -->
        <div style="background:rgba(15,23,42,0.72); border:1px solid rgba(251,191,36,0.25); border-radius:14px; padding:16px 18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div style="font-size:15px; font-weight:850; color:#FCD34D;">⚙️ 2. Stato Lavorazioni</div>
            <span style="font-size:11.5px; color:#94A3B8; font-weight:700;">${daLavorare.length + inLavorazione.length} attive</span>
          </div>
          ${(inLavorazione.length + daLavorare.length) === 0
            ? `<div style="font-size:13px; color:#94A3B8; padding:10px 0;">Nessuna lavorazione in corso o in attesa.</div>`
            : [...inLavorazione, ...daLavorare].slice(0, 8).map(o => {
                const isWorking = o.stato === 'IN_LAVORAZIONE';
                const badge = isWorking
                  ? (o.consegnato_linea
                      ? '<span style="font-size:11px; font-weight:800; color:#FDE047; background:rgba(234,179,8,0.18); padding:2px 8px; border-radius:999px;">🟡 In lavorazione</span>'
                      : '<span style="font-size:11px; font-weight:800; color:#38BDF8; background:rgba(56,189,248,0.16); padding:2px 8px; border-radius:999px;">🚜 In consegna linea</span>')
                  : '<span style="font-size:11px; font-weight:800; color:#FB923C; background:rgba(249,115,22,0.16); padding:2px 8px; border-radius:999px;">🟠 Da lavorare</span>';
                const lineaTxt = o.linea_assegnata ? ` • <strong>${_qlEsc(o.linea_assegnata)}</strong>` : '';
                const pedTxt = o.pedane_assegnate ? ` • ${o.pedane_assegnate} ped.` : '';
                return `
                  <div style="padding:10px 12px; border-radius:10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.07); margin-bottom:8px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
                      <strong style="font-size:13.5px; color:#F8FAFC;">#${o._prog} ${_qlEsc(o.prodotto)}</strong>
                      ${badge}
                    </div>
                    <div style="font-size:12px; color:#94A3B8;">${_qlEsc(o.cliente_canale || '')}${lineaTxt}${pedTxt}</div>
                  </div>
                `;
              }).join('')}
        </div>

        <!-- COLONNA 3: SPEDIZIONI PRONTE A PARTIRE -->
        <div style="background:rgba(15,23,42,0.72); border:1px solid rgba(34,197,94,0.3); border-radius:14px; padding:16px 18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div style="font-size:15px; font-weight:850; color:#4ADE80;">🚚 3. Spedizioni Pronte</div>
            <span style="font-size:11.5px; color:#94A3B8; font-weight:700;">${prontiSpedizione.length} pronte</span>
          </div>
          ${prontiSpedizione.length === 0
            ? `<div style="font-size:13px; color:#94A3B8; padding:10px 0;">Nessuna spedizione pronta a partire al momento.</div>`
            : prontiSpedizione.slice(0, 8).map(o => `
                <div style="padding:10px 12px; border-radius:10px; background:rgba(34,197,94,0.08); border:1px solid rgba(34,197,94,0.25); margin-bottom:8px;">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
                    <strong style="font-size:13.5px; color:#F8FAFC;">#${o._prog} ${_qlEsc(o.prodotto)}</strong>
                    <span style="font-size:11px; font-weight:800; color:#4ADE80;">🟢 Pronta</span>
                  </div>
                  <div style="font-size:12px; color:#CBD5E1;">${_qlEsc(o.cliente_canale || '')} • ${_qlEsc(o.formato_confezione || '')}</div>
                  <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">${_qlEsc(o.quantita || '')}${o.pedane_assegnate ? ' • ' + o.pedane_assegnate + ' pedane' : ''}</div>
                </div>
              `).join('')}
          ${prontiSpedizione.length > 0 ? `
            <button type="button" onclick="openSector('spedizioni-pronte', document.querySelector('.sector-btn[data-sector=&quot;spedizioni-pronte&quot;]'))"
              style="width:100%; margin-top:6px; padding:9px 12px; border-radius:9px; border:none; background:linear-gradient(135deg,#10B981,#059669); color:#FFFFFF; font-size:12.5px; font-weight:800; cursor:pointer;">
              Vai a Spedizioni →
            </button>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}

window.renderQuadroAziendaleLive = renderQuadroAziendaleLive;
