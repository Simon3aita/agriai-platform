/**
 * AiGrario — Dashboard Titolare
 * Modulo: 09_setup_pesi_tare_magazzino.js
 * Settore: ⚙️ Setup Pesi & Tare Magazzino (Setup Azienda)
 * Descrizione: Configurazione contenitori, pedane, mezzi e tare trasporto a 3 livelli.
 */

// ============================================================================
// SEZIONE 3: SETUP PESI & TARE TRASPORTO A 3 LIVELLI
//   1) Pedana in EPAL, Pedana Leggera, Bin
//   2) Cassetta o Cartone (caricati su Pedana in EPAL o Pedana Leggera)
//   3) Prodotto (peso netto prodotto e configurazione carico)
// ============================================================================

function _updateMagSetupBadges() {
  const setup = getMagazzinoSetupObj();
  const nMezzi = (setup.mezziTrasporto || []).length;
  const nImballi = (setup.imballiPedana || []).length;
  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const nProd = cropList.length || Object.keys(setup.prodottiSetup || {}).length;

  const txt = `⚙️ ${nMezzi} Mezzi • ${nImballi} Imballi • ${nProd} Prodotti`;
  const hubBadge = document.getElementById('magHubBadge_setup');
  if (hubBadge) hubBadge.textContent = txt;
  const setupAzBadge = document.getElementById('setupBadge_magazzino_pesi');
  if (setupAzBadge) setupAzBadge.textContent = `${nMezzi} Mezzi • ${nImballi} Imballi`;
}

function computeProductLoadBreakdown(cropId) {
  const setup = getMagazzinoSetupObj();
  const cfg = (setup.prodottiSetup && setup.prodottiSetup[cropId]) || {};
  const mezzo = setup.mezziTrasporto.find(m => m.id === cfg.mezzoId) || setup.mezziTrasporto[0];
  const isBin = mezzo ? !mezzo.supportaImballi : false;
  const imballo = (!isBin && cfg.imballoId)
    ? setup.imballiPedana.find(i => i.id === cfg.imballoId)
    : null;

  const taraMezzo = mezzo ? (Number(mezzo.pesoTaraKg) || 0) : 0;
  const colli = isBin ? 1 : Math.max(1, parseInt(cfg.colliPerMezzo, 10) || 1);
  const taraSingoloImballo = (!isBin && imballo) ? (Number(imballo.pesoTaraKg) || 0) : 0;
  const taraImballiTot = isBin ? 0 : Number((colli * taraSingoloImballo).toFixed(2));
  const taraTotale = Number((taraMezzo + taraImballiTot).toFixed(2));
  const pesoNettoPerCollo = Math.max(0.1, Number(cfg.pesoNettoPerColloKg) || 1);
  const pesoNettoProdottoTot = Number((colli * pesoNettoPerCollo).toFixed(2));
  const pesoLordoAtteso = Number((taraTotale + pesoNettoProdottoTot).toFixed(2));

  return {
    mezzo,
    imballo,
    isBin,
    colli,
    taraMezzo,
    taraSingoloImballo,
    taraImballiTot,
    taraTotale,
    pesoNettoPerCollo,
    pesoNettoProdottoTot,
    pesoLordoAtteso
  };
}

function _getMagTareRows() {
  const setup = getMagazzinoSetupObj();
  if (!Array.isArray(setup.tareRighe)) {
    setup.tareRighe = [];
  }
  return setup.tareRighe;
}

function _getMagContenitoreIcon(tipo) {
  if (tipo === 'Platoncino') return '🧺';
  if (tipo === 'Cassa') return '🗃️';
  if (tipo === 'Bins/Cassone') return '📥';
  return '📦';
}

function _getMagMezzoIcon(tipo) {
  if (tipo === 'Pedana Leggera') return '📦';
  if (tipo === 'Diretto nel Bin') return '📥';
  return '🪵';
}

function openMagTareModal(rowId) {
  const rows = _getMagTareRows();
  const existing = rowId ? rows.find(r => r && r.id === rowId) : null;

  const catalog = window.PRODOTTI_RACCOLTO_CATALOG || { ortaggi: [], frutta: [] };
  const ortaggi = [...(catalog.ortaggi || [])].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));
  const frutta = [...(catalog.frutta || [])].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));

  let overlay = document.getElementById('magTareModalOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'magTareModalOverlay';
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.72); backdrop-filter:blur(4px); z-index:9998; display:flex; align-items:center; justify-content:center; padding:16px;';
    overlay.onclick = (e) => { if (e.target === overlay) closeMagTareModal(); };
    document.body.appendChild(overlay);
  }
  overlay.style.display = 'flex';

  const curProd = existing ? existing.prodotto : (ortaggi[0] ? ortaggi[0].name : '');
  const curCont = existing ? existing.contenitoreTipo : 'Cassa';
  const curTaraCont = existing ? Number(existing.taraContenitoreKg) : 1.5;
  const curMezzo = existing ? existing.mezzoTipo : 'Pedana in EPAL';
  const curTaraMezzo = existing ? Number(existing.taraMezzoKg) : 5;

  const fLbl = 'display:block; font-size:11px; font-weight:800; color:#94A3B8; margin-bottom:5px; text-transform:uppercase; letter-spacing:0.4px;';
  const fIn = 'width:100%; background:#07130D; border:1px solid rgba(52,211,153,0.4); color:#F8FAFC; border-radius:8px; padding:9px 11px; font-size:13.5px; font-weight:750; box-sizing:border-box;';

  const renderOpts = (arr) => arr.map(c =>
    `<option value="${_escapeMagHtml(c.name)}" data-icon="${_escapeMagHtml(c.icon || '🌱')}" ${c.name.toLowerCase() === String(curProd).toLowerCase() ? 'selected' : ''}>${_escapeMagHtml((c.icon || '🌱') + ' ' + c.name)}</option>`
  ).join('');
  const prodOptions = `
    <optgroup label="🥬 Ortaggi">${renderOpts(ortaggi)}</optgroup>
    <optgroup label="🍓 Frutta">${renderOpts(frutta)}</optgroup>
  `;

  overlay.innerHTML = `
    <div style="width:100%; max-width:560px; background:linear-gradient(145deg, #091B12 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.45); border-radius:16px; box-shadow:0 20px 50px rgba(0,0,0,0.6); overflow:hidden;">
      <div style="display:flex; justify-content:space-between; align-items:center; padding:16px 20px; border-bottom:1px solid rgba(52,211,153,0.22);">
        <div style="font-size:16px; font-weight:900; color:#F8FAFC;">${existing ? '✏️ Modifica Pesi e Tare' : '➕ Aggiungi Prodotto e Mezzi di Trasporto'}</div>
        <button type="button" onclick="closeMagTareModal()" style="width:32px; height:32px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); color:#E2E8F0; font-size:15px; font-weight:800; cursor:pointer;">✕</button>
      </div>
      <div style="padding:18px 20px; display:flex; flex-direction:column; gap:14px;">
        <input type="hidden" id="magTareModalRowId" value="${_escapeMagHtml(rowId || '')}">
        <div>
          <label style="${fLbl}">Prodotto *</label>
          <select id="magTareModalProdotto" style="${fIn}">
            ${prodOptions || `<option value="${_escapeMagHtml(curProd)}">${_escapeMagHtml(curProd)}</option>`}
          </select>
        </div>
        <div style="display:grid; grid-template-columns:1.3fr 1fr; gap:12px;">
          <div>
            <label style="${fLbl}">Contenitore raccolta</label>
            <select id="magTareModalCont" onchange="onMagTareModalContChange(this.value)" style="${fIn}">
              <option value="PLF (Poliform)" ${curCont === 'PLF (Poliform)' ? 'selected' : ''}>PLF (Poliform)</option>
              <option value="V/PE (Vaschetta)" ${curCont === 'V/PE (Vaschetta)' ? 'selected' : ''}>V/PE (Vaschetta)</option>
              <option value="CST (Cassa Plastica)" ${(curCont === 'CST (Cassa Plastica)' || curCont === 'CST (Cassa)' || curCont === 'Cassa') ? 'selected' : ''}>CST (Cassa Plastica)</option>
              <option value="CTN (Cartone)" ${(curCont === 'CTN (Cartone)' || curCont === 'Cartone') ? 'selected' : ''}>CTN (Cartone)</option>
              <option value="BNS (Cassone)" ${(curCont === 'BNS (Cassone)' || curCont === 'BNZ (Cassone)' || curCont === 'Bins/Cassone') ? 'selected' : ''}>BNS (Cassone)</option>
            </select>
          </div>
          <div>
            <label style="${fLbl}">Peso contenitore raccolta (kg)</label>
            <input id="magTareModalTaraCont" type="number" min="0" step="0.05" value="${curTaraCont}" style="${fIn}">
          </div>
        </div>
        <div style="display:grid; grid-template-columns:1.3fr 1fr; gap:12px;">
          <div>
            <label style="${fLbl}">Contenitore trasporto per pesata</label>
            <select id="magTareModalMezzo" onchange="onMagTareModalMezzoChange(this.value)" style="${fIn}">
              <option value="Pedana in EPAL" ${curMezzo === 'Pedana in EPAL' ? 'selected' : ''}>🪵 Pedana in EPAL</option>
              <option value="Pedana Leggera" ${curMezzo === 'Pedana Leggera' ? 'selected' : ''}>📦 Pedana Leggera</option>
              <option value="Diretto nel Bin" ${curMezzo === 'Diretto nel Bin' ? 'selected' : ''}>📥 Diretto nel Bin (No Pedana)</option>
            </select>
          </div>
          <div>
            <label style="${fLbl}">Peso trasporto per pesata (kg)</label>
            <input id="magTareModalTaraMezzo" type="number" min="0" step="0.5" value="${curTaraMezzo}" style="${fIn}">
          </div>
        </div>
      </div>
      <div style="padding:12px 20px; border-top:1px solid rgba(52,211,153,0.22); display:flex; justify-content:flex-end; gap:10px;">
        <button type="button" onclick="closeMagTareModal()" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.15); color:#E2E8F0; padding:9px 16px; border-radius:9px; font-size:13px; font-weight:750; cursor:pointer;">Annulla</button>
        <button type="button" onclick="saveMagTareModal()" style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:9px 18px; border-radius:9px; font-size:13px; font-weight:900; cursor:pointer;">✓ Salva</button>
      </div>
    </div>
  `;
  setTimeout(() => {
    const cEl = document.getElementById('magTareModalCont');
    if (cEl) onMagTareModalContChange(cEl.value, true);
  }, 0);
}
window.openMagTareModal = openMagTareModal;

function closeMagTareModal() {
  const overlay = document.getElementById('magTareModalOverlay');
  if (overlay) overlay.style.display = 'none';
}
window.closeMagTareModal = closeMagTareModal;

function onMagTareModalContChange(val, preserveExistingWeights) {
  const mezzoEl = document.getElementById('magTareModalMezzo');
  const taraContEl = document.getElementById('magTareModalTaraCont');
  const taraMezzoEl = document.getElementById('magTareModalTaraMezzo');
  const isBin = /bns|bnz|bin|casson/i.test(String(val || ''));
  if (isBin) {
    if (mezzoEl) {
      mezzoEl.value = 'Diretto nel Bin';
      mezzoEl.disabled = true;
      mezzoEl.style.opacity = '0.45';
      mezzoEl.style.cursor = 'not-allowed';
    }
    if (taraMezzoEl) {
      taraMezzoEl.value = 0;
      taraMezzoEl.disabled = true;
      taraMezzoEl.style.opacity = '0.45';
      taraMezzoEl.style.cursor = 'not-allowed';
    }
    if (!preserveExistingWeights && taraContEl && Number(taraContEl.value) <= 5) {
      taraContEl.value = 35;
    }
  } else {
    if (mezzoEl) {
      mezzoEl.disabled = false;
      mezzoEl.style.opacity = '1';
      mezzoEl.style.cursor = '';
      if (mezzoEl.value === 'Diretto nel Bin') {
        mezzoEl.value = 'Pedana in EPAL';
        if (!preserveExistingWeights && taraContEl) taraContEl.value = 1.5;
        if (!preserveExistingWeights && taraMezzoEl) taraMezzoEl.value = 5;
      }
    }
    if (taraMezzoEl) {
      taraMezzoEl.disabled = false;
      taraMezzoEl.style.opacity = '1';
      taraMezzoEl.style.cursor = '';
    }
  }
}
window.onMagTareModalContChange = onMagTareModalContChange;

function onMagTareModalMezzoChange(val) {
  const taraMezzoEl = document.getElementById('magTareModalTaraMezzo');
  if (!taraMezzoEl) return;
  if (val === 'Pedana in EPAL') taraMezzoEl.value = 5;
  else if (val === 'Pedana Leggera') taraMezzoEl.value = 3;
  else if (val === 'Diretto nel Bin') taraMezzoEl.value = 0;
}
window.onMagTareModalMezzoChange = onMagTareModalMezzoChange;

function saveMagTareModal() {
  const rowId = (document.getElementById('magTareModalRowId')?.value || '').trim();
  const prodSel = document.getElementById('magTareModalProdotto');
  const prodotto = prodSel ? String(prodSel.value || '').trim() : '';
  const icon = (prodSel && prodSel.options[prodSel.selectedIndex]?.getAttribute('data-icon')) || '🌱';
  const contenitoreTipo = document.getElementById('magTareModalCont')?.value || 'Cassa';
  const taraContenitoreKg = Math.max(0, parseFloat(String(document.getElementById('magTareModalTaraCont')?.value || '0').replace(',', '.')) || 0);
  const mezzoTipo = document.getElementById('magTareModalMezzo')?.value || 'Pedana in EPAL';
  const taraMezzoKg = Math.max(0, parseFloat(String(document.getElementById('magTareModalTaraMezzo')?.value || '0').replace(',', '.')) || 0);

  if (!prodotto) {
    if (typeof showToast === 'function') showToast('Seleziona un prodotto.');
    return;
  }

  const rows = _getMagTareRows();
  if (rowId) {
    const item = rows.find(r => r && r.id === rowId);
    if (item) {
      item.prodotto = prodotto;
      item.icon = icon;
      item.contenitoreTipo = contenitoreTipo;
      item.taraContenitoreKg = taraContenitoreKg;
      item.mezzoTipo = mezzoTipo;
      item.taraMezzoKg = taraMezzoKg;
    }
  } else {
    rows.push({
      id: 'tare_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      prodotto,
      icon,
      contenitoreTipo,
      taraContenitoreKg,
      mezzoTipo,
      taraMezzoKg
    });
  }

  closeMagTareModal();
  renderMagazzinoSetupPanel();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast(`Configurazione pesi salvata per ${prodotto}!`);
}
window.saveMagTareModal = saveMagTareModal;

function deleteMagTareRow(rowId) {
  const setup = getMagazzinoSetupObj();
  setup.tareRighe = _getMagTareRows().filter(r => r && r.id !== rowId);
  renderMagazzinoSetupPanel();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast('Riga rimossa.');
}
window.deleteMagTareRow = deleteMagTareRow;

function renderMagazzinoSetupPanel() {
  const container = document.getElementById('magazzinoSetupContainer');
  _updateMagSetupBadges();
  if (!container) return;

  const rows = [..._getMagTareRows()].sort((a, b) =>
    String((a && a.prodotto) || '').localeCompare(String((b && b.prodotto) || ''), 'it', { sensitivity: 'base' })
  );

  const thStyle = 'font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;';
  const tdStyle = 'padding: 13px 16px; vertical-align: middle;';

  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
      <div>
        <div style="font-size:15.5px; font-weight:850; color:#F8FAFC;">⚖️ Contenitori, Mezzi di Trasporto e Tare per Prodotto</div>
        <div style="font-size:12px; color:#94A3B8; margin-top:2px;">Riepilogo dei contenitori di raccolta e trasporto con i rispettivi pesi tara da sottrarre in bilancia.</div>
      </div>
      <button type="button" onclick="openMagTareModal(null)"
        style="background:linear-gradient(135deg, #10B981, #059669); color:#042F2E; border:none; border-radius:10px; padding:9px 16px; font-size:13px; font-weight:900; cursor:pointer; display:inline-flex; align-items:center; gap:7px; box-shadow:0 4px 14px rgba(16,185,129,0.28);">
        <span>➕</span>
        <span>Aggiungi Prodotto e Mezzi</span>
      </button>
    </div>

    <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; overflow-x: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.35);">
      <table style="width: 100%; border-collapse: collapse; text-align: left; font-variant-numeric: tabular-nums;">
        <thead>
          <tr style="background: rgba(0,0,0,0.35); border-bottom: 1px solid rgba(52,211,153,0.22);">
            <th style="${thStyle}">Prodotto</th>
            <th style="${thStyle}">Contenitore Raccolta &amp; Peso</th>
            <th style="${thStyle}">Trasporto per Pesata &amp; Peso</th>
            <th style="${thStyle} text-align:right;">Azioni</th>
          </tr>
        </thead>
        <tbody>
          ${rows.length === 0 ? `
            <tr>
              <td colspan="4" style="padding: 32px 16px; text-align: center; color: #94A3B8; font-size: 13px;">
                Nessun prodotto configurato. Clicca su <strong style="color:#34D399; cursor:pointer;" onclick="openMagTareModal(null)">➕ Aggiungi Prodotto e Mezzi</strong> per impostare contenitori e pesi.
              </td>
            </tr>
          ` : rows.map(r => {
            const safeId = _escapeMagHtml(r.id);
            return `
              <tr style="border-bottom: 1px solid rgba(255,255,255,0.06);">
                <td style="${tdStyle} white-space:nowrap;">
                  <div style="display:flex; align-items:center; gap:10px;">
                    <div style="width:34px; height:34px; flex-shrink:0; border-radius:10px; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.4); display:flex; align-items:center; justify-content:center; font-size:18px;">
                      ${_escapeMagHtml(r.icon || '🌱')}
                    </div>
                    <span style="font-size:15px; font-weight:850; color:#F8FAFC;">${_escapeMagHtml(r.prodotto)}</span>
                  </div>
                </td>
                <td style="${tdStyle} white-space:nowrap;">
                  <span style="font-size:13.5px; font-weight:750; color:#CBD5E1;">${_getMagContenitoreIcon(r.contenitoreTipo)} ${_escapeMagHtml(r.contenitoreTipo)}</span>
                  <span style="margin-left:8px; font-size:13.5px; font-weight:900; color:#34D399; background:rgba(16,185,129,0.14); border:1px solid rgba(52,211,153,0.32); padding:3px 8px; border-radius:7px;">${_formatItNum(r.taraContenitoreKg, 1, 2)} kg</span>
                </td>
                <td style="${tdStyle} white-space:nowrap;">
                  <span style="font-size:13.5px; font-weight:750; color:#CBD5E1;">${_getMagMezzoIcon(r.mezzoTipo)} ${_escapeMagHtml(r.mezzoTipo)}</span>
                  <span style="margin-left:8px; font-size:13.5px; font-weight:900; color:#34D399; background:rgba(16,185,129,0.14); border:1px solid rgba(52,211,153,0.32); padding:3px 8px; border-radius:7px;">${_formatItNum(r.taraMezzoKg, 1, 2)} kg</span>
                </td>
                <td style="${tdStyle} text-align:right; white-space:nowrap;">
                  <button type="button" onclick="openMagTareModal('${safeId}')" style="padding:6px 11px; font-size:12px; font-weight:750; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.15); color:#F8FAFC; border-radius:8px; cursor:pointer;">✏️ Modifica</button>
                  <button type="button" onclick="deleteMagTareRow('${safeId}')" style="margin-left:6px; padding:6px 9px; font-size:12px; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#F87171; border-radius:8px; cursor:pointer;" title="Elimina">🗑</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}
function _renderMagProdSummaryHtml(bd) {
  return `
    <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center;">
      <span style="white-space:nowrap; font-size:11px; font-weight:750; color:#6EE7B7; background:rgba(16,185,129,0.12); border:1px solid rgba(52,211,153,0.3); padding:3px 7px; border-radius:6px;" title="Tara Mezzo + Tara Imballi">
        Tara: ${_formatItNum(bd.taraTotale, 1, 2)} kg
      </span>
      <span style="white-space:nowrap; font-size:11.5px; font-weight:850; color:#34D399; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.4); padding:3px 8px; border-radius:6px;">
        Netto: ${_formatItNum(bd.pesoNettoProdottoTot, 1, 1)} kg
      </span>
      <span style="white-space:nowrap; font-size:11px; font-weight:700; color:#CBD5E1; background:rgba(255,255,255,0.06); padding:3px 7px; border-radius:6px;">
        Lordo: ${_formatItNum(bd.pesoLordoAtteso, 1, 1)} kg
      </span>
    </div>
  `;
}

function _refreshMagCalcResult() {
  const taraCell = document.getElementById('magCalcTaraCell');
  const nettoCell = document.getElementById('magCalcNettoCell');
  if (!taraCell && !nettoCell) return;

  const setup = getMagazzinoSetupObj();
  const st = window._magCalcState || {};
  const mezzo = setup.mezziTrasporto.find(m => m.id === st.mezzoId) || setup.mezziTrasporto[0];
  const isBin = mezzo ? !mezzo.supportaImballi : false;
  const nMezzi = Math.max(1, parseInt(st.numeroMezzi, 10) || 1);
  const imballo = (!isBin) ? (setup.imballiPedana.find(i => i.id === st.imballoId) || setup.imballiPedana[0]) : null;
  const nColli = isBin ? 0 : Math.max(0, parseInt(st.numeroColli, 10) || 0);
  const lordo = Math.max(0, Number(st.pesoLordoKg) || 0);

  const imbWrap = document.getElementById('magCalcImbWrap');
  const colliWrap = document.getElementById('magCalcColliWrap');
  if (imbWrap) imbWrap.style.opacity = isBin ? '0.4' : '1';
  if (colliWrap) colliWrap.style.opacity = isBin ? '0.4' : '1';
  const imbSel = document.getElementById('magCalcImballo');
  const colliIn = document.getElementById('magCalcNumColli');
  if (imbSel) imbSel.disabled = isBin;
  if (colliIn) colliIn.disabled = isBin;

  const tara1 = Number((nMezzi * (Number(mezzo ? mezzo.pesoTaraKg : 0) || 0)).toFixed(2));
  const tara2 = isBin ? 0 : Number((nColli * (Number(imballo ? imballo.pesoTaraKg : 0) || 0)).toFixed(2));
  const taraTot = Number((tara1 + tara2).toFixed(2));
  const netto = Number((lordo - taraTot).toFixed(2));
  const invalid = lordo > 0 && netto <= 0;
  const avgPerCollo = (!isBin && nColli > 0 && netto > 0) ? (netto / nColli) : null;

  if (taraCell) {
    taraCell.innerHTML = `
      <div style="font-size:14px; font-weight:850; color:#CBD5E1;">− ${_formatItNum(taraTot, 1, 2)} kg</div>
      <div style="font-size:11px; color:#94A3B8; margin-top:2px;">Liv.1: ${_formatItNum(tara1, 1, 1)} kg${isBin ? '' : ` + Liv.2: ${_formatItNum(tara2, 1, 2)} kg`}</div>
    `;
  }

  if (nettoCell) {
    nettoCell.innerHTML = invalid
      ? `<span style="font-size:14px; font-weight:850; color:#FB7185;">⚠️ Lordo ≤ Tara</span>`
      : `
        <div style="font-size:18px; font-weight:900; color:#34D399;">${_formatItNum(Math.max(0, netto), 1, 2)} kg</div>
        <div style="font-size:11px; color:#6EE7B7; font-weight:700; margin-top:1px;">
          ${avgPerCollo != null
            ? `${_formatItNum(avgPerCollo, 2, 2)} kg / collo`
            : `${_formatItNum(Math.max(0, netto) / 100, 2, 2)} Q.li`}
        </div>
      `;
  }
}

// --- Azioni Interattive Setup Pesi Magazzino ---
function openMagazzinoSetupFromAnywhere() {
  window._magEntryDirect = false;
  window._magFromSetup = true;
  if (typeof openSectorById === 'function') {
    openSectorById('magazzino');
  }
  openMagazzinoSection('setup');
}
window.openMagazzinoSetupFromAnywhere = openMagazzinoSetupFromAnywhere;

