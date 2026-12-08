/**
 * AiGrario — Dashboard Titolare
 * Modulo: 03_cella_frigorifera.js
 * Settore: ❄️ Cella Frigorifera (sector-magazzino)
 * Descrizione: Monitoraggio giacenze in cella frigorifera tra pesato dal campo e confezionato.
 */

// ============================================================================
// FRIGORIFERO: 1) PESATO DIRETTAMENTE DAL CAMPO | 2) LAVORATO PRONTO VENDITA
// ============================================================================

function _getFrigoProductsList() {
  if (!Array.isArray(window.frigoProductsConfig)) {
    window.frigoProductsConfig = [];
  }
  const prodRacc = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
  let changed = false;
  prodRacc.forEach(p => {
    const pName = String((p && p.name) || '').trim();
    if (!pName) return;
    const exists = window.frigoProductsConfig.some(
      fp => String((fp && fp.name) || '').trim().toLowerCase() === pName.toLowerCase()
    );
    if (!exists) {
      window.frigoProductsConfig.push({ id: p.id || ('frg_' + Date.now() + '_' + Math.floor(Math.random() * 1000)), name: pName, icon: (p && p.icon) || '🌱' });
      changed = true;
    }
  });
  if (changed && typeof saveHarvests === 'function') saveHarvests();
  return window.frigoProductsConfig;
}

function deleteMagFrigoProductRow(cropName) {
  const key = String(cropName || '').trim().toLowerCase();
  if (!key) return;
  if (!window.confirm(`Eliminare "${cropName}" dalla Cella Frigorifera?`)) return;
  window.frigoProductsConfig = _getFrigoProductsList().filter(
    fp => String((fp && fp.name) || '').trim().toLowerCase() !== key
  );
  if (typeof saveHarvests === 'function') saveHarvests();
  renderMagFrigoPanel();
  if (typeof showToast === 'function') showToast(`"${cropName}" rimosso dalla Cella Frigorifera.`);
}
window.deleteMagFrigoProductRow = deleteMagFrigoProductRow;

function _computeMagFrigoInventory() {
  const rawCrops = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const frigoList = _getFrigoProductsList();
  const effectiveCrops = frigoList.map(p => {
    const pName = String((p && p.name) || '').trim();
    const h = rawCrops.find(c => String((c && c.name) || '').trim().toLowerCase() === pName.toLowerCase());
    if (h) return { ...h, icon: (p && p.icon) || h.icon || '🌱' };
    return { id: p.id, name: pName, icon: (p && p.icon) || '🌱' };
  });
  const sortedCrops = [...effectiveCrops].sort((a, b) =>
    String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'it', { sensitivity: 'base' })
  );
  const lavList = _getMagLavorazioniList();

  let totCampoKg = 0;
  let totLavoratoKg = 0;

  const items = sortedCrops.map(crop => {
    const st = _getMagazzinoLiveStats(crop);
    const pesatoKg = Number((Number(st.totalPesateKg) || 0).toFixed(2));

    let prelevatoKg = 0;
    let inLavorazioneKg = 0;
    let lavoratoKg = 0;
    let lavoratoBatches = 0;
    let scartoKg = 0;

    lavList.forEach(o => {
      if (!o || !Array.isArray(o.righe) || o.righe.length === 0) return;
      const stato = o.stato || 'da_lavorare';
      const matches = o.righe.some(r => _matchesMagCrop(r && r.prodotto, crop));
      if (!matches) return;

      if (stato !== 'da_lavorare') {
        const consumed = Number(o.pesoGrezzoPrelevatoKg) || Number(o.pesoNettoLavoratoKg) || 0;
        prelevatoKg += consumed;
      }
      if (stato === 'in_lavorazione') {
        inLavorazioneKg += (Number(o.pesoGrezzoPrelevatoKg) || Number(o.pesoRichiestoTotKg) || 0);
      }
      if (stato === 'pronto_spedizione' && !o.speditoCompletato) {
        const nettoReady = Number(o.pesoNettoLavoratoKg) || Number(o.pesoRichiestoTotKg) || 0;
        lavoratoKg += nettoReady;
        lavoratoBatches += 1;
      }
      scartoKg += (Number(o.pesoScartoKg) || 0);
    });

    // Aggrega anche gli Ordini di Lavorazione completati (PRONTO_PER_SPEDIZIONE / COMPLETATO / SPEDITO)
    const dbOrdini = Array.isArray(window._ordiniLavorazioneDB) ? window._ordiniLavorazioneDB : [];
    const cropNameLow = String(crop.name || crop.id || '').trim().toLowerCase();
    const confByType = {};
    let totConfezioni = 0;
    let totPedane = 0;
    const packCfgList = Array.isArray(window.packagingTypesConfig) ? window.packagingTypesConfig : [];
    const _resolveConfPerPedana = (prodName, fmtName, pesoUnitKg) => {
      const pLow = String(prodName || '').trim().toLowerCase();
      const fLow = String(fmtName || '').trim().toLowerCase();
      const match = packCfgList.find(pt => {
        const ptProd = String(pt.prodotto || pt.product || '').trim().toLowerCase();
        const ptNome = String(pt.nome || pt.tipo || '').trim().toLowerCase();
        const prodOk = !ptProd || ptProd === 'tutti' || ptProd === pLow;
        const nomeOk = ptNome && (ptNome === fLow || fLow.includes(ptNome) || ptNome.includes(fLow));
        const pesoOk = !pesoUnitKg || !pt.pesoNettoKg || Math.abs(Number(pt.pesoNettoKg) - Number(pesoUnitKg)) < 0.05;
        return prodOk && nomeOk && pesoOk;
      }) || packCfgList.find(pt => {
        const ptNome = String(pt.nome || pt.tipo || '').trim().toLowerCase();
        return ptNome && (ptNome === fLow || fLow.includes(ptNome) || ptNome.includes(fLow));
      });
      return match ? (Number(match.confezioniPerPedana) || 0) : 0;
    };
    dbOrdini.forEach(o => {
      if (!o || String(o.prodotto || '').trim().toLowerCase() !== cropNameLow) return;
      const stUp = String(o.stato || '').toUpperCase();
      if (stUp !== 'PRONTO_PER_SPEDIZIONE' && stUp !== 'COMPLETATO' && stUp !== 'SPEDITO') return;
      const mP = String(o.quantita || '').trim().match(/^(\d+)\s*conf\.?\s*[×x]\s*([\d.,]+)\s*kg/i);
      if (mP) {
        const nConf = parseInt(mP[1], 10) || 0;
        const wConf = parseFloat(mP[2].replace(',', '.')) || 0;
        const oKg = Number((nConf * wConf).toFixed(2));
        prelevatoKg += oKg;
        if (stUp !== 'SPEDITO') {
          lavoratoKg += oKg;
          totConfezioni += nConf;
          const tipo = String(o.formato_confezione || 'Confezione').trim();
          confByType[tipo] = (confByType[tipo] || 0) + nConf;
          const explicitPed = Number(o.pedane || o.num_pedane || 0) || 0;
          if (explicitPed > 0) {
            totPedane += explicitPed;
          } else if (nConf > 0) {
            const cpp = _resolveConfPerPedana(o.prodotto || crop.name, tipo, wConf);
            if (cpp > 0) totPedane += Math.ceil(nConf / cpp);
          }
        }
      }
      const mSc = String(o.pedane_o_lotto || '').match(/scarto\s*:\s*(\d+(?:[.,]\d+)?)\s*kg/i);
      if (mSc) {
        const scKg = parseFloat(mSc[1].replace(',', '.')) || 0;
        if (scKg > 0) {
          prelevatoKg += scKg;
          scartoKg += scKg;
        }
      }
    });
    const confezioniSummary = Object.entries(confByType).map(([tipo, count]) => ({ tipo, count }));

    prelevatoKg = Number(prelevatoKg.toFixed(2));
    inLavorazioneKg = Number(inLavorazioneKg.toFixed(2));
    lavoratoKg = Number(lavoratoKg.toFixed(2));
    scartoKg = Number(scartoKg.toFixed(2));
    const rett = (window.frigoRettifiche && typeof window.frigoRettifiche === 'object') ? window.frigoRettifiche : {};
    const campoKgRaw = Math.max(0, Number((pesatoKg - prelevatoKg).toFixed(2)));
    const campoOff = Number((rett.campo && rett.campo[crop.id]) || 0);
    const campoKg = Math.max(0, Number((campoKgRaw + campoOff).toFixed(2)));

    const lavoratoKgRaw = lavoratoKg;
    const lavOff = Number((rett.lavorato && rett.lavorato[crop.id]) || 0);
    lavoratoKg = Math.max(0, Number((lavoratoKgRaw + lavOff).toFixed(2)));
    if (lavoratoKg <= 0) lavoratoBatches = 0;

    totCampoKg += campoKg;
    totLavoratoKg += lavoratoKg;

    const unitCampoW = Math.max(0.1, Number(crop.harvestContainerWeight || crop.unitWeight) || 5);
    const campoColli = campoKg > 0 ? Math.max(1, Math.round(campoKg / unitCampoW)) : 0;

    const bd = (typeof computeProductLoadBreakdown === 'function') ? computeProductLoadBreakdown(crop.id) : null;
    const mezzoLabel = bd && bd.mezzo ? bd.mezzo.nome : 'Pedana';
    const contCampo = crop.harvestContainer || crop.container || 'Cassa';

    const saleCont = crop.saleContainer || contCampo;
    const salePack = crop.salePackage || '';
    const formatoVendita = salePack && salePack.toLowerCase() !== saleCont.toLowerCase()
      ? `${saleCont} • ${salePack}`
      : saleCont;

    return {
      crop,
      mezzoLabel,
      contCampo,
      unitCampoW,
      pesatoKg,
      prelevatoKg,
      inLavorazioneKg,
      campoKgRaw,
      campoKg,
      campoColli,
      formatoVendita,
      lavoratoKgRaw,
      lavoratoKg,
      lavoratoBatches,
      scartoKg,
      totConfezioni,
      totPedane,
      confezioniSummary
    };
  });

  return {
    items,
    totCampoKg: Number(totCampoKg.toFixed(2)),
    totLavoratoKg: Number(totLavoratoKg.toFixed(2))
  };
}

function _updateMagFrigoBadge() {
  const badge = document.getElementById('magHubBadge_frigo');
  if (!badge) return;
  const inv = _computeMagFrigoInventory();
  badge.textContent = `❄️ Campo: ${_formatMagQli(inv.totCampoKg)} • Pronto: ${_formatMagQli(inv.totLavoratoKg)}`;
}

function renderMagFrigoPanel() {
  _updateMagFrigoBadge();
  const cont = document.getElementById('magFrigoContainer');
  if (!cont) return;

  const inv = _computeMagFrigoInventory();
  const thStyle = 'font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;';
  const editRow = window._magFrigoEditRow || null;
  const miniBtn = 'padding: 3px 6px; border-radius: 6px; font-size: 11px; font-weight: 800; cursor: pointer; line-height: 1.2;';
  const editMini = `${miniBtn} background: rgba(52,211,153,0.14); border: 1px solid rgba(52,211,153,0.35); color: #34D399;`;
  const zeroMini = `${miniBtn} background: rgba(239,68,68,0.12); border: 1px solid rgba(239,68,68,0.32); color: #FCA5A5;`;

  const renderEditableCell = (tipo, cropId, cropName, qtyKg, rawKg, accentColor) => {
    const cid = _escapeMagHtml(cropId);
    const isEd = editRow && editRow.tipo === tipo && editRow.cropId === cropId;
    if (isEd) {
      return `
        <div style="display:inline-flex; align-items:center; gap:5px; justify-content:flex-end;">
          <input id="magFrigoQtyInput_${tipo}_${cid}" type="number" min="0" step="0.001" value="${(typeof _kgToQliRounded === 'function' ? _kgToQliRounded(qtyKg) : (Math.round(((Number(qtyKg || 0)) * 10) + 1e-9) / 1000)).toFixed(3)}"
            onkeydown="if(event.key==='Enter'){saveMagFrigoQty('${tipo}','${cid}',${rawKg});}else if(event.key==='Escape'){cancelEditMagFrigoQty();}"
            style="width:82px; background:#06140D; border:1.5px solid #34D399; color:#34D399; padding:5px 7px; border-radius:8px; font-size:13px; font-weight:900; text-align:right;">
          <span style="font-size:11px; color:#94A3B8; font-weight:700;">Q.li</span>
          <button type="button" onclick="saveMagFrigoQty('${tipo}','${cid}',${rawKg})" title="Salva" style="background:#10B981; border:none; color:#041E14; padding:5px 8px; border-radius:7px; font-size:11.5px; font-weight:900; cursor:pointer;">✓</button>
          <button type="button" onclick="cancelEditMagFrigoQty()" title="Annulla" style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#CBD5E1; padding:5px 7px; border-radius:7px; font-size:11.5px; font-weight:800; cursor:pointer;">✕</button>
        </div>
      `;
    }
    const valHtml = qtyKg > 0
      ? `<span style="font-size:15.5px; font-weight:900; color:${accentColor};">${_formatMagQli(qtyKg)}</span>`
      : `<span style="font-size:14px; font-weight:800; color:#64748B;">0,00 Q.li</span>`;
    return `
      <div style="display:inline-flex; align-items:center; gap:8px; justify-content:flex-end;">
        <span>${valHtml}</span>
        <span style="display:inline-flex; gap:4px;">
          <button type="button" onclick="startEditMagFrigoQty('${tipo}','${cid}')" style="${editMini}" title="Modifica quantità">✏️</button>
          <button type="button" onclick="resetMagFrigoQty('${tipo}','${cid}',${rawKg},'${String(cropName || '').replace(/'/g, "\\'")}')" style="${zeroMini}" title="Azzera quantità">↺</button>
        </span>
      </div>
    `;
  };

  const hdrEditBtn = document.getElementById('magFrigoHeaderEditBtn');
  if (hdrEditBtn) hdrEditBtn.style.display = (window._activeMagazzinoSection === 'frigo') ? 'inline-flex' : 'none';

  cont.innerHTML = `
    <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; overflow-x: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.35);">
      <table style="width: 100%; border-collapse: collapse; min-width: 720px; table-layout: fixed; text-align: left; font-variant-numeric: tabular-nums;">
        <colgroup>
          <col style="width: 23%;">
          <col style="width: 19%;">
          <col style="width: 19%;">
          <col style="width: 19%;">
          <col style="width: 12%;">
          <col style="width: 8%;">
        </colgroup>
        <thead>
          <tr style="background: rgba(0,0,0,0.35); border-bottom: 1px solid rgba(52,211,153,0.22);">
            <th style="${thStyle}">Prodotto</th>
            <th style="${thStyle} text-align: center;">Pesato Raccolto</th>
            <th style="${thStyle} text-align: center;">Confezionato</th>
            <th style="${thStyle} text-align: center;">Confezioni</th>
            <th style="${thStyle} text-align: center;">Pedane</th>
            <th style="${thStyle} text-align: right;">Azioni</th>
          </tr>
        </thead>
        <tbody>
          ${inv.items.length === 0 ? `
            <tr>
              <td colspan="6" style="padding: 32px 16px; text-align: center; color: #94A3B8; font-size: 13px;">Nessun prodotto in cella frigorifera.</td>
            </tr>
          ` : inv.items.map(it => {
            const hasAny = it.campoKg > 0 || it.lavoratoKg > 0;
            const cname = it.crop.name || it.crop.id;
            return `
              <tr style="border-bottom: 1px solid rgba(255,255,255,0.06); background: ${hasAny ? 'rgba(52,211,153,0.04)' : 'transparent'}; transition: background 0.18s ease;" onmouseenter="this.style.background='rgba(52,211,153,0.09)';" onmouseleave="this.style.background='${hasAny ? 'rgba(52,211,153,0.04)' : 'transparent'}';">
                <td style="padding: 13px 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                  <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                    <div style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px; background: rgba(16,185,129,0.16); border: 1px solid rgba(52,211,153,0.4); display: flex; align-items: center; justify-content: center; font-size: 18px;">
                      ${_escapeMagHtml(it.crop.icon || '🌱')}
                    </div>
                    <span style="font-size: 15px; font-weight: 850; color: #F8FAFC; overflow: hidden; text-overflow: ellipsis;">${_escapeMagHtml(cname)}</span>
                  </div>
                </td>
                <td style="padding: 13px 12px; text-align: center; white-space: nowrap;">
                  ${renderEditableCell('campo', it.crop.id, cname, it.campoKg, it.campoKgRaw, '#34D399')}
                </td>
                <td style="padding: 13px 12px; text-align: center; white-space: nowrap;">
                  ${renderEditableCell('lavorato', it.crop.id, cname, it.lavoratoKg, it.lavoratoKgRaw, '#34D399')}
                </td>
                <td style="padding: 13px 12px; text-align: center;">
                  ${it.confezioniSummary && it.confezioniSummary.length > 0 ? `
                    <div style="display:flex; flex-direction:column; gap:3px; align-items:center;">
                      ${it.confezioniSummary.map(cs => `
                        <span style="font-size:12px; font-weight:800; color:#E2E8F0; background:rgba(52,211,153,0.12); border:1px solid rgba(52,211,153,0.3); padding:3px 9px; border-radius:999px; white-space:nowrap;">
                          <strong style="color:#34D399;">${cs.count.toLocaleString('it-IT')}</strong> × ${_escapeMagHtml(cs.tipo)}
                        </span>
                      `).join('')}
                    </div>
                  ` : `<span style="font-size:13px; font-weight:700; color:#64748B;">—</span>`}
                </td>
                <td style="padding: 13px 12px; text-align: center; white-space: nowrap;">
                  ${it.totPedane > 0 ? `
                    <span style="font-size:12.5px; font-weight:850; color:#FBBF24; background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.35); padding:3px 10px; border-radius:999px; white-space:nowrap;">
                      🪵 ${it.totPedane.toLocaleString('it-IT')} ${it.totPedane === 1 ? 'pedana' : 'pedane'}
                    </span>
                  ` : `<span style="font-size:13px; font-weight:700; color:#64748B;">—</span>`}
                </td>
                <td style="padding: 13px 16px; text-align: right; white-space: nowrap;">
                  <button type="button" onclick="deleteMagFrigoProductRow('${_escapeMagHtml(cname)}')" title="Elimina riga dalla Cella Frigorifera"
                    style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#F87171; border-radius:7px; padding:5px 9px; font-size:12px; font-weight:800; cursor:pointer;">🗑</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function startEditMagFrigoQty(tipo, cropId) {
  window._magFrigoEditRow = { tipo, cropId };
  renderMagFrigoPanel();
  setTimeout(() => {
    const inp = document.getElementById(`magFrigoQtyInput_${tipo}_${cropId}`);
    if (inp) { inp.focus(); inp.select(); }
  }, 20);
}
window.startEditMagFrigoQty = startEditMagFrigoQty;

function cancelEditMagFrigoQty() {
  window._magFrigoEditRow = null;
  renderMagFrigoPanel();
}
window.cancelEditMagFrigoQty = cancelEditMagFrigoQty;

async function _persistMagFrigoQty(tipo, cropId, rawKg, targetKg, toastMsg) {
  try {
    const resp = await fetch('/api/magazzino/frigo/aggiorna', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo, cropId, currentRawKg: Number(rawKg) || 0, targetKg: Math.max(0, Number(targetKg) || 0) })
    });
    const data = await resp.json();
    if (data && data.ok) {
      window.frigoRettifiche = data.frigoRettifiche || { campo: {}, lavorato: {} };
      window._magFrigoEditRow = null;
      renderMagFrigoPanel();
      if (typeof showToast === 'function') showToast(toastMsg);
    }
  } catch (err) {
    console.error('Errore aggiornamento giacenza frigo:', err);
  }
}

function saveMagFrigoQty(tipo, cropId, rawKg) {
  const inp = document.getElementById(`magFrigoQtyInput_${tipo}_${cropId}`);
  const valQli = Math.max(0, parseFloat(inp ? inp.value : 0) || 0);
  const valKg = Number((valQli * 100).toFixed(2));
  _persistMagFrigoQty(tipo, cropId, rawKg, valKg, `Giacenza aggiornata a ${_formatMagQli(valKg)}`);
}
window.saveMagFrigoQty = saveMagFrigoQty;

function resetMagFrigoQty(tipo, cropId, rawKg, cropName) {
  _persistMagFrigoQty(tipo, cropId, rawKg, 0, `Quantità azzerata per ${cropName || cropId}`);
}
window.resetMagFrigoQty = resetMagFrigoQty;

function openMagFrigoGiacenzeModal() {
  let modal = document.getElementById('magFrigoGiacenzeModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'magFrigoGiacenzeModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.75); backdrop-filter:blur(4px); z-index:9999; display:none; align-items:center; justify-content:center; padding:16px;';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeMagFrigoGiacenzeModal();
    });
    document.body.appendChild(modal);
  }

  const inv = _computeMagFrigoInventory();
  window._magFrigoModalItems = inv.items;

  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid #34D399; border-radius:16px; width:95%; max-width:660px; max-height:85vh; display:flex; flex-direction:column; box-shadow:0 20px 50px rgba(0,0,0,0.75); color:white; font-family:inherit; overflow:hidden;">
      <div style="display:flex; justify-content:space-between; align-items:center; padding:18px 22px; border-bottom:1px solid rgba(255,255,255,0.1);">
        <div>
          <h3 style="margin:0; font-size:16.5px; font-weight:850; color:#34D399; display:flex; align-items:center; gap:8px;">
            <span>❄️</span>
            <span>Modifica Giacenze in Magazzino</span>
          </h3>
          <div style="font-size:12px; color:#94A3B8; margin-top:3px;">Aggiorna i quintali (Q.li) in giacenza per prodotti raccolti e confezionati.</div>
        </div>
        <button type="button" onclick="closeMagFrigoGiacenzeModal()" style="background:none; border:none; color:#94A3B8; font-size:24px; cursor:pointer; font-weight:bold; line-height:1;">&times;</button>
      </div>

      <div style="padding:14px 22px; overflow-y:auto; flex:1;">
        ${inv.items.length === 0 ? `
          <div style="text-align:center; padding:28px 12px; color:#94A3B8; font-size:13px;">Nessun prodotto configurato in Cella Frigorifera.</div>
        ` : `
          <div style="display:grid; grid-template-columns: 1.4fr 1fr 1fr; gap:10px; padding:0 4px 10px 4px; border-bottom:1px solid rgba(52,211,153,0.2); font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#94A3B8;">
            <div>Prodotto</div>
            <div style="text-align:center;">Raccolto (Q.li)</div>
            <div style="text-align:center;">Confezionato (Q.li)</div>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px; margin-top:10px;">
            ${inv.items.map((it, idx) => `
              <div style="display:grid; grid-template-columns: 1.4fr 1fr 1fr; gap:10px; align-items:center; background:rgba(13,42,28,0.65); border:1px solid rgba(52,211,153,0.18); border-radius:10px; padding:10px 12px;">
                <div style="display:flex; align-items:center; gap:9px; min-width:0;">
                  <span style="font-size:18px; flex-shrink:0;">${_escapeMagHtml(it.crop.icon || '🌱')}</span>
                  <span style="font-size:13.5px; font-weight:800; color:#F8FAFC; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${_escapeMagHtml(it.crop.name || it.crop.id)}</span>
                </div>
                <div style="display:flex; align-items:center; justify-content:center; gap:5px;">
                  <input type="number" min="0" step="0.001" id="frigoModalCampo_${idx}" value="${(typeof _kgToQliRounded === 'function' ? _kgToQliRounded(it.campoKg) : (Math.round(((Number(it.campoKg || 0)) * 10) + 1e-9) / 1000)).toFixed(3)}"
                    style="width:92px; background:#06140D; border:1.5px solid rgba(52,211,153,0.45); border-radius:8px; padding:7px 9px; color:#34D399; font-size:13px; font-weight:800; text-align:right; outline:none; box-sizing:border-box;">
                  <span style="font-size:11px; color:#94A3B8; font-weight:700;">Q.li</span>
                </div>
                <div style="display:flex; align-items:center; justify-content:center; gap:5px;">
                  <input type="number" min="0" step="0.001" id="frigoModalLavorato_${idx}" value="${(typeof _kgToQliRounded === 'function' ? _kgToQliRounded(it.lavoratoKg) : (Math.round(((Number(it.lavoratoKg || 0)) * 10) + 1e-9) / 1000)).toFixed(3)}"
                    style="width:92px; background:#06140D; border:1.5px solid rgba(52,211,153,0.45); border-radius:8px; padding:7px 9px; color:#34D399; font-size:13px; font-weight:800; text-align:right; outline:none; box-sizing:border-box;">
                  <span style="font-size:11px; color:#94A3B8; font-weight:700;">Q.li</span>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <div style="display:flex; justify-content:flex-end; gap:10px; padding:14px 22px; border-top:1px solid rgba(255,255,255,0.1); background:rgba(0,0,0,0.2);">
        <button type="button" onclick="closeMagFrigoGiacenzeModal()" style="background:rgba(255,255,255,0.08); border:none; color:#CBD5E1; font-weight:700; font-size:12.5px; padding:9px 16px; border-radius:8px; cursor:pointer;">Annulla</button>
        <button type="button" id="magFrigoModalSaveBtn" onclick="saveMagFrigoGiacenzeModal()" style="background:linear-gradient(135deg, #059669, #10B981); border:none; color:white; font-weight:800; font-size:13px; padding:9px 20px; border-radius:8px; cursor:pointer; box-shadow:0 4px 12px rgba(16,185,129,0.35);">💾 Salva Giacenze</button>
      </div>
    </div>
  `;

  modal.style.display = 'flex';
}
window.openMagFrigoGiacenzeModal = openMagFrigoGiacenzeModal;

function closeMagFrigoGiacenzeModal() {
  const modal = document.getElementById('magFrigoGiacenzeModal');
  if (modal) modal.style.display = 'none';
}
window.closeMagFrigoGiacenzeModal = closeMagFrigoGiacenzeModal;

async function saveMagFrigoGiacenzeModal() {
  const items = Array.isArray(window._magFrigoModalItems) ? window._magFrigoModalItems : [];
  const saveBtn = document.getElementById('magFrigoModalSaveBtn');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Salvataggio...';
  }

  let updatedCount = 0;
  try {
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const inpCampo = document.getElementById(`frigoModalCampo_${idx}`);
      const inpLav = document.getElementById(`frigoModalLavorato_${idx}`);
      const newCampoQli = Math.max(0, parseFloat(inpCampo ? inpCampo.value : (Number(it.campoKg || 0) / 100)) || 0);
      const newLavQli = Math.max(0, parseFloat(inpLav ? inpLav.value : (Number(it.lavoratoKg || 0) / 100)) || 0);
      const newCampo = Number((newCampoQli * 100).toFixed(2));
      const newLav = Number((newLavQli * 100).toFixed(2));

      if (Math.abs(newCampo - Number(it.campoKg || 0)) > 0.001) {
        const resp = await fetch('/api/magazzino/frigo/aggiorna', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tipo: 'campo', cropId: it.crop.id, currentRawKg: Number(it.campoKgRaw) || 0, targetKg: newCampo })
        });
        const data = await resp.json();
        if (data && data.ok) {
          window.frigoRettifiche = data.frigoRettifiche || { campo: {}, lavorato: {} };
          updatedCount++;
        }
      }

      if (Math.abs(newLav - Number(it.lavoratoKg || 0)) > 0.001) {
        const resp = await fetch('/api/magazzino/frigo/aggiorna', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tipo: 'lavorato', cropId: it.crop.id, currentRawKg: Number(it.lavoratoKgRaw) || 0, targetKg: newLav })
        });
        const data = await resp.json();
        if (data && data.ok) {
          window.frigoRettifiche = data.frigoRettifiche || { campo: {}, lavorato: {} };
          updatedCount++;
        }
      }
    }

    closeMagFrigoGiacenzeModal();
    renderMagFrigoPanel();
    if (typeof showToast === 'function') {
      showToast(updatedCount > 0 ? `✅ Giacenze magazzino aggiornate (${updatedCount} modifiche).` : 'Nessuna modifica effettuata.');
    }
  } catch (err) {
    console.error('Errore salvataggio giacenze frigo:', err);
    if (typeof showToast === 'function') showToast('Errore durante il salvataggio delle giacenze.');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = '💾 Salva Giacenze';
    }
  }
}
window.saveMagFrigoGiacenzeModal = saveMagFrigoGiacenzeModal;

function openMagFrigoHub() {
  window._selectedMagFrigoSub = null;
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');
  if (backBtn) {
    backBtn.style.display = window._magEntryDirect ? 'none' : 'inline-flex';
    backBtn.title = 'Torna al Magazzino';
  }
  if (title) title.textContent = '❄️ Cella Frigorifera';
  if (sub) sub.textContent = 'Riepilogo per prodotto tra pesato raccolto e confezionato.';
  renderMagFrigoPanel();
}
window.openMagFrigoHub = openMagFrigoHub;

function openMagFrigoSub(subKey) {
  window._selectedMagFrigoSub = (subKey === 'lavorato') ? 'lavorato' : 'campo';
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');
  if (backBtn) {
    backBtn.style.display = 'inline-flex';
    backBtn.title = 'Torna a Stoccaggio in Frigorifero';
  }
  if (window._selectedMagFrigoSub === 'lavorato') {
    if (title) title.textContent = '🏷️ Frigorifero — Prodotto Lavorato Pronto per la Vendita';
    if (sub) sub.textContent = 'Giacenze in cella frigorifera del prodotto confezionato pronto per la vendita.';
  } else {
    if (title) title.textContent = '🌾 Frigorifero — Prodotto Pesato Direttamente dal Campo';
    if (sub) sub.textContent = 'Giacenze in cella frigorifera del prodotto grezzo pesato direttamente all\'arrivo dai campi.';
  }
  renderMagFrigoPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openMagFrigoSub = openMagFrigoSub;

function _renderMagFrigoFilters() {
  _updateMagFrigoBadge();
}

function filtraCellaFrigoMagazzino(cella) {
  window._selectedMagFrigoCell = cella || 'ALL';
  renderMagFrigoPanel();
}
window.filtraCellaFrigoMagazzino = filtraCellaFrigoMagazzino;

