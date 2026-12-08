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
  return `${(num / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Q.li`;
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
  const cliente = g('spedNewCliente');
  const provenienza = g('spedNewProvenienza') || 'Titolare';
  const dettaglioOrdine = g('spedNewDettaglio');
  const numConfezioni = parseFloat(g('spedNewNumConf').replace(',', '.')) || 0;
  const qliVal = parseFloat(g('spedNewQli').replace(',', '.')) || 0;
  const tipoConfezione = g('spedNewConfezione') || 'Cassette';
  const tipoTrasporto = g('spedNewTrasporto') || 'Pedana in EPAL';
  const dataConsegna = g('spedNewData') || new Date().toISOString().slice(0, 10);

  if (!prodotto || !cliente) {
    if (typeof showToast === 'function') showToast('Inserisci almeno Prodotto e Cliente.');
    return;
  }

  const pesoNettoKg = Math.round(qliVal * 100);
  const raccoltoNecessarioKg = _calcRaccoltoNecessarioKg(prodotto, tipoConfezione, pesoNettoKg);
  const dettaglioAuto = dettaglioOrdine || (numConfezioni > 0 ? `${numConfezioni} ${tipoConfezione} di ${prodotto}` : `${prodotto} — Ordine cliente`);

  const list = _getAllShipmentsList();
  list.unshift({
    id: 'ord_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    prodotto,
    cliente,
    provenienza,
    dettaglioOrdine: dettaglioAuto,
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

function openNuovoOrdineLavModal() {
  let modal = document.getElementById('nuovoOrdineLavModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'nuovoOrdineLavModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.75); backdrop-filter:blur(4px); z-index:9999; display:none; align-items:center; justify-content:center; padding:16px;';
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
    document.body.appendChild(modal);
  }
  const prodList = _getProdottiRaccoltoList();
  const prodOptions = prodList.map(p => `<option value="${_escapeMagHtml(p.name || p.id)}">${_escapeMagHtml(p.name || p.id)}</option>`).join('');
  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid #34D399; border-radius:16px; width:94%; max-width:500px; padding:22px 24px; box-shadow:0 20px 50px rgba(0,0,0,0.75); color:white; font-family:inherit;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:10px;">
        <h3 style="margin:0; font-size:16px; font-weight:850; color:#34D399;">🧾 Nuovo Ordine di Lavorazione</h3>
        <button type="button" onclick="document.getElementById('nuovoOrdineLavModal').style.display='none'" style="background:none; border:none; color:#94A3B8; font-size:22px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:11px;">
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Cliente / Canale *</label>
          <input type="text" id="ordLavCliente" placeholder="Es: Supermercato Conad, Ristorante..." style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:8px 11px; color:white; font-size:13px; box-sizing:border-box;">
        </div>
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Prodotto *</label>
          <input type="text" id="ordLavProdotto" list="ordLavProdList" placeholder="Es: Pomodoro" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:8px 11px; color:white; font-size:13px; box-sizing:border-box;">
          <datalist id="ordLavProdList">${prodOptions}</datalist>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Formato Confezione *</label>
            <input type="text" id="ordLavFormato" placeholder="Es: vaschette 500g" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:8px 11px; color:white; font-size:13px; box-sizing:border-box;">
          </div>
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Quantità *</label>
            <input type="text" id="ordLavQuantita" placeholder="Es: 100 colli / 5 Q.li" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:8px 11px; color:white; font-size:13px; box-sizing:border-box;">
          </div>
        </div>
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Scadenza Consegna *</label>
          <input type="text" id="ordLavScadenza" placeholder="Es: Oggi 17:00" style="width:100%; background:#0D2A1C; border:1px solid rgba(52,211,153,0.45); border-radius:8px; padding:8px 11px; color:white; font-size:13px; box-sizing:border-box;">
        </div>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px; border-top:1px solid rgba(255,255,255,0.1); padding-top:12px;">
        <button type="button" onclick="document.getElementById('nuovoOrdineLavModal').style.display='none'" style="background:rgba(255,255,255,0.08); border:none; color:#CBD5E1; font-weight:700; font-size:12px; padding:8px 15px; border-radius:8px; cursor:pointer;">Annulla</button>
        <button type="button" id="ordLavSubmitBtn" onclick="submitNuovoOrdineLavModal()" style="background:linear-gradient(135deg,#059669,#10B981); border:none; color:white; font-weight:800; font-size:12.5px; padding:8px 18px; border-radius:8px; cursor:pointer;">📨 Crea e Notifica Linea</button>
      </div>
    </div>
  `;
  modal.style.display = 'flex';
}
window.openNuovoOrdineLavModal = openNuovoOrdineLavModal;

async function submitNuovoOrdineLavModal() {
  const payload = {
    cliente_canale: (document.getElementById('ordLavCliente')?.value || '').trim(),
    prodotto: (document.getElementById('ordLavProdotto')?.value || '').trim(),
    formato_confezione: (document.getElementById('ordLavFormato')?.value || '').trim(),
    quantita: (document.getElementById('ordLavQuantita')?.value || '').trim(),
    scadenza_consegna: (document.getElementById('ordLavScadenza')?.value || '').trim(),
  };
  if (!payload.cliente_canale || !payload.prodotto || !payload.formato_confezione || !payload.quantita || !payload.scadenza_consegna) {
    alert('Compila tutti i campi obbligatori.');
    return;
  }
  const btn = document.getElementById('ordLavSubmitBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Invio...'; }
  try {
    const resp = await fetch('/api/ordini-lavorazione', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (data && data.ok) {
      document.getElementById('nuovoOrdineLavModal').style.display = 'none';
      if (typeof showToast === 'function') {
        showToast(`✅ Ordine ${data.ordine.id_ordine} creato! Notificati ${data.notified_responsabili || 0} Responsabili Linea.`);
      }
      await fetchOrdiniLavorazioneDB(true);
    } else {
      alert((data && data.error) || 'Errore creazione ordine.');
    }
  } catch (e) {
    console.error('Errore creazione ordine lavorazione:', e);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '📨 Crea e Notifica Linea'; }
  }
}
window.submitNuovoOrdineLavModal = submitNuovoOrdineLavModal;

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

    cont.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div style="font-size:13px; font-weight:800; color:#34D399;">
          📋 Ordini di Lavorazione Live (Telegram &amp; Gestionale) — ${dbOrdini.length} ${dbOrdini.length === 1 ? 'ordine' : 'ordini'}
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" onclick="fetchOrdiniLavorazioneDB(true)" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.16); color:#CBD5E1; font-weight:750; font-size:12px; padding:8px 12px; border-radius:9px; cursor:pointer;">🔄 Aggiorna</button>
          <button type="button" onclick="openNuovoOrdineLavModal()" style="background:linear-gradient(135deg,#059669,#10B981); border:1px solid rgba(52,211,153,0.6); color:white; font-weight:800; font-size:12.5px; padding:8px 15px; border-radius:9px; cursor:pointer; box-shadow:0 4px 12px rgba(16,185,129,0.3);">➕ Nuovo Ordine di Lavorazione</button>
        </div>
      </div>

      <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.32); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35); margin-bottom:20px;">
        <table style="width:100%; border-collapse:collapse; min-width:740px; text-align:left;">
          <thead>
            <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
              <th style="${thStyle}">ID &amp; Scadenza</th>
              <th style="${thStyle}">Cliente / Canale</th>
              <th style="${thStyle}">Prodotto &amp; Formato</th>
              <th style="${thStyle}">Quantità</th>
              <th style="${thStyle}">Stato &amp; Responsabile</th>
            </tr>
          </thead>
          <tbody>
            ${dbOrdini.length === 0 ? `
              <tr>
                <td colspan="5" style="padding:26px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                  Nessun ordine di lavorazione presente. Usa <strong>➕ Nuovo Ordine di Lavorazione</strong> oppure <code>/nuovo_ordine</code> su Telegram.
                </td>
              </tr>
            ` : dbOrdini.map(o => `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                <td style="padding:12px 16px; white-space:nowrap;">
                  <div style="font-size:13px; font-weight:850; color:#34D399;">${_escapeMagHtml(o.id_ordine)}</div>
                  <div style="font-size:11px; color:#94A3B8; margin-top:2px;">⏰ ${_escapeMagHtml(o.scadenza_consegna || '—')}</div>
                </td>
                <td style="padding:12px 16px; font-size:13.5px; font-weight:750; color:#F8FAFC;">
                  ${_escapeMagHtml(o.cliente_canale || '—')}
                </td>
                <td style="padding:12px 16px;">
                  <div style="font-size:13.5px; font-weight:800; color:#F8FAFC;">${_escapeMagHtml(o.prodotto || '—')}</div>
                  <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">📦 ${_escapeMagHtml(o.formato_confezione || '—')}</div>
                </td>
                <td style="padding:12px 16px; font-size:13.5px; font-weight:850; color:#34D399; white-space:nowrap;">
                  ${_escapeMagHtml(o.quantita || '—')}
                </td>
                <td style="padding:12px 16px;">
                  <div>${_renderOrdiniLavStatoBadge(o.stato)}</div>
                  ${o.responsabile_nome ? `<div style="font-size:11px; color:#CBD5E1; margin-top:4px;">👷 ${_escapeMagHtml(o.responsabile_nome)}</div>` : ''}
                  ${o.note_problema ? `<div style="font-size:11px; color:#FCA5A5; margin-top:3px;">⚠️ ${_escapeMagHtml(o.note_problema)}</div>` : ''}
                  ${o.pedane_o_lotto ? `<div style="font-size:11px; color:#6EE7B7; margin-top:3px;">🪵 ${_escapeMagHtml(o.pedane_o_lotto)}</div>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.25); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35);">
        <table style="width:100%; border-collapse:collapse; min-width:1020px; text-align:left; font-variant-numeric:tabular-nums;">
          <thead>
            <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
              <th style="${thStyle}">Prodotto</th>
              <th style="${thStyle}">Cliente</th>
              <th style="${thStyle}">Dettaglio ordine</th>
              <th style="${thStyle} text-align:center;">Confezionato (Quintali)</th>
              <th style="${thStyle} text-align:center;">Tipo di confezione</th>
              <th style="${thStyle} text-align:center;">Tipo di trasporto</th>
              <th style="${thStyle} text-align:right;">Stato</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows.length === 0 ? `
              <tr>
                <td colspan="7" style="padding:32px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                  Nessun prodotto in raccolta configurato.
                </td>
              </tr>
            ` : tableRows.map(r => {
              const hasQty = r.pesoKg > 0 || r.id !== null;
              const baseBg = hasQty ? 'rgba(52,211,153,0.04)' : 'transparent';
              const st = r.stato ? _getSpedStatusMeta(r.stato) : null;
              return `
                <tr onclick="openSpedizioniRegister('${_escSped(r.prodotto)}')"
                  style="cursor:pointer; border-bottom:1px solid rgba(255,255,255,0.06); background:${baseBg}; transition:background 0.18s ease;"
                  onmouseenter="this.style.background='rgba(52,211,153,0.10)';"
                  onmouseleave="this.style.background='${baseBg}';">
                  <td style="padding:13px 16px; white-space:nowrap;">
                    <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                      <div style="width:34px; height:34px; flex-shrink:0; border-radius:10px; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.4); display:flex; align-items:center; justify-content:center; font-size:18px;">
                        ${_escSped(r.icon)}
                      </div>
                      <span style="font-size:15px; font-weight:850; color:#F8FAFC;">${_escSped(r.prodotto)}</span>
                    </div>
                  </td>
                  <td style="padding:13px 16px;">
                    <div style="font-size:13.5px; font-weight:750; color:${r.cliente === '—' ? '#64748B' : '#E2E8F0'};">${_escSped(r.cliente)}</div>
                    ${r.provenienza && r.provenienza !== '—' ? `<div style="font-size:11px; color:#94A3B8; margin-top:2px;">Da: <strong style="color:#CBD5E1;">${_escSped(r.provenienza)}</strong></div>` : ''}
                  </td>
                  <td style="padding:13px 16px; font-size:13px; color:${r.dettaglioOrdine === '—' ? '#64748B' : '#CBD5E1'}; max-width:260px;">
                    ${_escSped(r.dettaglioOrdine)}
                  </td>
                  <td style="padding:13px 16px; text-align:center; white-space:nowrap;">
                    ${r.pesoKg > 0
                      ? `<span style="font-size:16px; font-weight:900; color:#34D399;">${_fmtSpedQli(r.pesoKg)}</span> <span style="font-size:11.5px; color:#94A3B8; font-weight:600;">(${Math.round(r.pesoKg).toLocaleString('it-IT')} kg)</span>${r.raccoltoNecessarioKg > 0 ? `<div style="font-size:11px; color:#FBBF24; font-weight:750; margin-top:2px;">Raccolto nec.: ${_fmtSpedQli(r.raccoltoNecessarioKg)}</div>` : ''}`
                      : `<span style="font-size:14px; font-weight:800; color:#64748B;">0,00 Q.li</span>`}
                  </td>
                  <td style="padding:13px 16px; text-align:center; font-size:13.5px; color:#CBD5E1; font-weight:700; white-space:nowrap;">
                    ${_escSped(r.tipoConfezione)}
                  </td>
                  <td style="padding:13px 16px; text-align:center; font-size:13.5px; font-weight:700; color:${r.tipoTrasporto === '—' ? '#64748B' : '#CBD5E1'}; white-space:nowrap;">
                    ${_escSped(r.tipoTrasporto)}
                  </td>
                  <td style="padding:13px 16px; text-align:right; white-space:nowrap;">
                    ${st
                      ? `<span style="display:inline-flex; align-items:center; gap:5px; font-size:11.5px; font-weight:800; color:${st.color}; background:${st.bg}; border:1px solid ${st.border}; padding:4px 10px; border-radius:999px;">${st.icon} ${st.label}</span>`
                      : `<span style="font-size:13px; font-weight:700; color:#64748B;">—</span>`}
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
          <div style="font-size:13.5px; font-weight:850; color:#F8FAFC; margin-bottom:10px;">➕ Registra nuovo ordine (da Ragioniere o Titolare)</div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:10px;">
            <div>
              <label style="${fLbl}">Provenienza *</label>
              <select id="spedNewProvenienza" style="${fIn}">
                <option value="Titolare">👤 Titolare</option>
                <option value="Ragioniere">🧾 Ragioniere</option>
              </select>
            </div>
            <div>
              <label style="${fLbl}">Prodotto *</label>
              ${sortedCrops.length > 0 ? `
                <select id="spedNewProdotto" style="${fIn}">
                  ${sortedCrops.map(c => `<option value="${_escSped(c.name || c.id)}" ${(prodFilter && String(c.name || '').toLowerCase() === String(prodFilter).toLowerCase()) ? 'selected' : ''}>${_escSped((c.icon || '') + ' ' + (c.name || c.id))}</option>`).join('')}
                </select>
              ` : `<input id="spedNewProdotto" type="text" value="${_escSped(prodFilter || '')}" placeholder="Es. Pomodorini" style="${fIn}" />`}
            </div>
            <div>
              <label style="${fLbl}">Cliente *</label>
              <input id="spedNewCliente" type="text" placeholder="Es. Ortofrutta Centrale Srl" style="${fIn}" />
            </div>
            <div>
              <label style="${fLbl}">Dettaglio ordine</label>
              <input id="spedNewDettaglio" type="text" placeholder="Es. 60 Cassette • DDT #145" style="${fIn}" />
            </div>
            <div>
              <label style="${fLbl}">Tipo di confezione</label>
              <select id="spedNewConfezione" onchange="onSpedNewOrderCalcChange()" style="${fIn}">
                ${PACKAGING_PRESET_OPTIONS_HTML}
              </select>
            </div>
            <div>
              <label style="${fLbl}">N° Confezioni</label>
              <input id="spedNewNumConf" type="number" min="0" step="1" placeholder="Es. 60" oninput="onSpedNewOrderCalcChange()" style="${fIn}" />
            </div>
            <div>
              <label style="${fLbl}">Confezionato (Quintali)</label>
              <input id="spedNewQli" type="number" min="0" step="0.05" placeholder="Auto da confezioni" oninput="onSpedNewOrderQliManual()" style="${fIn}" />
            </div>
            <div>
              <label style="${fLbl}">Tipo di trasporto</label>
              <input id="spedNewTrasporto" type="text" placeholder="Es. Pedana in EPAL, Furgone Frigo" style="${fIn}" />
            </div>
            <div>
              <label style="${fLbl}">Data consegna</label>
              <input id="spedNewData" type="date" value="${new Date().toISOString().slice(0, 10)}" style="${fIn}" />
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
              <th style="${thStyle}">Prodotto &amp; Cliente</th>
              <th style="${thStyle}">Dettaglio ordine</th>
              <th style="${thStyle} text-align:center;">Confezionato &amp; Confezione</th>
              <th style="${thStyle}">Tipo di trasporto</th>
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
              return `
                <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                  <td style="padding:12px 14px;">
                    <div style="font-weight:850; color:#F8FAFC; font-size:13.5px;">${_escSped(r.icon)} ${_escSped(r.prodotto)}</div>
                    <div style="font-size:12px; color:#94A3B8; margin-top:2px;">${_escSped(r.cliente)} • <strong style="color:#CBD5E1;">${_escSped(r.provenienza)}</strong></div>
                  </td>
                  <td style="padding:12px 14px; color:#CBD5E1; max-width:240px;">
                    ${_escSped(r.dettaglioOrdine)}
                  </td>
                  <td style="padding:12px 14px; text-align:center;">
                    <div style="font-weight:900; color:#34D399; font-size:13.5px;">${_fmtSpedQli(r.pesoKg)}</div>
                    <div style="font-size:11.5px; color:#94A3B8;">${_escSped(r.tipoConfezione)}</div>
                    ${r.raccoltoNecessarioKg > 0 ? `<div style="font-size:11px; color:#FBBF24; font-weight:750; margin-top:2px;">Raccolto nec.: ${_fmtSpedQli(r.raccoltoNecessarioKg)}</div>` : ''}
                  </td>
                  <td style="padding:12px 14px; color:#CBD5E1; font-weight:750;">
                    ${_escSped(r.tipoTrasporto)}
                  </td>
                  <td style="padding:12px 14px; min-width:190px;">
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

function applyTrucksUI() {
  renderSpedizioniPanel();
}
window.applyTrucksUI = applyTrucksUI;

