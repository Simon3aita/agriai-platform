/**
 * AiGrario — Dashboard Titolare
 * Modulo: 04_linea_di_trasformazione.js
 * Settore: ⚙️ Linea di Trasformazione (sector-magazzino)
 * Descrizione: Gestione lavorazioni ordini, scarto e stato avanzamento preparazione.
 */

// ============================================================================
// SEZIONE 3: LAVORAZIONI ORDINI COMMERCIALI VIA TELEGRAM & SCARTO
// ============================================================================

function _getMagLavorazioniList() {
  if (!Array.isArray(window.lavorazioniMagazzino)) {
    window.lavorazioniMagazzino = [];
  }
  return window.lavorazioniMagazzino;
}

function _getMagCellaStockByProduct() {
  const stockMap = {};
  const inv = _computeMagFrigoInventory();
  inv.items.forEach(it => {
    const key = String(it.crop.name || it.crop.id || '').trim().toLowerCase();
    if (key) {
      stockMap[key] = { label: `${it.crop.icon || '🌱'} ${it.crop.name}`, kg: it.campoKg };
    }
  });
  return stockMap;
}

function _evalOrderCellaAvailability(ord, stockMap) {
  const righe = Array.isArray(ord.righe) ? ord.righe : [];
  if (righe.length === 0) return { badgeClass: 'b-green', label: '🟢 Da verificare in Cella', availableKg: 0 };
  let minRatio = 1;
  let totAvail = 0;
  righe.forEach(r => {
    const pName = String(r.prodotto || '').trim().toLowerCase();
    const reqKg = Number(r.pesoRichiestoKg) || 0;
    const key = Object.keys(stockMap).find(k => pName && (k.includes(pName) || pName.includes(k)));
    const avail = key ? stockMap[key].kg : 0;
    totAvail += avail;
    if (reqKg > 0) {
      minRatio = Math.min(minRatio, avail / reqKg);
    } else if (avail <= 0) {
      minRatio = 0;
    }
  });
  if (minRatio >= 1) {
    return { badgeClass: 'b-green', label: `🟢 Disponibile in Cella (${_formatMagQli(totAvail)})`, availableKg: totAvail };
  }
  if (minRatio > 0) {
    return { badgeClass: 'b-amber', label: `🟡 Parziale in Cella (${_formatMagQli(totAvail)})`, availableKg: totAvail };
  }
  return { badgeClass: 'b-red', label: '🔴 Non in Cella (Attesa Campi)', availableKg: 0 };
}

function _updateMagLavorazioniBadge() {
  const list = _getMagLavorazioniList();
  const nTodo = list.filter(o => (o.stato || 'da_lavorare') === 'da_lavorare').length;
  const nProg = list.filter(o => o.stato === 'in_lavorazione').length;
  const nReady = list.filter(o => o.stato === 'pronto_spedizione').length;
  const badge = document.getElementById('magHubBadge_lavorazioni');
  if (badge) {
    badge.textContent = `📦 ${nTodo + nProg} da lavorare • ${nReady} pronti`;
  }
}

function setMagLavFilter(filterKey) {
  window._magLavFilter = filterKey || 'all';
  renderMagLavorazioniPanel();
}
window.setMagLavFilter = setMagLavFilter;

function toggleMagNewOrdineForm() {
  window._magShowNewOrdineForm = !window._magShowNewOrdineForm;
  renderMagLavorazioniPanel();
}
window.toggleMagNewOrdineForm = toggleMagNewOrdineForm;

function updateMagLavWastePreview(orderId) {
  const gEl = document.getElementById(`lavGrezzo_${orderId}`);
  const nEl = document.getElementById(`lavNetto_${orderId}`);
  const sEl = document.getElementById(`lavScarto_${orderId}`);
  const outEl = document.getElementById(`lavScartoLive_${orderId}`);
  if (!gEl || !nEl || !sEl) return;
  const grezzo = Math.max(0, parseFloat(gEl.value) || 0);
  const netto = Math.max(0, parseFloat(nEl.value) || 0);
  const autoScarto = Math.max(0, Number((grezzo - netto).toFixed(2)));
  if (grezzo > 0 && netto > 0) {
    sEl.value = autoScarto;
  }
  const scarto = Math.max(0, parseFloat(sEl.value) || 0);
  if (outEl) {
    const pct = grezzo > 0 ? ` (${((scarto / grezzo) * 100).toFixed(1)}%)` : '';
    outEl.textContent = `${_formatMagQli(scarto)}${pct}`;
  }
}
window.updateMagLavWastePreview = updateMagLavWastePreview;

async function submitMagNewOrdineTelegram() {
  const cliEl = document.getElementById('magNewLavCliente');
  const dateEl = document.getElementById('magNewLavData');
  const prodEl = document.getElementById('magNewLavProdotto');
  const colliEl = document.getElementById('magNewLavColli');
  const imbEl = document.getElementById('magNewLavImballo');
  const kgEl = document.getElementById('magNewLavKg');
  const noteEl = document.getElementById('magNewLavNote');

  const cliente = ((cliEl && cliEl.value) || '').trim() || 'Richiesta Produzione';
  const payload = {
    cliente,
    dataConsegna: (dateEl && dateEl.value) || _getTodayIsoLocalMag(),
    prodotto: (prodEl && prodEl.value) || 'Fragole',
    colli: Math.max(0, parseInt((colliEl && colliEl.value) || '0', 10) || 0),
    imballo: (imbEl && imbEl.value) || '',
    pesoRichiestoKg: Math.max(0, parseFloat((kgEl && kgEl.value) || '0') || 0),
    note: (noteEl && noteEl.value || '').trim(),
    richiedente: 'Titolare (Dashboard)',
    canale: 'Dashboard Titolare'
  };

  try {
    const resp = await fetch('/api/magazzino/lavorazioni/invia_telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await resp.json();
    if (data && data.ok) {
      window.lavorazioniMagazzino = data.lavorazioniMagazzino || _getMagLavorazioniList();
      if (typeof fetchLiveTelegramUpdates === 'function') {
        await fetchLiveTelegramUpdates();
      }
      window._magShowNewOrdineForm = false;
      window._magNewLavDraft = null;
      renderMagLavorazioniPanel();
      _updateMagLavorazioniBadge();
      const sentTxt = data.telegram && data.telegram.sent
        ? `Richiesta inviata su Telegram alla Linea Produttiva (${data.telegram.recipients} destinatari)!`
        : 'Richiesta salvata in Lavorazioni (collega il Responsabile Linea Produttiva su Telegram).';
      if (typeof showToast === 'function') showToast(sentTxt);
    }
  } catch (err) {
    console.error('Errore invio ordine lavorazione:', err);
  }
}
window.submitMagNewOrdineTelegram = submitMagNewOrdineTelegram;

async function resendMagLavToTelegram(orderId) {
  try {
    const resp = await fetch('/api/magazzino/lavorazioni/invia_telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId })
    });
    const data = await resp.json();
    if (data && data.ok) {
      window.lavorazioniMagazzino = data.lavorazioniMagazzino || _getMagLavorazioniList();
      renderMagLavorazioniPanel();
      const msg = data.telegram && data.telegram.sent
        ? `Ordine inoltrato al Bot Telegram Magazzino!`
        : 'Bot Magazzino non ancora collegato nelle Impostazioni Telegram.';
      if (typeof showToast === 'function') showToast(msg);
    }
  } catch (err) {
    console.error('Errore reinvio Telegram lavorazione:', err);
  }
}
window.resendMagLavToTelegram = resendMagLavToTelegram;

async function updateMagLavOrder(orderId, nextStato = null) {
  const gEl = document.getElementById(`lavGrezzo_${orderId}`);
  const nEl = document.getElementById(`lavNetto_${orderId}`);
  const sEl = document.getElementById(`lavScarto_${orderId}`);
  const pEl = document.getElementById(`lavPedane_${orderId}`);
  const mEl = document.getElementById(`lavMezzo_${orderId}`);
  const cEl = document.getElementById(`lavColli_${orderId}`);

  const payload = { id: orderId };
  if (nextStato) payload.stato = nextStato;
  if (gEl) payload.pesoGrezzoPrelevatoKg = Math.max(0, parseFloat(gEl.value) || 0);
  if (nEl) payload.pesoNettoLavoratoKg = Math.max(0, parseFloat(nEl.value) || 0);
  if (sEl) payload.pesoScartoKg = Math.max(0, parseFloat(sEl.value) || 0);
  if (pEl) payload.pedane = Math.max(1, parseInt(pEl.value || '1', 10) || 1);
  if (mEl) payload.mezzoTrasporto = mEl.value;
  if (cEl) payload.colli = Math.max(0, parseInt(cEl.value || '0', 10) || 0);

  try {
    const resp = await fetch('/api/magazzino/lavorazioni/aggiorna', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await resp.json();
    if (data && data.ok) {
      window.lavorazioniMagazzino = data.lavorazioniMagazzino || _getMagLavorazioniList();
      if (Array.isArray(data.spedizioniLive)) {
        window.spedizioniLive = data.spedizioniLive;
        if (typeof applyTrucksUI === 'function') applyTrucksUI();
      }
      renderMagLavorazioniPanel();
      _updateMagLavorazioniBadge();
      const msg = nextStato === 'pronto_spedizione'
        ? 'Lavorazione completata! Ordine inviato a Spedizioni e scaricato da Cella.'
        : (nextStato === 'in_lavorazione' ? 'Lavorazione avviata!' : 'Dati lavorazione e scarto salvati!');
      if (typeof showToast === 'function') showToast(msg);
    }
  } catch (err) {
    console.error('Errore aggiornamento lavorazione:', err);
  }
}
window.updateMagLavOrder = updateMagLavOrder;

async function deleteMagLavOrder(orderId) {
  try {
    const resp = await fetch('/api/magazzino/lavorazioni/aggiorna', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId, action: 'delete' })
    });
    const data = await resp.json();
    if (data && data.ok) {
      window.lavorazioniMagazzino = data.lavorazioniMagazzino || [];
      if (Array.isArray(data.spedizioniLive)) {
        window.spedizioniLive = data.spedizioniLive;
        if (typeof applyTrucksUI === 'function') applyTrucksUI();
      }
      renderMagLavorazioniPanel();
      _updateMagLavorazioniBadge();
    }
  } catch (err) {
    console.error('Errore eliminazione lavorazione:', err);
  }
}
window.deleteMagLavOrder = deleteMagLavOrder;

function _renderMagLavEmptyBox(icon, title, subtitle) {
  return `
    <div style="text-align:center; padding:42px 20px; background:rgba(9,30,21,0.75); border:1.5px dashed rgba(52,211,153,0.32); border-radius:16px; color:#94A3B8;">
      <div style="font-size:32px; margin-bottom:8px;">${icon}</div>
      <div style="font-size:15px; font-weight:800; color:#F8FAFC;">${title}</div>
      <div style="font-size:12.5px; margin-top:6px; max-width:560px; margin-inline:auto; line-height:1.5;">${subtitle}</div>
    </div>
  `;
}

function renderMagLavorazioniPanel() {
  const frigoHdrBtn = document.getElementById('magFrigoHeaderEditBtn');
  if (frigoHdrBtn) frigoHdrBtn.style.display = 'none';
  const cont = document.getElementById('magLavorazioniContainer');
  _updateMagLavorazioniBadge();
  if (!cont) return;

  const list = _getMagLavorazioniList();
  const stockMap = _getMagCellaStockByProduct();
  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];

  const prepList = list.filter(o => (o.stato || 'da_lavorare') !== 'pronto_spedizione');
  const nTodo = prepList.filter(o => (o.stato || 'da_lavorare') === 'da_lavorare').length;
  const nProg = prepList.filter(o => o.stato === 'in_lavorazione').length;
  const prepReqKg = prepList.reduce((acc, o) => acc + (Number(o.pesoRichiestoTotKg) || 0), 0);
  const readyList = list.filter(o => o.stato === 'pronto_spedizione' && !o.speditoCompletato);

  // --- VISTA PRINCIPALE (window._selectedMagLavCropId == null): TABELLA UNICA "LAVORAZIONI PRONTE" CLICCABILE PER APRIRE IL REGISTRO DEL PRODOTTO ---
  const sortedCropsAll = [...cropList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));

  if (!window._selectedMagLavCropId) {
    const inv = _computeMagFrigoInventory();
    const invByCropId = {};
    const frigoCrops = [];
    (inv.items || []).forEach(it => {
      if (it && it.crop) {
        invByCropId[it.crop.id] = it;
        frigoCrops.push(it.crop);
      }
    });

    const readyRows = frigoCrops.map(c => {
      const cname = c.name || c.id;
      const icon = c.icon || '🌱';
      const defaultPack = c.saleContainer || c.harvestContainer || 'Confezione';
      let kg = 0;
      let colli = 0;
      let packTypes = new Set();
      readyList.forEach(ord => {
        const righe = Array.isArray(ord.righe) && ord.righe.length > 0 ? ord.righe : [];
        const ordNetto = Number(ord.pesoNettoLavoratoKg) || 0;
        const ordReqTot = righe.reduce((s, r) => s + (Number(r.pesoRichiestoKg) || 0), 0);
        righe.forEach((r, idx) => {
          if (!_matchesMagCrop || !_matchesMagCrop(r.prodotto, c)) return;
          if (r.imballo) packTypes.add(String(r.imballo).trim());
          colli += Number(r.colli != null ? r.colli : (righe.length === 1 ? ord.colli : 0)) || 0;
          let kgRow = Number(r.pesoRichiestoKg) || 0;
          if (ordNetto > 0) {
            kgRow = ordReqTot > 0 ? (ordNetto * (kgRow / ordReqTot)) : (idx === 0 ? ordNetto : 0);
          }
          kg += kgRow;
        });
      });
      const prepCount = prepList.filter(o => Array.isArray(o.righe) && o.righe.some(r => _matchesMagCrop && _matchesMagCrop(r.prodotto, c))).length;
      const invItem = invByCropId[c.id] || {};
      return {
        cropId: c.id,
        prodName: cname,
        icon,
        packType: packTypes.size > 0 ? Array.from(packTypes).join(', ') : defaultPack,
        kg,
        colli,
        prepCount,
        inLavorazioneKg: Number(invItem.inLavorazioneKg) || 0,
        scartoKg: Number(invItem.scartoKg) || 0
      };
    });

    if (!window._ordiniLavorazioneLoaded && typeof fetchOrdiniLavorazioneDB === 'function') {
      fetchOrdiniLavorazioneDB(true);
    }
    const dbOrdiniLinea = Array.isArray(window._ordiniLavorazioneDB) ? window._ordiniLavorazioneDB : [];
    const renderStatoBadge = typeof window._renderOrdiniLavStatoBadge === 'function'
      ? window._renderOrdiniLavStatoBadge
      : (s) => `<span>${_escapeMagHtml(s)}</span>`;

    const thReady = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:13px 16px; white-space:nowrap;';
    cont.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div style="font-size:13px; font-weight:800; color:#34D399;">⚙️ Coda Ordini in Linea di Lavorazione (${dbOrdiniLinea.length})</div>
        <button type="button" onclick="if(typeof fetchOrdiniLavorazioneDB==='function') fetchOrdiniLavorazioneDB(true);" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.16); color:#CBD5E1; font-weight:750; font-size:11.5px; padding:6px 11px; border-radius:8px; cursor:pointer;">🔄 Aggiorna Coda</button>
      </div>
      <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.32); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35); margin-bottom:20px;">
        <table style="width:100%; border-collapse:collapse; min-width:780px; text-align:left;">
          <thead>
            <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
              <th style="${thReady}">Data / Ora Invio</th>
              <th style="${thReady}">Prodotto &amp; Formato</th>
              <th style="${thReady}">Quantità</th>
              <th style="${thReady}">Responsabile</th>
              <th style="${thReady}">Stato Lavorazione</th>
              <th style="${thReady} text-align:right;">Scadenza</th>
            </tr>
          </thead>
          <tbody>
            ${dbOrdiniLinea.length === 0 ? `
              <tr>
                <td colspan="6" style="padding:24px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                  Nessun ordine in coda. Gli ordini creati dal Ragioniere (da <strong>Ordini di Lavorazioni</strong> o via <code>/nuovo_ordine</code> su Telegram) appariranno qui in tempo reale.
                </td>
              </tr>
            ` : dbOrdiniLinea.map(o => {
              const dtObj = o.timestamp_creazione ? new Date(o.timestamp_creazione) : null;
              const isValidDt = dtObj && !isNaN(dtObj.getTime());
              const oraInvio = isValidDt ? dtObj.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '—';
              const dataInvio = isValidDt ? dtObj.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
              const respShort = o.responsabile_nome
                ? (typeof _formatShortPersonName === 'function' ? _formatShortPersonName(o.responsabile_nome) : o.responsabile_nome)
                : '';
              return `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                <td style="padding:11px 16px; white-space:nowrap;">
                  <div style="font-size:13.5px; font-weight:850; color:#F8FAFC;">${_escapeMagHtml(oraInvio)}</div>
                  ${dataInvio ? `<div style="font-size:11px; color:#94A3B8; margin-top:2px;">${_escapeMagHtml(dataInvio)}</div>` : ''}
                </td>
                <td style="padding:11px 16px;">
                  <div style="font-size:13px; font-weight:800; color:#F8FAFC;">${_escapeMagHtml(o.prodotto || '—')}</div>
                  <div style="font-size:11.5px; color:#94A3B8;">📦 ${_escapeMagHtml(o.formato_confezione || '—')}</div>
                </td>
                <td style="padding:11px 16px; font-size:13px; font-weight:850; color:#34D399; white-space:nowrap;">${_escapeMagHtml(o.quantita || '—')}</td>
                <td style="padding:11px 16px; font-size:12.5px; font-weight:700; color:#CBD5E1;">${respShort ? `👷 ${_escapeMagHtml(respShort)}` : '<span style="color:#64748B;">In attesa</span>'}</td>
                <td style="padding:11px 16px;">
                  <div>${renderStatoBadge(o.stato)}</div>
                  ${o.note_problema ? `<div style="font-size:11px; color:#FCA5A5; margin-top:3px;">⚠️ ${_escapeMagHtml(o.note_problema)}</div>` : ''}
                  ${o.pedane_o_lotto ? `<div style="font-size:11px; color:#6EE7B7; margin-top:3px;">🪵 ${_escapeMagHtml(o.pedane_o_lotto)}</div>` : ''}
                </td>
                <td style="padding:11px 16px; text-align:right; font-size:12px; color:#CBD5E1; white-space:nowrap;">⏰ ${_escapeMagHtml(o.scadenza_consegna || '—')}</td>
              </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.25); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35);">
        <table style="width:100%; border-collapse:collapse; min-width:920px; table-layout:fixed; text-align:left; font-variant-numeric:tabular-nums;">
          <colgroup>
            <col style="width:22%;">
            <col style="width:16%;">
            <col style="width:18%;">
            <col style="width:16%;">
            <col style="width:14%;">
            <col style="width:14%;">
          </colgroup>
          <thead>
            <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
              <th style="${thReady}">Prodotto</th>
              <th style="${thReady} text-align:center;">In lavorazione</th>
              <th style="${thReady} text-align:center;">Tipo di confezione</th>
              <th style="${thReady} text-align:center;">Confezionato</th>
              <th style="${thReady} text-align:center;">Quantità confezioni</th>
              <th style="${thReady} text-align:right;">Scarto</th>
            </tr>
          </thead>
          <tbody>
            ${readyRows.length === 0 ? `
              <tr>
                <td colspan="6" style="padding:32px 16px; text-align:center; color:#94A3B8; font-size:13px;">Nessun prodotto presente in Cella Frigorifera.</td>
              </tr>
            ` : readyRows.map(row => {
              const hasQty = row.kg > 0 || row.colli > 0 || row.prepCount > 0 || row.inLavorazioneKg > 0 || row.scartoKg > 0;
              const baseBg = hasQty ? 'rgba(52,211,153,0.04)' : 'transparent';
              return `
                <tr onclick="openMagLavorazioniProductDetail('${_escapeMagHtml(row.cropId)}')"
                  style="cursor:pointer; border-bottom:1px solid rgba(255,255,255,0.06); background:${baseBg}; transition:background 0.18s ease;"
                  onmouseenter="this.style.background='rgba(52,211,153,0.10)';"
                  onmouseleave="this.style.background='${baseBg}';">
                  <td style="padding:13px 16px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                    <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                      <div style="width:34px; height:34px; flex-shrink:0; border-radius:10px; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.4); display:flex; align-items:center; justify-content:center; font-size:18px;">
                        ${_escapeMagHtml(row.icon)}
                      </div>
                      <span style="font-size:15px; font-weight:850; color:#F8FAFC; overflow:hidden; text-overflow:ellipsis;">${_escapeMagHtml(row.prodName)}</span>
                      ${row.prepCount > 0 ? `<span style="font-size:10.5px; font-weight:800; color:#FCD34D; background:rgba(251,191,36,0.14); border:1px solid rgba(251,191,36,0.35); padding:2px 7px; border-radius:999px;">${row.prepCount} in prep.</span>` : ''}
                    </div>
                  </td>
                  <td style="padding:13px 12px; text-align:center; white-space:nowrap;">
                    ${row.inLavorazioneKg > 0
                      ? `<span style="font-size:15.5px; font-weight:900; color:#7DD3FC;">${_formatMagQli(row.inLavorazioneKg)}</span>`
                      : `<span style="font-size:14px; font-weight:800; color:#64748B;">0,00 Q.li</span>`}
                  </td>
                  <td style="padding:13px 12px; text-align:center; font-size:13.5px; color:#CBD5E1; font-weight:700; white-space:nowrap;">
                    ${_escapeMagHtml(row.packType)}
                  </td>
                  <td style="padding:13px 12px; text-align:center; white-space:nowrap;">
                    ${row.kg > 0
                      ? `<span style="font-size:16px; font-weight:900; color:#34D399;">${_formatMagQli(row.kg)}</span>`
                      : `<span style="font-size:14px; font-weight:800; color:#64748B;">0,00 Q.li</span>`}
                  </td>
                  <td style="padding:13px 12px; text-align:center; white-space:nowrap;">
                    ${row.colli > 0
                      ? `<span style="font-size:16px; font-weight:900; color:#F8FAFC;">${Math.round(row.colli).toLocaleString('it-IT')}</span>`
                      : `<span style="font-size:14px; font-weight:800; color:#64748B;">0</span>`}
                  </td>
                  <td style="padding:13px 16px; text-align:right; white-space:nowrap;">
                    ${row.scartoKg > 0
                      ? `<span style="font-size:15px; font-weight:850; color:#FCA5A5;">${_formatMagQli(row.scartoKg)}</span>`
                      : `<span style="font-size:14px; font-weight:800; color:#64748B;">0,00 Q.li</span>`}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  // --- VISTA DETTAGLIO PRODOTTO SELEZIONATO: 2 COLONNE (CHAT + REGISTRO ORDINI DA PREPARARE) ---
  const selectedCrop = sortedCropsAll.find(c => c.id === window._selectedMagLavCropId) || null;
  const cropLabel = selectedCrop ? (selectedCrop.name || selectedCrop.id) : '';
  const cropPrepList = selectedCrop
    ? prepList.filter(o => Array.isArray(o.righe) && o.righe.some(r => _matchesMagCrop && _matchesMagCrop(r.prodotto, selectedCrop)))
    : prepList;
  const nCropTodo = cropPrepList.filter(o => (o.stato || 'da_lavorare') === 'da_lavorare').length;
  const nCropProg = cropPrepList.filter(o => o.stato === 'in_lavorazione').length;

  // Layout a 2 colonne (come Campo e Pesate): Richieste inviate (chat) | Tabella ordini da preparare
  const activeFilter = (window._magLavFilter === 'da_lavorare' || window._magLavFilter === 'in_lavorazione')
    ? window._magLavFilter
    : 'all';
  const filteredPrep = cropPrepList.filter(o => {
    const st = o.stato || 'da_lavorare';
    if (activeFilter === 'all') return true;
    return st === activeFilter;
  });

  const prevChatBody = document.getElementById('magLavChatBody');
  const prevChatScroll = prevChatBody ? prevChatBody.scrollTop : 0;

  const pillBtn = (key, label, count) => {
    const isAct = activeFilter === key;
    return `
      <button type="button" onclick="setMagLavFilter('${key}')"
        style="padding:7px 13px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer; border:1px solid ${isAct ? '#34D399' : 'rgba(52,211,153,0.3)'}; background:${isAct ? 'rgba(16,185,129,0.22)' : 'rgba(6,20,13,0.65)'}; color:${isAct ? '#34D399' : '#CBD5E1'};">
        ${label} (${count})
      </button>
    `;
  };

  const _stripTags = (s) => String(s || '').replace(/<[^>]+>/g, '');
  const _fmtTime = (ts) => {
    const dt = ts ? new Date(ts) : null;
    if (!dt || isNaN(dt.getTime())) return { ora: '--:--', data: '' };
    return {
      ora: dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
      data: dt.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })
    };
  };
  const _roleBadge = (txt) => {
    const t = String(txt || '').toLowerCase();
    if (t.includes('ragion')) return { icon: '🧾', label: 'Ragioniere', color: '#FCD34D' };
    if (t.includes('titolar') || t.includes('direz') || t.includes('dashboard')) return { icon: '👑', label: 'Titolare', color: '#FCD34D' };
    if (t.includes('linea') || t.includes('confezion') || t.includes('produz')) return { icon: '⚙️', label: 'Linea Produttiva', color: '#34D399' };
    if (t.includes('magazz') || t.includes('carrell') || t.includes('mulett')) return { icon: '📦', label: 'Magazzino', color: '#34D399' };
    if (t.includes('commerc') || t.includes('spediz')) return { icon: '💼', label: 'Commerciale', color: '#7DD3FC' };
    return { icon: '👤', label: 'Operatore', color: '#93C5FD' };
  };

  // --- COLONNA SINISTRA: messaggi inviati (richieste Titolare / Ragioniere + risposte Linea Produttiva) ---
  const feedAll = Array.isArray(window.telegramFeed) ? window.telegramFeed : [];
  const lavMsgs = feedAll
    .filter(m => {
      if (!m || !(m.intent === 'nuovo_ordine' || m.intent === 'lavorazione_ordine' || m.category === 'lavorazione')) return false;
      if (!selectedCrop) return true;
      return (_matchesMagCrop && _matchesMagCrop(m.prodotto, selectedCrop)) || String(m.text || '').toLowerCase().includes(cropLabel.toLowerCase());
    })
    .slice()
    .sort((a, b) => String(a.timestamp || '').localeCompare(String(b.timestamp || '')))
    .slice(-40);

  const chatHtml = lavMsgs.length === 0 ? `
    <div style="text-align:center; padding:40px 18px; color:#94A3B8;">
      <div style="font-size:32px; margin-bottom:10px;">📡</div>
      <div style="font-size:14px; font-weight:800; color:white;">Nessuna richiesta inviata</div>
      <div style="font-size:11.5px; margin-top:6px; line-height:1.5;">
        Il Titolare o il Ragioniere scrivono (o mandano un vocale) al Bot Telegram, ad esempio:<br>
        <i style="color:#CBD5E1;">«Prepara 80 cassette di fragole per Ortofrutta Centrale»</i><br>
        L'ordine compare nella tabella e il Responsabile della Linea Produttiva lo riceve subito su Telegram.
      </div>
    </div>
  ` : lavMsgs.map(m => {
    const { ora, data } = _fmtTime(m.timestamp);
    const rawSender = String(m.sender || 'Operatore');
    const parts = rawSender.split('·').map(s => s.trim());
    const nome = parts[0] || 'Operatore';
    const ruoloTxt = parts[1] || rawSender;
    const isRequest = m.intent === 'nuovo_ordine';
    const rb = _roleBadge(isRequest ? ruoloTxt : (parts[1] || 'Linea Produttiva'));
    const isVoice = m.type === 'voice';
    const msgText = _escapeMagHtml(_stripTags(m.text || m.aiSummary || 'Messaggio'));
    const reply = _escapeMagHtml(_stripTags(m.reply || '')).replace(/\n+/g, '<br>');
    const bubbleBg = isRequest ? '#2B5278' : '#1F3B2D';
    const bubbleBorder = isRequest ? 'rgba(147,197,253,0.25)' : 'rgba(52,211,153,0.35)';
    return `
      <div style="display:flex; flex-direction:column; gap:6px;">
        <div style="align-self:${isRequest ? 'flex-end' : 'flex-start'}; max-width:92%; background:${bubbleBg}; border:1px solid ${bubbleBorder}; color:white; border-radius:${isRequest ? '12px 12px 2px 12px' : '12px 12px 12px 2px'}; padding:10px 13px; box-shadow:0 2px 6px rgba(0,0,0,0.25);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px; font-size:10.5px; font-weight:800;">
            <span style="color:${rb.color};">${rb.icon} ${_escapeMagHtml(nome)} <span style="opacity:0.8; font-weight:700;">• ${_escapeMagHtml(rb.label)}</span></span>
            <span style="color:#93C5FD; font-weight:700;">${isVoice ? '🎙️' : (isRequest ? '📤 Richiesta' : '🔄 Aggiornamento')}</span>
          </div>
          <div style="font-size:12.5px; line-height:1.45; word-break:break-word;">${msgText}</div>
          <div style="font-size:10px; text-align:right; color:#93C5FD; margin-top:4px; font-weight:700;">${data} ${ora} • ✓✓</div>
        </div>
        ${reply ? `
          <div style="align-self:${isRequest ? 'flex-start' : 'flex-end'}; max-width:88%; background:#182533; border:1px solid rgba(56,189,248,0.3); color:#E2E8F0; border-radius:12px; padding:8px 12px;">
            <div style="font-size:10.5px; font-weight:800; color:#38BDF8; margin-bottom:3px;">🤖 AiGrario Bot</div>
            <div style="font-size:11.5px; line-height:1.4; word-break:break-word;">${reply}</div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  // --- COLONNA DESTRA: tabella ordini da preparare ---
  const thS = 'padding:10px 10px; white-space:nowrap;';
  const tdS = 'padding:10px 10px; vertical-align:top;';
  const inS = 'width:72px; background:#06140D; border:1px solid rgba(255,255,255,0.16); color:white; padding:5px 7px; border-radius:7px; font-size:12px; font-weight:700;';
  const draft = window._magNewLavDraft || {};
  const fIn = 'width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.35); color:white; padding:8px 10px; border-radius:8px; font-size:12.5px;';
  const fLbl = 'display:block; font-size:10.5px; font-weight:800; color:#94A3B8; margin-bottom:4px; text-transform:uppercase; letter-spacing:0.4px;';
  const sortedCrops = [...cropList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));

  const tableRows = filteredPrep.length === 0 ? `
    <tr>
      <td colspan="5" style="padding:34px 16px; text-align:center; color:#94A3B8; font-size:13px;">
        <div style="font-size:26px; margin-bottom:6px;">⚙️</div>
        <div style="font-weight:800; color:white;">Nessun ordine da preparare</div>
        <div style="font-size:11.5px; margin-top:4px;">Le richieste del Titolare o del Ragioniere via Telegram appariranno qui in tempo reale.</div>
      </td>
    </tr>
  ` : filteredPrep.map(ord => {
    const oid = _escapeMagHtml(ord.id);
    const st = ord.stato || 'da_lavorare';
    const avail = _evalOrderCellaAvailability(ord, stockMap);
    const { ora, data } = _fmtTime(ord.timestamp);
    const richiedente = String(ord.richiedente || ord.operatore || ord.canale || 'Direzione');
    const rb = _roleBadge(`${ord.ruoloRichiedente || ''} ${richiedente} ${ord.canale || ''}`);
    const nomeRich = richiedente.replace(/\s*\(.*?\)\s*/g, ' ').trim() || richiedente;
    const righe = Array.isArray(ord.righe) ? ord.righe : [];
    const righeHtml = righe.map(r => {
      const crop = cropList.find(c => _matchesMagCrop && _matchesMagCrop(r.prodotto, c));
      return `
        <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
          <span style="font-size:17px;">${_escapeMagHtml((crop && crop.icon) || '🌱')}</span>
          <div>
            <div style="font-size:13.5px; font-weight:850; color:#F8FAFC;">${_escapeMagHtml(r.prodotto || 'Prodotto')}</div>
            <div style="font-size:11.5px; color:#94A3B8;">${r.colli ? `${r.colli} ${_escapeMagHtml(r.imballo || 'colli')} • ` : ''}<strong style="color:#6EE7B7;">${_formatMagQli(r.pesoRichiestoKg || 0)}</strong></div>
          </div>
        </div>
      `;
    }).join('') || `<span style="color:#94A3B8; font-size:12px;">—</span>`;
    const notif = ord.notificaLinea || null;
    const notifHtml = notif
      ? (notif.sent
        ? `<div style="font-size:11px; color:#34D399; font-weight:750; margin-top:5px;">📲 Inviato a ${_escapeMagHtml((notif.names || []).join(', ') || (notif.recipients + ' destinatari'))}</div>`
        : `<div style="font-size:11px; color:#FCA5A5; font-weight:750; margin-top:5px;">⚠️ Linea Produttiva non collegata</div>`)
      : (ord.inviatoTelegram ? `<div style="font-size:11px; color:#34D399; font-weight:750; margin-top:5px;">📲 Inviato su Telegram</div>` : '');
    const stBadge = st === 'in_lavorazione'
      ? '<span class="badge b-blue">⚙️ In Lavorazione</span>'
      : '<span class="badge b-amber">⏳ Da Preparare</span>';
    const grezzoVal = Number(ord.pesoGrezzoPrelevatoKg) || 0;
    const nettoVal = Number(ord.pesoNettoLavoratoKg) || 0;
    const scartoVal = Number(ord.pesoScartoKg) || 0;
    const scartoPct = grezzoVal > 0 ? ` (${((scartoVal / grezzoVal) * 100).toFixed(1)}%)` : '';
    return `
      <tr style="border-bottom:1px solid rgba(255,255,255,0.06); transition:background 0.18s ease;" onmouseenter="this.style.background='rgba(52,211,153,0.05)';" onmouseleave="this.style.background='transparent';">
        <td style="${tdS} min-width:170px;">
          <div style="font-size:12px; font-weight:850; color:${rb.color};">${rb.icon} ${_escapeMagHtml(rb.label)}</div>
          <div style="font-size:13px; font-weight:800; color:#F8FAFC; margin-top:2px;">${_escapeMagHtml(nomeRich)}</div>
          <div style="font-size:11px; color:#94A3B8; margin-top:2px;">${data} ${ora}</div>
          <div style="font-size:11.5px; color:#CBD5E1; margin-top:5px;">👤 <strong>${_escapeMagHtml(ord.cliente || 'Richiesta Produzione')}</strong></div>
          <div style="font-size:11px; color:#94A3B8;">Consegna: ${_escapeMagHtml(ord.dataConsegna || 'Oggi')}</div>
        </td>
        <td style="${tdS} min-width:190px;">
          ${righeHtml}
          <span class="badge ${avail.badgeClass}" style="font-size:10.5px; margin-top:4px; display:inline-block;">${avail.label}</span>
          ${ord.note ? `<div style="font-size:11px; color:#94A3B8; margin-top:5px; max-width:260px; line-height:1.4;">📝 ${_escapeMagHtml(String(ord.note).slice(0, 140))}</div>` : ''}
        </td>
        <td style="${tdS} min-width:150px;">
          ${stBadge}
          ${notifHtml}
        </td>
        <td style="${tdS} white-space:nowrap;">
          <div style="display:grid; grid-template-columns:auto auto; gap:5px 8px; align-items:center;">
            <label style="font-size:10.5px; color:#94A3B8; font-weight:700;">Grezzo</label>
            <input id="lavGrezzo_${oid}" type="number" step="0.5" min="0" value="${grezzoVal || ''}" placeholder="kg" oninput="updateMagLavWastePreview('${oid}')" style="${inS}" />
            <label style="font-size:10.5px; color:#6EE7B7; font-weight:700;">Netto</label>
            <input id="lavNetto_${oid}" type="number" step="0.5" min="0" value="${nettoVal || ''}" placeholder="kg" oninput="updateMagLavWastePreview('${oid}')" style="${inS} border-color:rgba(52,211,153,0.4); color:#34D399;" />
            <label style="font-size:10.5px; color:#FCA5A5; font-weight:700;">Scarto</label>
            <input id="lavScarto_${oid}" type="number" step="0.5" min="0" value="${scartoVal || ''}" placeholder="kg" oninput="updateMagLavWastePreview('${oid}')" style="${inS} border-color:rgba(248,113,113,0.4); color:#FCA5A5;" />
            <label style="font-size:10.5px; color:#94A3B8; font-weight:700;">Colli</label>
            <input id="lavColli_${oid}" type="number" min="0" value="${ord.colli || 0}" style="${inS}" />
          </div>
          <div style="font-size:10.5px; color:#94A3B8; margin-top:5px;">Scarto: <strong id="lavScartoLive_${oid}" style="color:#FCA5A5;">${_formatMagQli(scartoVal)}${scartoPct}</strong></div>
        </td>
        <td style="${tdS} text-align:right; white-space:nowrap;">
          <div style="display:flex; flex-direction:column; gap:6px; align-items:flex-end;">
            ${st === 'da_lavorare' ? `
              <button type="button" onclick="updateMagLavOrder('${oid}', 'in_lavorazione')" style="background:rgba(16,185,129,0.2); border:1px solid rgba(52,211,153,0.5); color:#34D399; padding:6px 11px; border-radius:8px; font-size:11.5px; font-weight:850; cursor:pointer;">▶ Avvia</button>
            ` : ''}
            <button type="button" onclick="updateMagLavOrder('${oid}', 'pronto_spedizione')" style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:6px 11px; border-radius:8px; font-size:11.5px; font-weight:900; cursor:pointer;">✅ Pronto</button>
            <div style="display:flex; gap:5px;">
              <button type="button" onclick="updateMagLavOrder('${oid}', null)" title="Salva dati lavorazione" style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#E2E8F0; padding:5px 8px; border-radius:7px; font-size:11.5px; cursor:pointer;">💾</button>
              <button type="button" onclick="resendMagLavToTelegram('${oid}')" title="Reinvia su Telegram alla Linea Produttiva" style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.4); color:#7DD3FC; padding:5px 8px; border-radius:7px; font-size:11.5px; cursor:pointer;">📲</button>
              <button type="button" onclick="deleteMagLavOrder('${oid}')" title="Elimina ordine" style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.35); color:#FCA5A5; padding:5px 8px; border-radius:7px; font-size:11.5px; cursor:pointer;">🗑️</button>
            </div>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  cont.innerHTML = `
    <div style="display:grid; grid-template-columns: 420px minmax(0, 1fr); gap:20px; align-items:stretch; height:540px; min-height:420px;">
      <!-- COLONNA SINISTRA: CHAT RICHIESTE INVIATE -->
      <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; overflow:hidden; box-shadow:0 4px 18px rgba(0,0,0,0.3); display:flex; flex-direction:column; height:100%; min-height:0;">
        <div style="background:#17212B; padding:12px 16px; border-bottom:1px solid rgba(255,255,255,0.08); display:flex; align-items:center; gap:10px; flex-shrink:0;">
          <div style="width:36px; height:36px; border-radius:50%; background:linear-gradient(135deg,#0EA5E9,#2563EB); display:flex; align-items:center; justify-content:center; font-size:18px; flex-shrink:0;">💬</div>
          <div style="min-width:0;">
            <div style="font-size:14px; font-weight:800; color:white;">Chat Lavorazioni${cropLabel ? ` • ${_escapeMagHtml(cropLabel)}` : ''}</div>
            <div style="font-size:12px; color:#34D399; font-weight:600; margin-top:2px;">Titolare • Ragioniere ➔ Linea Produttiva</div>
          </div>
          <span style="margin-left:auto; font-size:11px; font-weight:800; color:#38BDF8; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.3); padding:3px 9px; border-radius:999px;">${lavMsgs.length}</span>
        </div>
        <div id="magLavChatBody" style="padding:14px 16px; overflow-y:auto; flex:1; min-height:0; display:flex; flex-direction:column; gap:12px; background:#0E1621;">
          ${chatHtml}
        </div>
        <div style="background:#17212B; padding:10px 16px; border-top:1px solid rgba(255,255,255,0.08); font-size:11px; color:#94A3B8; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; flex-shrink:0;">
          <span>Richieste ed ordini in tempo reale</span>
          <span style="font-size:10px; background:rgba(52,211,153,0.15); color:#34D399; padding:2px 7px; border-radius:6px; font-weight:700;">Canale Attivo</span>
        </div>
      </div>

      <!-- COLONNA DESTRA: REGISTRO ORDINI DA PREPARARE -->
      <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; padding:16px 18px; box-shadow:0 4px 18px rgba(0,0,0,0.3); min-width:0; display:flex; flex-direction:column; height:100%; min-height:0; overflow:hidden;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px; flex-shrink:0;">
          <h3 style="font-size:16px; font-weight:800; color:white; margin:0; display:flex; align-items:center; gap:8px;">
            <span>📋</span>
            <span>Registro Ordini da Preparare${cropLabel ? ` • ${_escapeMagHtml(cropLabel)}` : ''}</span>
            <span style="font-size:11px; background:rgba(16,185,129,0.18); color:#34D399; padding:2px 8px; border-radius:10px; font-weight:700;">${cropPrepList.length} ${cropPrepList.length === 1 ? 'ordine' : 'ordini'}</span>
          </h3>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            ${pillBtn('all', 'Tutti', cropPrepList.length)}
            ${pillBtn('da_lavorare', 'Da Preparare', nCropTodo)}
            ${pillBtn('in_lavorazione', 'In Lavorazione', nCropProg)}
            <button type="button" onclick="toggleMagNewOrdineForm()"
              style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:7px 13px; border-radius:9px; font-size:12px; font-weight:900; cursor:pointer;">
              ${window._magShowNewOrdineForm ? '✕ Chiudi' : '➕ Nuova Richiesta'}
            </button>
          </div>
        </div>

        ${window._magShowNewOrdineForm ? `
          <div style="background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.45); border-radius:12px; padding:14px 16px; margin-bottom:12px; flex-shrink:0;">
            <div style="font-size:13.5px; font-weight:850; color:#F8FAFC; margin-bottom:10px;">📤 Nuova richiesta di preparazione ➔ Telegram Linea Produttiva</div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:8px;">
              <div>
                <label style="${fLbl}">Prodotto *</label>
                <select id="magNewLavProdotto" onchange="_saveMagNewLavDraft()" style="${fIn}">
                  ${sortedCrops.map(c => `<option value="${_escapeMagHtml(c.name || c.id)}" ${(draft.prodotto || cropLabel) === (c.name || c.id) ? 'selected' : ''}>${_escapeMagHtml((c.icon || '') + ' ' + (c.name || c.id))}</option>`).join('')}
                </select>
              </div>
              <div>
                <label style="${fLbl}">Colli *</label>
                <input id="magNewLavColli" type="number" min="0" value="${_escapeMagHtml(draft.colli != null ? draft.colli : 60)}" oninput="_saveMagNewLavDraft()" style="${fIn}" />
              </div>
              <div>
                <label style="${fLbl}">Peso (kg, opz.)</label>
                <input id="magNewLavKg" type="number" min="0" step="0.5" value="${_escapeMagHtml(draft.kg || '')}" placeholder="auto da contenitore" oninput="_saveMagNewLavDraft()" style="${fIn}" />
              </div>
              <div>
                <label style="${fLbl}">Cliente (opz.)</label>
                <input id="magNewLavCliente" type="text" value="${_escapeMagHtml(draft.cliente || '')}" placeholder="Es. Ortofrutta Centrale" oninput="_saveMagNewLavDraft()" style="${fIn}" />
              </div>
              <div>
                <label style="${fLbl}">Consegna</label>
                <input id="magNewLavData" type="date" value="${_escapeMagHtml(draft.data || _getTodayIsoLocalMag())}" onchange="_saveMagNewLavDraft()" style="${fIn}" />
              </div>
            </div>
            <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <input id="magNewLavNote" type="text" value="${_escapeMagHtml(draft.note || '')}" placeholder="Note (calibro, etichetta cliente...)" oninput="_saveMagNewLavDraft()" style="${fIn} flex:1; min-width:200px; width:auto;" />
              <button type="button" onclick="submitMagNewOrdineTelegram()" style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:8px 14px; border-radius:8px; font-size:12px; font-weight:900; cursor:pointer;">📲 Invia alla Linea Produttiva</button>
            </div>
          </div>
        ` : ''}

        <div style="flex:1; min-height:0; overflow:auto; border-radius:8px; border:1px solid rgba(255,255,255,0.08);">
          <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
            <thead style="position:sticky; top:0; z-index:2;">
              <tr style="background:#0F172A; color:#94A3B8; font-weight:700; border-bottom:1px solid rgba(255,255,255,0.1); font-size:11px; text-transform:uppercase; letter-spacing:0.4px;">
                <th style="${thS}">Richiesto da</th>
                <th style="${thS}">Prodotto &amp; Quantità</th>
                <th style="${thS}">Stato &amp; Linea</th>
                <th style="${thS}">Lavorazione (kg)</th>
                <th style="${thS} text-align:right;">Azioni</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const newChatBody = document.getElementById('magLavChatBody');
  if (newChatBody) {
    const sig = lavMsgs.map(m => m.id || m.timestamp).join('|');
    if (window._magLavChatSig !== sig) {
      newChatBody.scrollTop = newChatBody.scrollHeight;
      window._magLavChatSig = sig;
    } else {
      newChatBody.scrollTop = prevChatScroll;
    }
  }
}
window.renderMagLavorazioniPanel = renderMagLavorazioniPanel;

function _saveMagNewLavDraft() {
  const g = (id) => { const el = document.getElementById(id); return el ? el.value : undefined; };
  window._magNewLavDraft = {
    prodotto: g('magNewLavProdotto'),
    colli: g('magNewLavColli'),
    kg: g('magNewLavKg'),
    cliente: g('magNewLavCliente'),
    data: g('magNewLavData'),
    note: g('magNewLavNote')
  };
}
window._saveMagNewLavDraft = _saveMagNewLavDraft;


function openMagLavorazioniHub() {
  window._selectedMagLavSub = null;
  window._selectedMagLavCropId = null;
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');
  if (backBtn) {
    backBtn.style.display = window._magEntryDirect ? 'none' : 'inline-flex';
    backBtn.title = 'Torna al Magazzino';
  }
  if (title) title.textContent = '⚙️ Linea di Lavorazione';
  if (sub) sub.textContent = 'Seleziona un prodotto per aprire la chat e il registro delle lavorazioni.';
  renderMagLavorazioniPanel();
}
window.openMagLavorazioniHub = openMagLavorazioniHub;

function openMagLavorazioniProductDetail(cropId) {
  window._selectedMagLavCropId = cropId || 'ALL';
  window._magShowNewOrdineForm = false;
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');
  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const crop = cropList.find(c => c.id === window._selectedMagLavCropId) || null;
  if (backBtn) {
    backBtn.style.display = 'inline-flex';
    backBtn.title = 'Torna a Linea di Lavorazione';
  }
  if (crop) {
    if (title) title.textContent = `⚙️ Linea di Lavorazione — ${crop.icon || '🌱'} ${crop.name}`;
    if (sub) sub.textContent = `Richieste inviate e registro ordini da preparare per ${crop.name}.`;
  } else {
    if (title) title.textContent = '⚙️ Linea di Lavorazione — Tutti i Prodotti';
    if (sub) sub.textContent = 'Richieste inviate e registro ordini da preparare.';
  }
  renderMagLavorazioniPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openMagLavorazioniProductDetail = openMagLavorazioniProductDetail;

function openMagLavorazioniSub(subKey) {
  window._selectedMagLavSub = (subKey === 'pronte') ? 'pronte' : 'preparazione';
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');
  if (backBtn) {
    backBtn.style.display = 'inline-flex';
    backBtn.title = 'Torna a Lavorazioni';
  }
  if (window._selectedMagLavSub === 'pronte') {
    if (title) title.textContent = '✅ Lavorazioni — Pronte per la Spedizione';
    if (sub) sub.textContent = 'Ordini completati in banchina, pronti per il carico mezzi e collegati al Settore Spedizioni.';
  } else {
    if (title) title.textContent = '⚙️ Lavorazioni — In Preparazione';
    if (sub) sub.textContent = 'Richieste dal Ragioniere o Titolare, tabella ordini da preparare e notifica Telegram alla Linea Produttiva.';
  }
  renderMagLavorazioniPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openMagLavorazioniSub = openMagLavorazioniSub;

