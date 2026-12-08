/**
 * AiGrario — Dashboard Titolare
 * Modulo: 05_ordini_di_lavorazioni.js
 * Settore: 🧾 Ordini di Lavorazioni (sector-spedizioni)
 * Descrizione: Tabella riepilogativa ordini di lavorazione e registro preparazione.
 */

window._spedizioniViewMode = window._spedizioniViewMode || 'table'; // 'table' | 'register'
window._selectedSpedProductFilter = window._selectedSpedProductFilter || null;
window._spedRegisterStatusFilter = window._spedRegisterStatusFilter || 'all';
window._spedShowNewForm = window._spedShowNewForm || false;

function _escSped(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _fmtSpedQli(kg) {
  const num = Number(kg) || 0;
  return `${(num / 100).toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} Q.li`;
}

function _getSpedCropIcon(prodName) {
  const p = String(prodName || '').toLowerCase().trim();
  if (!p || p === 'tutti i prodotti') return '🌱';
  if (typeof PRODOTTI_RACCOLTO_CATALOG === 'object' && PRODOTTI_RACCOLTO_CATALOG) {
    const allCat = [...(PRODOTTI_RACCOLTO_CATALOG.ortaggi || []), ...(PRODOTTI_RACCOLTO_CATALOG.frutta || [])];
    const catFound = allCat.find(c => {
      const n = String(c.name || '').toLowerCase().trim();
      return n && (n === p || p.includes(n) || n.includes(p));
    });
    if (catFound && catFound.icon) return catFound.icon;
  }
  const crops = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const found = crops.find(c => {
    const n = String(c.name || c.id || '').toLowerCase().trim();
    return n && (n === p || p.includes(n) || n.includes(p));
  });
  return (found && found.icon) ? found.icon : '🌱';
}

function _normalizeSpedStatus(st) {
  const s = String(st || '').toLowerCase().trim();
  if (s === 'evaso' || s === 'done' || s === 'consegnato') return 'evaso';
  if (s === 'pronto' || s === 'ready' || s === 'pronto_spedizione' || s === 'transit' || s === 'in_consegna') return 'pronto';
  if (s === 'in_lavorazione' || s === 'in lavorazione' || s === 'in_preparazione' || s === 'prep') return 'in_lavorazione';
  if (s === 'ricevuto') return 'ricevuto';
  return 'inviato';
}

function _getSpedStatusMeta(st) {
  const norm = _normalizeSpedStatus(st);
  switch (norm) {
    case 'inviato':
      return { key: 'inviato', label: 'Inviato', icon: '📤', pct: 20, color: '#94A3B8', bg: 'rgba(148,163,184,0.14)', border: 'rgba(148,163,184,0.35)' };
    case 'ricevuto':
      return { key: 'ricevuto', label: 'Ricevuto', icon: '📥', pct: 40, color: '#60A5FA', bg: 'rgba(59,130,246,0.15)', border: 'rgba(59,130,246,0.40)' };
    case 'in_lavorazione':
      return { key: 'in_lavorazione', label: 'In lavorazione', icon: '⚙️', pct: 65, color: '#FBBF24', bg: 'rgba(251,191,36,0.14)', border: 'rgba(251,191,36,0.35)' };
    case 'pronto':
      return { key: 'pronto', label: 'Pronto', icon: '📦', pct: 85, color: '#34D399', bg: 'rgba(52,211,153,0.14)', border: 'rgba(52,211,153,0.35)' };
    case 'evaso':
      return { key: 'evaso', label: 'Evaso', icon: '✅', pct: 100, color: '#10B981', bg: 'rgba(16,185,129,0.20)', border: 'rgba(52,211,153,0.50)' };
    default:
      return { key: 'inviato', label: 'Inviato', icon: '📤', pct: 20, color: '#94A3B8', bg: 'rgba(148,163,184,0.14)', border: 'rgba(148,163,184,0.35)' };
  }
}

function _extractShipmentFields(sp) {
  const righe = Array.isArray(sp.righe) ? sp.righe : [];
  const prodotti = [];
  const confezioni = new Set();
  const dettagli = [];

  if (righe.length > 0) {
    righe.forEach(r => {
      if (r.prodotto) prodotti.push(String(r.prodotto).trim());
      if (r.imballo) confezioni.add(String(r.imballo).trim());
      const piece = `${r.colli ? `${r.colli} ` : ''}${r.imballo ? `${r.imballo} ` : ''}${r.prodotto || ''}`.trim();
      if (piece) dettagli.push(piece);
    });
  }

  const prodotto = sp.prodotto || (prodotti.length > 0 ? Array.from(new Set(prodotti)).join(' + ') : 'Prodotto Misto');
  const cliente = sp.cliente || 'Cliente';
  const provenienza = sp.provenienza || sp.richiestoDa || 'Titolare';
  const dettaglioParts = [];
  if (sp.dettaglioOrdine) {
    dettaglioParts.push(sp.dettaglioOrdine);
  } else if (dettagli.length > 0) {
    dettaglioParts.push(dettagli.join(' + '));
  }
  if (sp.dataConsegna) dettaglioParts.push(`Consegna: ${sp.dataConsegna}`);
  if (sp.note) dettaglioParts.push(sp.note);
  const dettaglioOrdine = dettaglioParts.filter(Boolean).join(' • ') || '—';

  const pesoKg = Number(sp.pesoNettoKg != null ? sp.pesoNettoKg : (sp.pesoNettoLavoratoKg != null ? sp.pesoNettoLavoratoKg : sp.pesoRichiestoTotKg)) || 0;
  const tipoConfezione = sp.tipoConfezione || (confezioni.size > 0 ? Array.from(confezioni).join(', ') : 'Confezione Standard');
  const pedanePrefix = sp.pedane ? `${sp.pedane}× ` : '';
  const tipoTrasporto = sp.tipoTrasporto || (sp.mezzoTrasporto ? `${pedanePrefix}${sp.mezzoTrasporto}` : 'Pedana in EPAL');
  const stato = _normalizeSpedStatus(sp.stato);
  const raccoltoNecessarioKg = sp.raccoltoNecessarioKg != null
    ? Number(sp.raccoltoNecessarioKg) || 0
    : _calcRaccoltoNecessarioKg(prodotto, tipoConfezione, pesoKg);

  return {
    id: sp.id,
    prodotto,
    icon: _getSpedCropIcon(prodotto),
    cliente,
    provenienza,
    dettaglioOrdine,
    pesoKg,
    raccoltoNecessarioKg,
    tipoConfezione,
    tipoTrasporto,
    stato,
    dataConsegna: sp.dataConsegna || '',
    note: sp.note || '',
    updatedAt: sp.updatedAt || sp.createdAt || ''
  };
}

function _getAllShipmentsList() {
  if (!Array.isArray(window.spedizioniLive)) {
    window.spedizioniLive = [];
  }
  return window.spedizioniLive;
}

function openSpedizioniOverview() {
  window._spedizioniViewMode = 'table';
  window._selectedSpedProductFilter = null;
  window._spedShowNewForm = false;
  renderSpedizioniPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openSpedizioniOverview = openSpedizioniOverview;

function openSpedizioniRegister(productFilter) {
  window._spedizioniViewMode = 'register';
  window._selectedSpedProductFilter = productFilter || null;
  window._spedRegisterStatusFilter = 'all';
  renderSpedizioniPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openSpedizioniRegister = openSpedizioniRegister;

function setSpedRegisterStatusFilter(statusKey) {
  window._spedRegisterStatusFilter = statusKey || 'all';
  renderSpedizioniPanel();
}
window.setSpedRegisterStatusFilter = setSpedRegisterStatusFilter;

function toggleSpedNewForm() {
  window._spedShowNewForm = !window._spedShowNewForm;
  renderSpedizioniPanel();
}
window.toggleSpedNewForm = toggleSpedNewForm;

function addNewSpedizionePreparation() {
  const g = (id) => {
    const el = document.getElementById(id);
    return el ? String(el.value || '').trim() : '';
  };
  const prodotto = g('spedNewProdotto');
  const tipoConfezione = g('spedNewConfezione') || 'Cassette';
  const pesoConfezioneKg = parseFloat(g('spedNewPesoConf').replace(',', '.')) || 0;
  const numConfezioni = parseFloat(g('spedNewNumConf').replace(',', '.')) || 0;
  const tipoTrasporto = g('spedNewTrasporto') || 'Pedana in EPAL';
  const dataConsegna = g('spedNewData') || new Date().toISOString().slice(0, 10);

  if (!prodotto) {
    if (typeof showToast === 'function') showToast('Seleziona almeno il Prodotto.');
    return;
  }

  const pesoNettoKg = Number((pesoConfezioneKg * numConfezioni).toFixed(2));
  const raccoltoNecessarioKg = _calcRaccoltoNecessarioKg(prodotto, tipoConfezione, pesoNettoKg);
  const dettaglioAuto = numConfezioni > 0
    ? `${numConfezioni} ${tipoConfezione}${pesoConfezioneKg > 0 ? ` da ${pesoConfezioneKg} kg` : ''}`
    : `${prodotto} — ${tipoConfezione}`;

  const list = _getAllShipmentsList();
  list.unshift({
    id: 'ord_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    prodotto,
    cliente: '',
    provenienza: 'Titolare',
    dettaglioOrdine: dettaglioAuto,
    pesoConfezioneKg,
    numConfezioni: numConfezioni || 0,
    pesoNettoKg,
    raccoltoNecessarioKg,
    tipoConfezione,
    tipoTrasporto,
    dataConsegna,
    stato: 'inviato',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  window._spedShowNewForm = false;
  renderSpedizioniPanel();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast('Ordine aggiunto al registro!');
}
window.addNewSpedizionePreparation = addNewSpedizionePreparation;

function updateSpedizioneStatus(spId, newStatus) {
  const list = _getAllShipmentsList();
  const item = list.find(s => s && s.id === spId);
  if (!item) return;
  item.stato = _normalizeSpedStatus(newStatus);
  item.updatedAt = new Date().toISOString();
  renderSpedizioniPanel();
  if (typeof saveHarvests === 'function') saveHarvests();
  const meta = _getSpedStatusMeta(item.stato);
  if (typeof showToast === 'function') showToast(`Stato ordine aggiornato: ${meta.label}`);
}
window.updateSpedizioneStatus = updateSpedizioneStatus;

function deleteSpedizioneItem(spId) {
  if (!Array.isArray(window.spedizioniLive)) return;
  window.spedizioniLive = window.spedizioniLive.filter(s => s && s.id !== spId);
  renderSpedizioniPanel();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast('Ordine rimosso dal registro.');
}
window.deleteSpedizioneItem = deleteSpedizioneItem;

// Retrocompatibilità con chiamate esistenti
function startLiveShipment(spId) {
  updateSpedizioneStatus(spId, 'pronto');
}
window.startLiveShipment = startLiveShipment;

function completeLiveShipment(spId) {
  updateSpedizioneStatus(spId, 'evaso');
}
window.completeLiveShipment = completeLiveShipment;

function _renderOrdiniLavStatoBadge(stato) {
  const s = String(stato || 'DA_LAVORARE').toUpperCase();
  if (s === 'PRONTO_PER_SPEDIZIONE') {
    return '<span style="background:rgba(16,185,129,0.18); border:1px solid rgba(52,211,153,0.45); color:#34D399; padding:3px 9px; border-radius:999px; font-size:11px; font-weight:800; white-space:nowrap;">🟢 Pronto per spedizione</span>';
  }
  if (s === 'IN_LAVORAZIONE') {
    return '<span style="background:rgba(245,158,11,0.18); border:1px solid rgba(251,191,36,0.45); color:#FBBF24; padding:3px 9px; border-radius:999px; font-size:11px; font-weight:800; white-space:nowrap;">🟡 In lavorazione</span>';
  }
  if (s === 'BLOCCATO') {
    return '<span style="background:rgba(239,68,68,0.18); border:1px solid rgba(248,113,113,0.45); color:#F87171; padding:3px 9px; border-radius:999px; font-size:11px; font-weight:800; white-space:nowrap;">🔴 Bloccato</span>';
  }
  return '<span style="background:rgba(249,115,22,0.18); border:1px solid rgba(251,146,60,0.45); color:#FB923C; padding:3px 9px; border-radius:999px; font-size:11px; font-weight:800; white-space:nowrap;">🟠 Da lavorare</span>';
}
window._renderOrdiniLavStatoBadge = _renderOrdiniLavStatoBadge;

async function fetchOrdiniLavorazioneDB(forceRender) {
  try {
    const resp = await fetch('/api/ordini-lavorazione');
    const data = await resp.json();
    if (data && data.ok && Array.isArray(data.ordini)) {
      window._ordiniLavorazioneDB = data.ordini;
      window._ordiniLavorazioneLoaded = true;
      if (forceRender) {
        if (typeof renderSpedizioniPanel === 'function') renderSpedizioniPanel();
        if (typeof renderMagLavorazioniPanel === 'function') renderMagLavorazioniPanel();
      }
    }
  } catch (e) {
    console.warn('Errore caricamento /api/ordini-lavorazione:', e);
  }
}
window.fetchOrdiniLavorazioneDB = fetchOrdiniLavorazioneDB;

if (!window._ordiniLavLivePollStarted) {
  window._ordiniLavLivePollStarted = true;
  setInterval(async () => {
    try {
      if (document.hidden) return;
      const modal = document.getElementById('nuovoOrdineLavModal');
      if (modal && modal.style.display === 'flex') return;
      const resp = await fetch('/api/ordini-lavorazione?t=' + Date.now(), { cache: 'no-store' });
      const data = await resp.json();
      if (data && data.ok && Array.isArray(data.ordini)) {
        const prevSig = JSON.stringify(window._ordiniLavorazioneDB || []);
        const nextSig = JSON.stringify(data.ordini);
        if (prevSig !== nextSig) {
          window._ordiniLavorazioneDB = data.ordini;
          window._ordiniLavorazioneLoaded = true;
          if (typeof renderSpedizioniPanel === 'function') renderSpedizioniPanel();
          if (typeof renderMagLavorazioniPanel === 'function') renderMagLavorazioniPanel();
          if (typeof renderMagFrigoPanel === 'function') renderMagFrigoPanel();
          if (typeof renderSpedizioniProntePanel === 'function') renderSpedizioniProntePanel();
        }
      }
    } catch (e) {}
  }, 3000);
}

function _getOrdLavPackagingForProduct(prodName) {
  const target = String(prodName || '').trim().toLowerCase();
  const list = (typeof _getPackagingTypesList === 'function')
    ? _getPackagingTypesList()
    : (Array.isArray(window.packagingTypesConfig) ? window.packagingTypesConfig : []);
  return list.filter(p => {
    if (!p || !p.nome) return false;
    const pp = String(p.prodotto || '').trim().toLowerCase();
    return !pp || pp === 'tutti i prodotti' || (target && pp === target);
  });
}

function onOrdLavProdottoChange() {
  const prodEl = document.getElementById('ordLavProdotto');
  const fmtEl = document.getElementById('ordLavFormato');
  const pesoEl = document.getElementById('ordLavPesoConf');
  if (!prodEl || !fmtEl) return;
  const pkgs = _getOrdLavPackagingForProduct(prodEl.value);
  if (pkgs.length === 0) {
    fmtEl.innerHTML = `<option value="">— Configura in Tipologie di Confezionamento —</option>`;
    fmtEl.disabled = true;
    if (pesoEl) pesoEl.value = '';
    updateOrdLavFrigoPreview();
    return;
  }
  fmtEl.disabled = false;
  fmtEl.innerHTML = pkgs.map((p, i) => {
    const w = Number(p.pesoNettoKg) || 0;
    const cpp = Number(p.confezioniPerPedana) || 0;
    const wFmt = w.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
    return `<option value="${_escapeMagHtml(p.id || String(i))}" data-nome="${_escapeMagHtml(p.nome)}" data-peso="${w}" data-cpp="${cpp}">${_escapeMagHtml(p.nome)} (${wFmt} kg)</option>`;
  }).join('');
  onOrdLavFormatoChange();
}
window.onOrdLavProdottoChange = onOrdLavProdottoChange;

function _getOrdLavAvailableFrigoKg(prodName) {
  const pKey = String(prodName || '').trim().toLowerCase();
  if (!pKey) return 0;
  let frigoKg = 0;
  if (typeof _computeMagFrigoInventory === 'function') {
    const inv = _computeMagFrigoInventory();
    const match = (inv && Array.isArray(inv.items) ? inv.items : []).find(
      it => String((it.crop && it.crop.name) || it.name || '').trim().toLowerCase() === pKey
    );
    if (match) frigoKg = Number(match.campoKg) || 0;
  }
  const dbOrdini = Array.isArray(window._ordiniLavorazioneDB) ? window._ordiniLavorazioneDB : [];
  dbOrdini.forEach(o => {
    if (!o || String(o.prodotto || '').trim().toLowerCase() !== pKey) return;
    if (String(o.stato || '').toUpperCase() === 'COMPLETATO') return;
    const mP = String(o.quantita || '').trim().match(/^(\d+)\s*conf\.?\s*[×x]\s*([\d.,]+)\s*kg/i);
    if (mP) frigoKg -= Number(mP[1]) * (parseFloat(mP[2].replace(',', '.')) || 0);
  });
  return Number(frigoKg.toFixed(2));
}

function updateOrdLavFrigoPreview() {
  const box = document.getElementById('ordLavFrigoPreviewBox');
  const prodEl = document.getElementById('ordLavProdotto');
  const fmtEl = document.getElementById('ordLavFormato');
  const numEl = document.getElementById('ordLavNumConf');
  if (!box || !prodEl) return;

  const prodName = String(prodEl.value || '').trim();
  const availKg = _getOrdLavAvailableFrigoKg(prodName);
  const availQliTxt = typeof _formatMagQli === 'function'
    ? _formatMagQli(availKg)
    : `${(availKg / 100).toFixed(3).replace('.', ',')} Q.li`;

  const fmtOpt = fmtEl && !fmtEl.disabled ? fmtEl.options[fmtEl.selectedIndex] : null;
  const pesoConf = fmtOpt ? (parseFloat(fmtOpt.getAttribute('data-peso') || '') || 0) : 0;
  const cpp = fmtOpt ? (parseInt(fmtOpt.getAttribute('data-cpp') || '', 10) || 0) : 0;
  const maxConf = pesoConf > 0 ? Math.floor(Math.max(0, availKg) / pesoConf) : null;

  const numConf = parseInt(String(numEl?.value || ''), 10) || 0;
  const reqKg = pesoConf > 0 && numConf > 0 ? Number((numConf * pesoConf).toFixed(2)) : 0;
  const pedaneNec = cpp > 0 && numConf > 0 ? Math.ceil(numConf / cpp) : 0;
  const restoPedana = cpp > 0 && numConf > 0 ? (numConf % cpp) : 0;
  const mancantiPedana = restoPedana > 0 ? (cpp - restoPedana) : 0;
  const afterKg = Number((availKg - reqKg).toFixed(2));
  const afterQliTxt = typeof _formatMagQli === 'function'
    ? _formatMagQli(afterKg)
    : `${(afterKg / 100).toFixed(3).replace('.', ',')} Q.li`;
  const isNeg = afterKg < 0;

  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
      <span style="color:#94A3B8;">❄️ Disponibile in Frigo:</span>
      <strong style="color:${availKg <= 0 ? '#F87171' : '#38BDF8'};">${_escapeMagHtml(availQliTxt)} <span style="font-weight:600; opacity:0.8;">(${Math.round(availKg).toLocaleString('it-IT')} kg)</span></strong>
    </div>
    ${maxConf !== null ? `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:5px;">
        <span style="color:#94A3B8;">📦 Confezioni realizzabili:</span>
        <strong style="color:#34D399;">max ${maxConf.toLocaleString('it-IT')} conf.</strong>
      </div>
    ` : ''}
    ${cpp > 0 ? `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:5px;">
        <span style="color:#94A3B8;">🪵 Pedane necessarie:</span>
        <strong style="color:#FBBF24;">${pedaneNec} ${pedaneNec === 1 ? 'pedana' : 'pedane'} <span style="font-weight:600; opacity:0.8;">(${cpp} conf./ped.)</span></strong>
      </div>
      ${pedaneNec > 0 ? `
        ${mancantiPedana > 0 ? `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:4px;">
            <span style="color:#94A3B8;">📦 Su pedana incompleta:</span>
            <strong style="color:#38BDF8;">${(numConf % cpp).toLocaleString('it-IT')} conf.</strong>
          </div>
        ` : ''}
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:4px;">
          <span style="color:#94A3B8;">➕ Per completare la pedana:</span>
          ${mancantiPedana > 0
            ? `<strong style="color:#FBBF24;">+${mancantiPedana.toLocaleString('it-IT')} conf.</strong>`
            : `<strong style="color:#34D399;">✅ Pedana completa</strong>`}
        </div>
      ` : ''}
    ` : ''}
    ${reqKg > 0 ? `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:5px; padding-top:5px; border-top:1px solid rgba(255,255,255,0.08);">
        <span style="color:#94A3B8;">📊 Residuo dopo ordine:</span>
        <strong style="color:${isNeg ? '#F87171' : '#34D399'};">${isNeg ? '⚠️ ' : ''}${_escapeMagHtml(afterQliTxt)}</strong>
      </div>
    ` : ''}
  `;
}
window.updateOrdLavFrigoPreview = updateOrdLavFrigoPreview;

function onOrdLavFormatoChange() {
  const fmtEl = document.getElementById('ordLavFormato');
  const pesoEl = document.getElementById('ordLavPesoConf');
  if (fmtEl && pesoEl) {
    const opt = fmtEl.options[fmtEl.selectedIndex];
    const w = opt ? parseFloat(opt.getAttribute('data-peso') || '') : NaN;
    pesoEl.value = (!isNaN(w) && w > 0) ? String(w) : '';
  }
  updateOrdLavFrigoPreview();
}
window.onOrdLavFormatoChange = onOrdLavFormatoChange;

function openNuovoOrdineLavModal(editOrderId) {
  let modal = document.getElementById('nuovoOrdineLavModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'nuovoOrdineLavModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.75); backdrop-filter:blur(4px); z-index:9999; display:none; align-items:center; justify-content:center; padding:16px;';
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
    document.body.appendChild(modal);
  }
  const dbOrdini = Array.isArray(window._ordiniLavorazioneDB) ? window._ordiniLavorazioneDB : [];
  const editOrd = editOrderId ? dbOrdini.find(x => String(x.id_ordine || '') === String(editOrderId)) : null;
  window._editingOrdineLavId = editOrd ? String(editOrd.id_ordine) : '';
  const prodList = _getProdottiRaccoltoList();
  const sortedProds = [...prodList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));
  const editProdLow = editOrd ? String(editOrd.prodotto || '').trim().toLowerCase() : '';
  const prodOptions = sortedProds.map(p => {
    const sel = editProdLow && String(p.name || p.id || '').trim().toLowerCase() === editProdLow ? 'selected' : '';
    return `<option value="${_escapeMagHtml(p.name || p.id)}" ${sel}>${_escapeMagHtml((p.icon || '🌱') + ' ' + (p.name || p.id))}</option>`;
  }).join('');
  let initNumConf = '';
  let initCliente = '';
  if (editOrd) {
    const mE = String(editOrd.quantita || '').trim().match(/^(\d+)\s*conf\.?/i);
    if (mE) initNumConf = mE[1];
    const rawCli = String(editOrd.cliente_canale || '').trim();
    if (rawCli && rawCli.toLowerCase() !== 'linea di lavorazione') initCliente = rawCli;
  }
  const clientiList = (typeof getClientiAnagraficaList === 'function') ? getClientiAnagraficaList() : (Array.isArray(window.clientiAnagrafica) ? window.clientiAnagrafica : []);
  const sortedClienti = [...clientiList].sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'it', { sensitivity: 'base' }));
  const clienteOpts = `<option value="">— Seleziona cliente (opzionale) —</option>` +
    sortedClienti.map(c => {
      const sel = initCliente && String(c.nome || '').trim().toLowerCase() === initCliente.toLowerCase() ? 'selected' : '';
      return `<option value="${_escapeMagHtml(c.nome)}" ${sel}>🏢 ${_escapeMagHtml(c.nome)}</option>`;
    }).join('') +
    (initCliente && !sortedClienti.some(c => String(c.nome || '').trim().toLowerCase() === initCliente.toLowerCase())
      ? `<option value="${_escapeMagHtml(initCliente)}" selected>🏢 ${_escapeMagHtml(initCliente)}</option>`
      : '');
  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid #34D399; border-radius:16px; width:94%; max-width:480px; padding:22px 24px; box-shadow:0 20px 50px rgba(0,0,0,0.75); color:white; font-family:inherit;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:10px;">
        <h3 style="margin:0; font-size:16px; font-weight:850; color:#34D399;">${editOrd ? '✏️ Modifica Ordine di Lavorazione' : '🧾 Nuovo Ordine di Lavorazione'}</h3>
        <button type="button" onclick="document.getElementById('nuovoOrdineLavModal').style.display='none'" style="background:none; border:none; color:#94A3B8; font-size:22px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:12px;">
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">1. Cliente <span style="font-weight:500; opacity:0.75;">(da Anagrafica Clienti)</span></label>
          ${sortedClienti.length > 0 ? `
            <select id="ordLavCliente" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:9px 11px; color:white; font-size:13px; box-sizing:border-box;">
              ${clienteOpts}
            </select>
          ` : `<input type="text" id="ordLavCliente" value="${_escapeMagHtml(initCliente)}" placeholder="Es: Ortofrutta Bianchi S.r.l. (o aggiungi in Setup → Clienti)" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:9px 11px; color:white; font-size:13px; box-sizing:border-box;">`}
        </div>
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">2. Prodotto *</label>
          ${sortedProds.length > 0 ? `
            <select id="ordLavProdotto" onchange="onOrdLavProdottoChange()" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:9px 11px; color:white; font-size:13px; box-sizing:border-box;">
              ${prodOptions}
            </select>
          ` : `<input type="text" id="ordLavProdotto" value="${_escapeMagHtml(editOrd ? editOrd.prodotto : '')}" oninput="onOrdLavProdottoChange()" placeholder="Es: Pomodoro" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:9px 11px; color:white; font-size:13px; box-sizing:border-box;">`}
        </div>
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">3. Tipo di confezione * <span style="font-weight:500; opacity:0.75;">(da Tipologie di Confezionamento)</span></label>
          <select id="ordLavFormato" onchange="onOrdLavFormatoChange()" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:9px 11px; color:white; font-size:13px; box-sizing:border-box;"></select>
        </div>
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">4. Numero confezioni *</label>
          <input type="number" id="ordLavNumConf" min="1" step="1" value="${_escapeMagHtml(initNumConf)}" placeholder="Es: 300" oninput="updateOrdLavFrigoPreview()" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:9px 11px; color:white; font-size:13px; box-sizing:border-box;">
        </div>
        <div id="ordLavFrigoPreviewBox" style="background:rgba(15,23,42,0.55); border:1px solid rgba(56,189,248,0.28); border-radius:10px; padding:10px 12px; font-size:12px;"></div>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px; border-top:1px solid rgba(255,255,255,0.1); padding-top:12px;">
        <button type="button" onclick="document.getElementById('nuovoOrdineLavModal').style.display='none'" style="background:rgba(255,255,255,0.08); border:none; color:#CBD5E1; font-weight:700; font-size:12px; padding:8px 15px; border-radius:8px; cursor:pointer;">Annulla</button>
        <button type="button" id="ordLavSubmitBtn" onclick="submitNuovoOrdineLavModal()" style="background:linear-gradient(135deg,#059669,#10B981); border:none; color:white; font-weight:800; font-size:12.5px; padding:8px 18px; border-radius:8px; cursor:pointer;">${editOrd ? '💾 Salva Modifiche' : '📨 Invia a Linea di Lavorazione'}</button>
      </div>
    </div>
  `;
  modal.style.display = 'flex';
  onOrdLavProdottoChange();
  if (editOrd) {
    const fmtEl = document.getElementById('ordLavFormato');
    const mW = String(editOrd.quantita || '').match(/[×x]\s*([\d.,]+)\s*kg/i);
    const targetW = mW ? parseFloat(mW[1].replace(',', '.')) : null;
    const targetNome = String(editOrd.formato_confezione || '').trim().toLowerCase();
    if (fmtEl && fmtEl.options.length > 0) {
      for (let i = 0; i < fmtEl.options.length; i++) {
        const oNome = String(fmtEl.options[i].getAttribute('data-nome') || '').trim().toLowerCase();
        const oPeso = parseFloat(fmtEl.options[i].getAttribute('data-peso') || '');
        if (oNome === targetNome && (targetW === null || Math.abs(oPeso - targetW) < 0.001)) {
          fmtEl.selectedIndex = i;
          break;
        }
      }
      onOrdLavFormatoChange();
    }
  }
}
window.openNuovoOrdineLavModal = openNuovoOrdineLavModal;

async function deleteOrdineLavDB(idOrdine) {
  if (!idOrdine) return;
  if (!confirm('Vuoi annullare ed eliminare questo ordine di lavorazione?')) return;
  try {
    const resp = await fetch(`/api/ordini-lavorazione/${encodeURIComponent(idOrdine)}`, { method: 'DELETE' });
    const data = await resp.json();
    if (data && data.ok) {
      if (typeof showToast === 'function') showToast('🗑️ Ordine eliminato.');
      await fetchOrdiniLavorazioneDB(true);
      if (typeof renderSpedizioniProntePanel === 'function') renderSpedizioniProntePanel();
    } else {
      alert((data && data.error) || 'Errore annullamento ordine.');
    }
  } catch (e) {
    console.error('Errore annullamento ordine:', e);
  }
}
window.deleteOrdineLavDB = deleteOrdineLavDB;

async function submitNuovoOrdineLavModal() {
  const prodotto = (document.getElementById('ordLavProdotto')?.value || '').trim();
  const fmtEl = document.getElementById('ordLavFormato');
  const fmtOpt = fmtEl ? fmtEl.options[fmtEl.selectedIndex] : null;
  const formato = (fmtOpt ? (fmtOpt.getAttribute('data-nome') || fmtOpt.value) : '').trim();
  const pesoConf = fmtOpt ? (parseFloat(fmtOpt.getAttribute('data-peso') || '') || 0) : 0;
  const numConf = parseInt(String(document.getElementById('ordLavNumConf')?.value || ''), 10) || 0;
  if (!prodotto || !formato || pesoConf <= 0 || numConf <= 0) {
    alert('Seleziona Prodotto, una Tipologia di Confezionamento configurata e inserisci il Numero confezioni.');
    return;
  }
  const totKg = Number((pesoConf * numConf).toFixed(2));
  const totQli = (totKg / 100).toFixed(3).replace('.', ',');
  const pesoStr = pesoConf.toLocaleString('it-IT', { maximumFractionDigits: 2 });
  const cpp = fmtOpt ? (parseInt(fmtOpt.getAttribute('data-cpp') || '', 10) || 0) : 0;
  const pedaneNec = cpp > 0 ? Math.ceil(numConf / cpp) : 0;
  const pedaneStr = pedaneNec > 0 ? ` • ${pedaneNec} ${pedaneNec === 1 ? 'pedana' : 'pedane'}` : '';
  const clienteVal = (document.getElementById('ordLavCliente')?.value || '').trim();
  const payload = {
    cliente_canale: clienteVal || 'Linea di Lavorazione',
    prodotto,
    formato_confezione: formato,
    quantita: `${numConf} conf. × ${pesoStr} kg (${totQli} Q.li${pedaneStr})`,
    scadenza_consegna: 'Oggi',
  };
  const editId = String(window._editingOrdineLavId || '').trim();
  const btn = document.getElementById('ordLavSubmitBtn');
  if (btn) { btn.disabled = true; btn.textContent = editId ? 'Salvataggio...' : 'Invio...'; }
  try {
    const url = editId ? `/api/ordini-lavorazione/${encodeURIComponent(editId)}` : '/api/ordini-lavorazione';
    const method = editId ? 'PUT' : 'POST';
    const resp = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (data && data.ok) {
      window._editingOrdineLavId = '';
      document.getElementById('nuovoOrdineLavModal').style.display = 'none';
      if (typeof showToast === 'function') {
        showToast(editId
          ? '✅ Ordine modificato!'
          : `✅ Ordine inviato! Notificati ${data.notified_responsabili || 0} Magazzinieri.`);
      }
      await fetchOrdiniLavorazioneDB(true);
    } else {
      alert((data && data.error) || 'Errore salvataggio ordine.');
    }
  } catch (e) {
    console.error('Errore salvataggio ordine lavorazione:', e);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = editId ? '💾 Salva Modifiche' : '📨 Invia a Linea di Lavorazione'; }
  }
}
window.submitNuovoOrdineLavModal = submitNuovoOrdineLavModal;

function closeOrdiniArchivioModal() {
  const el = document.getElementById('ordiniArchivioOverlay');
  if (el) el.remove();
}
window.closeOrdiniArchivioModal = closeOrdiniArchivioModal;

function openOrdiniArchivioModal() {
  closeOrdiniArchivioModal();
  const dbOrdini = Array.isArray(window._ordiniLavorazioneDB) ? window._ordiniLavorazioneDB : [];
  const archived = dbOrdini.filter(o => String(o.stato || '').toUpperCase() === 'SPEDITO');

  const overlay = document.createElement('div');
  overlay.id = 'ordiniArchivioOverlay';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:10000; background:rgba(2,10,6,0.75); backdrop-filter:blur(4px); display:flex; align-items:center; justify-content:center; padding:16px;';
  overlay.onclick = (e) => { if (e.target === overlay) closeOrdiniArchivioModal(); };

  const thS = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:11px 14px; white-space:nowrap;';
  overlay.innerHTML = `
    <div style="width:100%; max-width:860px; max-height:82vh; display:flex; flex-direction:column; background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.38); border-radius:16px; box-shadow:0 20px 55px rgba(0,0,0,0.65); overflow:hidden;">
      <div style="display:flex; align-items:center; justify-content:space-between; padding:16px 20px; border-bottom:1px solid rgba(52,211,153,0.18);">
        <div>
          <div style="font-size:16px; font-weight:900; color:#F8FAFC;">🗄️ Archivio Ordini Spediti (${archived.length})</div>
          <div style="font-size:12px; color:#94A3B8; margin-top:2px;">Storico degli ordini completati e spediti.</div>
        </div>
        <button type="button" onclick="closeOrdiniArchivioModal()"
          style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:#CBD5E1; width:32px; height:32px; border-radius:8px; cursor:pointer; font-size:16px; font-weight:800; display:flex; align-items:center; justify-content:center;">✕</button>
      </div>
      <div style="overflow:auto; flex:1;">
        <table style="width:100%; border-collapse:collapse; min-width:680px; text-align:left; font-variant-numeric:tabular-nums;">
          <thead>
            <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.2);">
              <th style="${thS}">Data / Ora</th>
              <th style="${thS}">Cliente</th>
              <th style="${thS}">Prodotto &amp; Formato</th>
              <th style="${thS}">Quantità</th>
              <th style="${thS} text-align:right;">Stato</th>
            </tr>
          </thead>
          <tbody>
            ${archived.length === 0 ? `
              <tr>
                <td colspan="5" style="padding:32px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                  Nessun ordine in archivio. Gli ordini spediti vengono spostati qui automaticamente.
                </td>
              </tr>
            ` : archived.map(o => {
              const dtStr = o.timestamp_aggiornamento || o.timestamp_creazione || '';
              let timeLbl = '—';
              if (dtStr) {
                const d = new Date(dtStr);
                if (!isNaN(d.getTime())) {
                  timeLbl = d.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                }
              }
              const cli = String(o.cliente_canale || '').trim();
              const cliLbl = (cli && cli.toLowerCase() !== 'linea di lavorazione') ? cli : '—';
              return `
                <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                  <td style="padding:12px 14px; font-size:12px; color:#94A3B8; white-space:nowrap;">${_escapeMagHtml(timeLbl)}</td>
                  <td style="padding:12px 14px; font-size:13px; font-weight:800; color:#E2E8F0;">${cliLbl !== '—' ? `🏢 ${_escapeMagHtml(cliLbl)}` : '<span style="color:#64748B;">—</span>'}</td>
                  <td style="padding:12px 14px;">
                    <div style="font-size:13.5px; font-weight:850; color:#F8FAFC;">${_escapeMagHtml(o.prodotto || '—')}</div>
                    <div style="font-size:11.5px; color:#94A3B8;">📦 ${_escapeMagHtml(o.formato_confezione || '—')}</div>
                  </td>
                  <td style="padding:12px 14px; font-size:12.5px; font-weight:800; color:#34D399;">${_escapeMagHtml(o.quantita || '—')}</td>
                  <td style="padding:12px 14px; text-align:right; white-space:nowrap;">
                    <span style="display:inline-flex; align-items:center; gap:5px; font-size:11.5px; font-weight:800; color:#38BDF8; background:rgba(56,189,248,0.14); border:1px solid rgba(56,189,248,0.35); padding:4px 10px; border-radius:999px;">🚚 Spedito</span>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}
window.openOrdiniArchivioModal = openOrdiniArchivioModal;

function renderSpedizioniPanel() {
  const cont = document.getElementById('spedizioniMainContainer');
  if (!cont) return;
  if (!window._ordiniLavorazioneLoaded) {
    fetchOrdiniLavorazioneDB(true);
  }
  const dbOrdini = Array.isArray(window._ordiniLavorazioneDB) ? window._ordiniLavorazioneDB : [];

  const rawList = _getAllShipmentsList();
  const rows = rawList.map(_extractShipmentFields);

  const backBtn = document.getElementById('spedizioniHeaderBackBtn');
  const titleEl = document.getElementById('spedizioniHeaderTitle');
  const subEl = document.getElementById('spedizioniHeaderSubtitle');

  const thStyle = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:13px 16px; white-space:nowrap;';

  // =========================================================================
  // VISTA 1: TABELLA PRINCIPALE ORDINI (CON COLONNA STATO E PROVENIENZA)
  // =========================================================================
  if (window._spedizioniViewMode !== 'register') {
    if (backBtn) backBtn.style.display = 'none';
    if (titleEl) titleEl.textContent = '🧾 Ordini di Lavorazioni';
    if (subEl) subEl.textContent = 'Ordini provenienti dal Ragioniere o dal Titolare. Clicca una riga per aprire il registro avanzamento preparazione.';

    const cropList = _getProdottiRaccoltoList();
    const sortedCrops = [...cropList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));

    const tableRows = rows.length > 0 ? rows : sortedCrops.map(c => ({
      id: null,
      prodotto: c.name || c.id,
      icon: c.icon || _getSpedCropIcon(c.name),
      cliente: '—',
      provenienza: '—',
      dettaglioOrdine: '—',
      pesoKg: 0,
      tipoConfezione: '—',
      tipoTrasporto: '—',
      stato: null
    }));

    const activeOrdini = dbOrdini.filter(o => String(o.stato || '').toUpperCase() !== 'SPEDITO');
    const archivedOrdini = dbOrdini.filter(o => String(o.stato || '').toUpperCase() === 'SPEDITO');

    // Calcolo disponibilità residua in Cella Frigorifera per prodotto, scalata in ordine progressivo (#1 -> #N)
    const frigoAvailByProd = {};
    if (typeof _computeMagFrigoInventory === 'function') {
      const inv = _computeMagFrigoInventory();
      (inv && Array.isArray(inv.items) ? inv.items : []).forEach(it => {
        const k = String((it.crop && it.crop.name) || it.name || '').trim().toLowerCase();
        if (k) frigoAvailByProd[k] = Number(it.campoKg) || 0;
      });
    }
    const runningFrigoByProd = { ...frigoAvailByProd };
    const residuoByOrderIdx = new Array(activeOrdini.length).fill(null);
    for (let i = activeOrdini.length - 1; i >= 0; i--) {
      const o = activeOrdini[i];
      const pKey = String(o.prodotto || '').trim().toLowerCase();
      const qStr = String(o.quantita || '').trim();
      const mP = qStr.match(/^(\d+)\s*conf\.?\s*[×x]\s*([\d.,]+)\s*kg/i);
      const reqKg = mP ? (Number(mP[1]) * (parseFloat(mP[2].replace(',', '.')) || 0)) : 0;
      const startKg = Object.prototype.hasOwnProperty.call(runningFrigoByProd, pKey) ? runningFrigoByProd[pKey] : 0;
      const statoUp = String(o.stato || '').toUpperCase();
      const afterKg = (statoUp === 'COMPLETATO' || statoUp === 'PRONTO_PER_SPEDIZIONE') ? startKg : Number((startKg - reqKg).toFixed(2));
      runningFrigoByProd[pKey] = afterKg;
      residuoByOrderIdx[i] = afterKg;
    }

    cont.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div style="font-size:13px; font-weight:800; color:#34D399;">
          📋 Ordini di Lavorazione — ${activeOrdini.length} ${activeOrdini.length === 1 ? 'ordine' : 'ordini'}
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" onclick="openOrdiniArchivioModal()" style="background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.38); color:#7DD3FC; font-weight:800; font-size:12px; padding:8px 13px; border-radius:9px; cursor:pointer;">🗄️ Archivio (${archivedOrdini.length})</button>
          <button type="button" onclick="openNuovoOrdineLavModal()" style="background:linear-gradient(135deg,#059669,#10B981); border:1px solid rgba(52,211,153,0.6); color:white; font-weight:800; font-size:12.5px; padding:8px 15px; border-radius:9px; cursor:pointer; box-shadow:0 4px 12px rgba(16,185,129,0.3);">➕ Nuovo Ordine di Lavorazione</button>
        </div>
      </div>

      <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.32); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35);">
        <table style="width:100%; border-collapse:collapse; min-width:840px; text-align:left; font-variant-numeric:tabular-nums;">
          <thead>
            <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
              <th style="${thStyle}">Prodotto</th>
              <th style="${thStyle}">Tipo di Confezione</th>
              <th style="${thStyle} text-align:right;">Peso Confezione</th>
              <th style="${thStyle} text-align:right;">N° Confezioni</th>
              <th style="${thStyle} text-align:right;">Residuo Frigo</th>
              <th style="${thStyle} text-align:right;">Stato</th>
              <th style="${thStyle} text-align:right;">Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${activeOrdini.length === 0 ? `
              <tr>
                <td colspan="7" style="padding:28px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                  Nessun ordine di lavorazione attivo. Usa <strong>➕ Nuovo Ordine di Lavorazione</strong> oppure consulta l'<strong>🗄️ Archivio</strong>.
                </td>
              </tr>
            ` : activeOrdini.map((o, idx) => {
              const qStr = String(o.quantita || '').trim();
              const mParsed = qStr.match(/^(\d+)\s*conf\.?\s*[×x]\s*([\d.,]+)\s*kg(?:\s*\(([^)]+)\))?/i);
              const numConfDisp = mParsed ? Number(mParsed[1]).toLocaleString('it-IT') : (qStr || '—');
              const pesoConfDisp = mParsed ? `${mParsed[2]} kg` : '—';
              const qliSubDisp = mParsed && mParsed[3] ? mParsed[3] : '';
              const progNum = dbOrdini.length - idx;
              const residKg = residuoByOrderIdx[idx];
              const isNeg = residKg !== null && residKg < 0;
              const residQliTxt = residKg !== null
                ? (typeof _formatMagQli === 'function'
                    ? _formatMagQli(residKg)
                    : `${(residKg / 100).toFixed(3).replace('.', ',')} Q.li`)
                : '—';
              return `
                <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                  <td style="padding:13px 16px; white-space:nowrap;">
                    <div style="font-size:14.5px; font-weight:850; color:#F8FAFC;">${_escapeMagHtml(o.prodotto || '—')}</div>
                    <div style="font-size:11px; color:#94A3B8; margin-top:2px;">#${progNum}</div>
                  </td>
                  <td style="padding:13px 16px; font-size:13.5px; font-weight:750; color:#CBD5E1;">
                    ${_escapeMagHtml(o.formato_confezione || '—')}
                  </td>
                  <td style="padding:13px 16px; text-align:right; font-size:13.5px; font-weight:800; color:#E2E8F0; white-space:nowrap;">
                    ${_escapeMagHtml(pesoConfDisp)}
                  </td>
                  <td style="padding:13px 16px; text-align:right; white-space:nowrap;">
                    <div style="font-size:15px; font-weight:900; color:#34D399;">${_escapeMagHtml(numConfDisp)}</div>
                    ${qliSubDisp ? `<div style="font-size:11px; color:#94A3B8; margin-top:2px;">${_escapeMagHtml(qliSubDisp)}</div>` : ''}
                  </td>
                  <td style="padding:13px 16px; text-align:right; white-space:nowrap;">
                    <div style="font-size:14.5px; font-weight:900; color:${isNeg ? '#F87171' : '#38BDF8'};">
                      ${isNeg ? '⚠️ ' : '❄️ '}${_escapeMagHtml(residQliTxt)}
                    </div>
                  </td>
                  <td style="padding:13px 16px; text-align:right;">
                    <div>${_renderOrdiniLavStatoBadge(o.stato)}</div>
                    ${o.responsabile_nome ? `<div style="font-size:11px; color:#CBD5E1; margin-top:4px;">👷 ${_escapeMagHtml(typeof _formatShortPersonName === 'function' ? _formatShortPersonName(o.responsabile_nome) : o.responsabile_nome)}</div>` : ''}
                    ${o.note_problema ? `<div style="font-size:11px; color:#FCA5A5; margin-top:3px;">⚠️ ${_escapeMagHtml(o.note_problema)}</div>` : ''}
                    ${o.pedane_o_lotto ? `<div style="font-size:11px; color:#6EE7B7; margin-top:3px;">🪵 ${_escapeMagHtml(o.pedane_o_lotto)}</div>` : ''}
                  </td>
                  <td style="padding:13px 16px; text-align:right; white-space:nowrap;">
                    ${(() => {
                      const stUp = String(o.stato || '').toUpperCase();
                      const isLocked = stUp === 'PRONTO_PER_SPEDIZIONE' || stUp === 'COMPLETATO' || stUp === 'SPEDITO';
                      return `
                        <div style="display:inline-flex; align-items:center; gap:6px;">
                          <button type="button" ${isLocked ? 'disabled title="Ordine già pronto: non modificabile"' : `onclick="openNuovoOrdineLavModal('${_escapeMagHtml(o.id_ordine)}')" title="Modifica ordine"`}
                            style="background:${isLocked ? 'rgba(255,255,255,0.05)' : 'rgba(52,211,153,0.14)'}; border:1px solid ${isLocked ? 'rgba(255,255,255,0.12)' : 'rgba(52,211,153,0.4)'}; color:${isLocked ? '#64748B' : '#34D399'}; border-radius:7px; padding:5px 9px; font-size:11.5px; font-weight:800; ${isLocked ? 'opacity:0.55; cursor:not-allowed;' : 'cursor:pointer;'}">✏️ Modifica</button>
                          <button type="button" onclick="deleteOrdineLavDB('${_escapeMagHtml(o.id_ordine)}')" title="Annulla ordine"
                            style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.38); color:#F87171; border-radius:7px; padding:5px 9px; font-size:11.5px; font-weight:800; cursor:pointer;">🗑️ Annulla</button>
                        </div>
                      `;
                    })()}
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

  // =========================================================================
  // VISTA 2: REGISTRO AVANZAMENTO PREPARAZIONI ORDINI
  // =========================================================================
  const prodFilter = window._selectedSpedProductFilter;
  if (backBtn) backBtn.style.display = 'inline-flex';
  if (titleEl) {
    titleEl.textContent = prodFilter
      ? `📋 Registro Avanzamento Ordini di Lavorazioni — ${prodFilter}`
      : '📋 Registro Avanzamento Ordini di Lavorazioni';
  }
  if (subEl) {
    subEl.textContent = prodFilter
      ? `Monitora e aggiorna lo stato degli ordini (Inviato → Ricevuto → In lavorazione → Pronto → Evaso) per ${prodFilter}.`
      : 'Monitora e aggiorna lo stato degli ordini provenienti dal Ragioniere o dal Titolare.';
  }

  const byProduct = prodFilter
    ? rows.filter(r => r.prodotto.toLowerCase().includes(String(prodFilter).toLowerCase()))
    : rows;

  const counts = {
    all: byProduct.length,
    inviato: byProduct.filter(r => r.stato === 'inviato').length,
    ricevuto: byProduct.filter(r => r.stato === 'ricevuto').length,
    in_lavorazione: byProduct.filter(r => r.stato === 'in_lavorazione').length,
    pronto: byProduct.filter(r => r.stato === 'pronto').length,
    evaso: byProduct.filter(r => r.stato === 'evaso').length
  };

  const activeFilter = window._spedRegisterStatusFilter || 'all';
  const filteredRows = activeFilter === 'all'
    ? byProduct
    : byProduct.filter(r => r.stato === activeFilter);

  const pillBtn = (key, label, count) => {
    const active = activeFilter === key;
    return `<button type="button" onclick="setSpedRegisterStatusFilter('${key}')"
      style="padding:6px 11px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer; border:1px solid ${active ? 'rgba(52,211,153,0.55)' : 'rgba(255,255,255,0.12)'}; background:${active ? 'rgba(16,185,129,0.20)' : 'rgba(255,255,255,0.04)'}; color:${active ? '#34D399' : '#CBD5E1'};">
      ${label} <span style="opacity:0.85;">(${count})</span>
    </button>`;
  };

  const cropList = _getProdottiRaccoltoList();
  const sortedCrops = [...cropList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));
  const fLbl = 'display:block; font-size:11px; font-weight:800; color:#94A3B8; margin-bottom:4px; text-transform:uppercase; letter-spacing:0.4px;';
  const fIn = 'width:100%; background:#07130D; border:1px solid rgba(52,211,153,0.35); color:#F8FAFC; border-radius:8px; padding:8px 10px; font-size:12.5px; font-weight:600; box-sizing:border-box;';

  const renderActionBtn = (r) => {
    if (r.stato === 'inviato') {
      return `<button type="button" class="action-btn" style="padding:6px 10px; font-size:11.5px;" onclick="updateSpedizioneStatus('${_escSped(r.id)}','ricevuto')">📥 Segna Ricevuto</button>`;
    }
    if (r.stato === 'ricevuto') {
      return `<button type="button" class="action-btn" style="padding:6px 10px; font-size:11.5px;" onclick="updateSpedizioneStatus('${_escSped(r.id)}','in_lavorazione')">⚙️ Avvia Lavorazione</button>`;
    }
    if (r.stato === 'in_lavorazione') {
      return `<button type="button" class="action-btn" style="padding:6px 10px; font-size:11.5px;" onclick="updateSpedizioneStatus('${_escSped(r.id)}','pronto')">📦 Segna Pronto</button>`;
    }
    if (r.stato === 'pronto') {
      return `<button type="button" class="action-btn" style="padding:6px 10px; font-size:11.5px;" onclick="updateSpedizioneStatus('${_escSped(r.id)}','evaso')">✅ Segna Evaso</button>`;
    }
    return `<span style="font-size:11.5px; font-weight:800; color:#34D399;">✅ Evaso</span>`;
  };

  cont.innerHTML = `
    <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; padding:16px 18px; box-shadow:0 4px 18px rgba(0,0,0,0.3);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          ${pillBtn('all', 'Tutti', counts.all)}
          ${pillBtn('inviato', 'Inviato', counts.inviato)}
          ${pillBtn('ricevuto', 'Ricevuto', counts.ricevuto)}
          ${pillBtn('in_lavorazione', 'In lavorazione', counts.in_lavorazione)}
          ${pillBtn('pronto', 'Pronto', counts.pronto)}
          ${pillBtn('evaso', 'Evaso', counts.evaso)}
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          ${prodFilter ? `<button type="button" onclick="openSpedizioniRegister(null)" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:#CBD5E1; padding:7px 11px; border-radius:9px; font-size:12px; font-weight:700; cursor:pointer;">Mostra Tutti i Prodotti</button>` : ''}
          <button type="button" onclick="toggleSpedNewForm()"
            style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:7px 13px; border-radius:9px; font-size:12px; font-weight:900; cursor:pointer;">
            ${window._spedShowNewForm ? '✕ Chiudi' : '➕ Nuovo Ordine'}
          </button>
        </div>
      </div>

      ${window._spedShowNewForm ? `
        <div style="background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.45); border-radius:12px; padding:14px 16px; margin-bottom:14px;">
          <div style="font-size:13.5px; font-weight:850; color:#F8FAFC; margin-bottom:10px;">➕ Registra nuovo ordine di lavorazione</div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px;">
            <div>
              <label style="${fLbl}">1. Prodotto *</label>
              ${sortedCrops.length > 0 ? `
                <select id="spedNewProdotto" style="${fIn}">
                  ${sortedCrops.map(c => `<option value="${_escSped(c.name || c.id)}" ${(prodFilter && String(c.name || '').toLowerCase() === String(prodFilter).toLowerCase()) ? 'selected' : ''}>${_escSped((c.icon || '') + ' ' + (c.name || c.id))}</option>`).join('')}
                </select>
              ` : `<input id="spedNewProdotto" type="text" value="${_escSped(prodFilter || '')}" placeholder="Es. Pomodorini" style="${fIn}" />`}
            </div>
            <div>
              <label style="${fLbl}">2. Tipo di confezione</label>
              <select id="spedNewConfezione" onchange="onSpedNewOrderCalcChange()" style="${fIn}">
                ${PACKAGING_PRESET_OPTIONS_HTML}
              </select>
            </div>
            <div>
              <label style="${fLbl}">3. Peso della confezione (kg)</label>
              <input id="spedNewPesoConf" type="number" min="0" step="0.1" placeholder="Es. 5" oninput="onSpedNewOrderCalcChange()" style="${fIn}" />
            </div>
            <div>
              <label style="${fLbl}">4. Numero confezioni</label>
              <input id="spedNewNumConf" type="number" min="0" step="1" placeholder="Es. 60" oninput="onSpedNewOrderCalcChange()" style="${fIn}" />
            </div>
          </div>
          <div id="spedNewCalcPreview" style="margin-top:10px; padding:8px 12px; border-radius:8px; background:rgba(251,191,36,0.10); border:1px solid rgba(251,191,36,0.30); color:#FCD34D; font-size:12px; font-weight:750; display:none;"></div>
          <div style="margin-top:10px; display:flex; justify-content:flex-end;">
            <button type="button" onclick="addNewSpedizionePreparation()"
              style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:8px 16px; border-radius:8px; font-size:12.5px; font-weight:900; cursor:pointer;">
              ✓ Salva Ordine
            </button>
          </div>
        </div>
      ` : ''}

      <div style="overflow-x:auto; border-radius:10px; border:1px solid rgba(255,255,255,0.08);">
        <table style="width:100%; border-collapse:collapse; min-width:940px; font-size:12.5px; text-align:left; font-variant-numeric:tabular-nums;">
          <thead>
            <tr style="background:#0F172A; color:#94A3B8; font-weight:700; border-bottom:1px solid rgba(255,255,255,0.1); font-size:11px; text-transform:uppercase; letter-spacing:0.4px;">
              <th style="${thStyle}">Prodotto</th>
              <th style="${thStyle}">Tipo di Confezione</th>
              <th style="${thStyle} text-align:right;">Peso Confezione</th>
              <th style="${thStyle} text-align:right;">N° Confezioni</th>
              <th style="${thStyle}">Stato Avanzamento</th>
              <th style="${thStyle} text-align:right;">Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${filteredRows.length === 0 ? `
              <tr>
                <td colspan="6" style="padding:30px 16px; text-align:center; color:#94A3B8;">
                  Nessun ordine trovato per questo filtro.
                </td>
              </tr>
            ` : filteredRows.map(r => {
              const st = _getSpedStatusMeta(r.stato);
              const pesoConfVal = Number(r.pesoConfezioneKg || (r.raw && r.raw.pesoConfezioneKg)) || 0;
              const numConfVal = Number(r.numConfezioni || (r.raw && r.raw.numConfezioni)) || 0;
              return `
                <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                  <td style="padding:12px 14px; white-space:nowrap;">
                    <div style="font-weight:850; color:#F8FAFC; font-size:13.5px;">${_escSped(r.icon)} ${_escSped(r.prodotto)}</div>
                  </td>
                  <td style="padding:12px 14px; color:#CBD5E1; font-weight:700;">
                    ${_escSped(r.tipoConfezione || '—')}
                  </td>
                  <td style="padding:12px 14px; text-align:right; color:#E2E8F0; font-weight:750; white-space:nowrap;">
                    ${pesoConfVal > 0 ? `${pesoConfVal.toLocaleString('it-IT', { maximumFractionDigits: 2 })} kg` : '—'}
                  </td>
                  <td style="padding:12px 14px; text-align:right; white-space:nowrap;">
                    <div style="font-weight:900; color:#34D399; font-size:13.5px;">${numConfVal > 0 ? numConfVal.toLocaleString('it-IT') : '—'}</div>
                    ${r.pesoKg > 0 ? `<div style="font-size:11px; color:#94A3B8;">${_fmtSpedQli(r.pesoKg)}</div>` : ''}
                  </td>
                  <td style="padding:12px 14px; min-width:175px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                      <span style="font-size:11px; font-weight:800; color:${st.color};">${st.icon} ${st.label}</span>
                      <span style="font-size:11px; font-weight:800; color:#94A3B8;">${st.pct}%</span>
                    </div>
                    <div style="width:100%; height:7px; background:rgba(255,255,255,0.08); border-radius:999px; overflow:hidden;">
                      <div style="width:${st.pct}%; height:100%; background:${st.color}; border-radius:999px; transition:width 0.25s ease;"></div>
                    </div>
                  </td>
                  <td style="padding:12px 14px; text-align:right; white-space:nowrap;">
                    <div style="display:inline-flex; align-items:center; gap:6px;">
                      ${renderActionBtn(r)}
                      <button type="button" onclick="deleteSpedizioneItem('${_escSped(r.id)}')" title="Elimina ordine"
                        style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#F87171; border-radius:7px; padding:5px 8px; font-size:11.5px; font-weight:800; cursor:pointer;">🗑</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
window.renderSpedizioniPanel = renderSpedizioniPanel;

function renderLiveSpedizioniFromMagazzino() {
  renderSpedizioniPanel();
}
window.renderLiveSpedizioniFromMagazzino = renderLiveSpedizioniFromMagazzino;

function renderSpedizioniProntePanel() {
  const cont = document.getElementById('spedizioniPronteContainer');
  if (!cont) return;
  if (!window._ordiniLavorazioneLoaded) {
    fetchOrdiniLavorazioneDB(true);
  }
  const dbOrdini = Array.isArray(window._ordiniLavorazioneDB) ? window._ordiniLavorazioneDB : [];
  const pronti = dbOrdini.filter(o => {
    const s = String(o.stato || '').toUpperCase();
    return s === 'PRONTO_PER_SPEDIZIONE' || s === 'COMPLETATO';
  });
  const spediti = dbOrdini.filter(o => String(o.stato || '').toUpperCase() === 'SPEDITO');

  const thS = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 16px; white-space:nowrap;';
  const renderRow = (o, isSpedito) => {
    const tsRaw = o.timestamp_completamento || o.timestamp_aggiornamento || o.timestamp_creazione;
    const dtObj = tsRaw ? new Date(tsRaw) : null;
    const isValid = dtObj && !isNaN(dtObj.getTime());
    const ora = isValid ? dtObj.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '—';
    const data = isValid ? dtObj.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
    const respShort = o.responsabile_nome
      ? (typeof _formatShortPersonName === 'function' ? _formatShortPersonName(o.responsabile_nome) : o.responsabile_nome)
      : '—';
    return `
      <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
        <td style="padding:12px 16px; white-space:nowrap;">
          <div style="font-size:13.5px; font-weight:850; color:#F8FAFC;">${_escapeMagHtml(ora)}</div>
          ${data ? `<div style="font-size:11px; color:#94A3B8; margin-top:2px;">${_escapeMagHtml(data)}</div>` : ''}
        </td>
        <td style="padding:12px 16px;">
          <div style="font-size:14px; font-weight:850; color:#F8FAFC;">${_escapeMagHtml(o.prodotto || '—')}</div>
          <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">📦 ${_escapeMagHtml(o.formato_confezione || '—')}</div>
        </td>
        <td style="padding:12px 16px; font-size:13.5px; font-weight:850; color:#34D399; white-space:nowrap;">
          ${_escapeMagHtml(o.quantita || '—')}
        </td>
        <td style="padding:12px 16px; font-size:12.5px; font-weight:700; color:#6EE7B7;">
          ${o.pedane_o_lotto ? `🪵 ${_escapeMagHtml(o.pedane_o_lotto)}` : '<span style="color:#64748B;">—</span>'}
        </td>
        <td style="padding:12px 16px; font-size:12.5px; font-weight:700; color:#CBD5E1; white-space:nowrap;">
          👷 ${_escapeMagHtml(respShort)}
        </td>
        <td style="padding:12px 16px; text-align:right; white-space:nowrap;">
          <div style="display:inline-flex; align-items:center; gap:6px;">
            ${isSpedito
              ? '<span style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.45); color:#38BDF8; padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800;">🚚 Spedito</span>'
              : `<button type="button" onclick="segnaOrdineSpedito('${_escapeMagHtml(o.id_ordine)}')"
                  style="background:linear-gradient(135deg,#0284C7,#0EA5E9); border:none; color:white; font-weight:850; font-size:12px; padding:7px 13px; border-radius:8px; cursor:pointer; box-shadow:0 4px 12px rgba(14,165,233,0.3);">
                  🚚 Segna Spedito
                </button>`}
            <button type="button" onclick="deleteOrdineLavDB('${_escapeMagHtml(o.id_ordine)}')" title="Elimina spedizione"
              style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.38); color:#F87171; border-radius:7px; padding:5px 9px; font-size:12px; font-weight:800; cursor:pointer;">🗑</button>
          </div>
        </td>
      </tr>
    `;
  };

  cont.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
      <div style="font-size:13px; font-weight:850; color:#34D399;">🟢 Pronti per la Spedizione (${pronti.length})</div>
      <button type="button" onclick="fetchOrdiniLavorazioneDB(true)" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.16); color:#CBD5E1; font-weight:750; font-size:11.5px; padding:6px 11px; border-radius:8px; cursor:pointer;">🔄 Aggiorna</button>
    </div>
    <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.38); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35); margin-bottom:22px;">
      <table style="width:100%; border-collapse:collapse; min-width:780px; text-align:left; font-variant-numeric:tabular-nums;">
        <thead>
          <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.25);">
            <th style="${thS}">Completato il</th>
            <th style="${thS}">Prodotto &amp; Formato</th>
            <th style="${thS}">Quantità</th>
            <th style="${thS}">Pedane / Lotto</th>
            <th style="${thS}">Magazziniere</th>
            <th style="${thS} text-align:right;">Azione</th>
          </tr>
        </thead>
        <tbody>
          ${pronti.length === 0 ? `
            <tr>
              <td colspan="6" style="padding:26px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                Nessun ordine pronto per la spedizione. Appena il Magazziniere completa un ordine dalla <strong>Linea di Lavorazione</strong>, apparirà qui automaticamente.
              </td>
            </tr>
          ` : pronti.map(o => renderRow(o, false)).join('')}
        </tbody>
      </table>
    </div>

    ${spediti.length > 0 ? `
      <div style="font-size:13px; font-weight:850; color:#38BDF8; margin-bottom:8px;">🚚 Già Spediti (${spediti.length})</div>
      <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(56,189,248,0.32); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.3);">
        <table style="width:100%; border-collapse:collapse; min-width:780px; text-align:left; font-variant-numeric:tabular-nums;">
          <thead>
            <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(56,189,248,0.22);">
              <th style="${thS}">Data / Ora</th>
              <th style="${thS}">Prodotto &amp; Formato</th>
              <th style="${thS}">Quantità</th>
              <th style="${thS}">Pedane / Lotto</th>
              <th style="${thS}">Magazziniere</th>
              <th style="${thS} text-align:right;">Stato</th>
            </tr>
          </thead>
          <tbody>
            ${spediti.map(o => renderRow(o, true)).join('')}
          </tbody>
        </table>
      </div>
    ` : ''}
  `;
}
window.renderSpedizioniProntePanel = renderSpedizioniProntePanel;

async function segnaOrdineSpedito(idOrdine) {
  if (!idOrdine) return;
  try {
    const resp = await fetch(`/api/ordini-lavorazione/${encodeURIComponent(idOrdine)}/spedisci`, { method: 'POST' });
    const data = await resp.json();
    if (data && data.ok) {
      if (typeof showToast === 'function') showToast('🚚 Ordine segnato come Spedito!');
      await fetchOrdiniLavorazioneDB(true);
      renderSpedizioniProntePanel();
    } else {
      alert((data && data.error) || 'Errore aggiornamento spedizione.');
    }
  } catch (e) {
    console.error('Errore spedizione ordine:', e);
  }
}
window.segnaOrdineSpedito = segnaOrdineSpedito;

function applyTrucksUI() {
  renderSpedizioniPanel();
}
window.applyTrucksUI = applyTrucksUI;

