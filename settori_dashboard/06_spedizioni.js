/**
 * AiGrario — Dashboard Titolare
 * Modulo: 06_spedizioni.js
 * Settore: 🧾 Ordini (sector-spedizioni)
 * Descrizione: Tabella riepilogativa degli ordini provenienti dal Ragioniere o dal Titolare
 *              (Prodotto, Cliente, Provenienza, Dettaglio ordine, Confezionato in Quintali,
 *              Tipo di confezione, Tipo di trasporto, Stato) e pannello dedicato al Registro
 *              dell'Avanzamento delle Preparazioni.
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
  const crops = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const p = String(prodName || '').toLowerCase().trim();
  if (!p) return '📦';
  const found = crops.find(c => {
    const n = String(c.name || c.id || '').toLowerCase().trim();
    return n && (n === p || p.includes(n) || n.includes(p));
  });
  return (found && found.icon) ? found.icon : '📦';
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

function renderSpedizioniPanel() {
  const cont = document.getElementById('spedizioniMainContainer');
  if (!cont) return;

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

    const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
    const sortedCrops = [...cropList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));

    const tableRows = rows.length > 0 ? rows : sortedCrops.map(c => ({
      id: null,
      prodotto: c.name || c.id,
      icon: c.icon || '🌱',
      cliente: '—',
      provenienza: '—',
      dettaglioOrdine: '—',
      pesoKg: 0,
      tipoConfezione: c.saleContainer || c.harvestContainer || 'Confezione',
      tipoTrasporto: '—',
      stato: null
    }));

    cont.innerHTML = `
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
                  Nessun prodotto configurato in azienda.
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

  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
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

// =========================================================================
// SETUP AZIENDA: TIPOLOGIE DI CONFEZIONAMENTO & CALCOLO RACCOLTO NECESSARIO
// =========================================================================

function _getPackagingTypesList() {
  if (!Array.isArray(window.packagingTypesConfig)) {
    window.packagingTypesConfig = [];
  }
  return window.packagingTypesConfig;
}

function _findPackagingType(prodotto, tipoConfezione) {
  const list = _getPackagingTypesList();
  const p = String(prodotto || '').toLowerCase().trim();
  const t = String(tipoConfezione || '').toLowerCase().trim();
  if (!t) return null;
  let match = list.find(item =>
    String(item.nome || '').toLowerCase().trim() === t &&
    (String(item.prodotto || '').toLowerCase().trim() === p || String(item.prodotto || '').toLowerCase().trim() === 'tutti i prodotti')
  );
  if (!match) {
    match = list.find(item => String(item.nome || '').toLowerCase().trim() === t);
  }
  return match || null;
}

function _calcRaccoltoNecessarioKg(prodotto, tipoConfezione, pesoNettoKg) {
  const netto = Number(pesoNettoKg) || 0;
  if (netto <= 0) return 0;
  const cfg = _findPackagingType(prodotto, tipoConfezione);
  const scartoPct = cfg ? Math.min(80, Math.max(0, Number(cfg.scartoPct) || 0)) : 0;
  if (scartoPct <= 0) return Number(netto.toFixed(2));
  return Number((netto / (1 - scartoPct / 100)).toFixed(2));
}
window._calcRaccoltoNecessarioKg = _calcRaccoltoNecessarioKg;

function _updateSpedCalcPreview(pesoNettoKg, raccoltoNecKg, cfg) {
  const box = document.getElementById('spedNewCalcPreview');
  if (!box) return;
  if (pesoNettoKg <= 0) {
    box.style.display = 'none';
    return;
  }
  const scartoTxt = cfg && Number(cfg.scartoPct) > 0 ? ` (scarto medio ${cfg.scartoPct}%)` : '';
  box.style.display = 'block';
  box.innerHTML = `⚖️ Calcolo automatico lavorazione: per <strong>${_fmtSpedQli(pesoNettoKg)}</strong> (${Math.round(pesoNettoKg)} kg) confezionati servono <strong>${_fmtSpedQli(raccoltoNecKg)}</strong> (${Math.round(raccoltoNecKg)} kg) di prodotto dal raccolto${scartoTxt}.`;
}

function onSpedNewOrderCalcChange() {
  const prodEl = document.getElementById('spedNewProdotto');
  const confEl = document.getElementById('spedNewConfezione');
  const numEl = document.getElementById('spedNewNumConf');
  const qliEl = document.getElementById('spedNewQli');
  const prodotto = prodEl ? prodEl.value : '';
  const tipoConf = confEl ? confEl.value : '';
  const numConf = parseFloat((numEl ? numEl.value : '0').replace(',', '.')) || 0;
  const cfg = _findPackagingType(prodotto, tipoConf);

  if (cfg && numConf > 0 && qliEl) {
    const pesoNettoKg = numConf * (Number(cfg.pesoNettoKg) || 0);
    qliEl.value = (pesoNettoKg / 100).toFixed(2);
    const raccKg = _calcRaccoltoNecessarioKg(prodotto, tipoConf, pesoNettoKg);
    _updateSpedCalcPreview(pesoNettoKg, raccKg, cfg);
  } else {
    onSpedNewOrderQliManual();
  }
}
window.onSpedNewOrderCalcChange = onSpedNewOrderCalcChange;

function onSpedNewOrderQliManual() {
  const prodEl = document.getElementById('spedNewProdotto');
  const confEl = document.getElementById('spedNewConfezione');
  const qliEl = document.getElementById('spedNewQli');
  const prodotto = prodEl ? prodEl.value : '';
  const tipoConf = confEl ? confEl.value : '';
  const qli = parseFloat((qliEl ? qliEl.value : '0').replace(',', '.')) || 0;
  const pesoNettoKg = qli * 100;
  const cfg = _findPackagingType(prodotto, tipoConf);
  const raccKg = _calcRaccoltoNecessarioKg(prodotto, tipoConf, pesoNettoKg);
  _updateSpedCalcPreview(pesoNettoKg, raccKg, cfg);
}
window.onSpedNewOrderQliManual = onSpedNewOrderQliManual;

function updateConfezionamentoSetupBadge() {
  const badge = document.getElementById('setupBadge_confezionamento');
  if (!badge) return;
  const n = _getPackagingTypesList().length;
  badge.textContent = `${n} ${n === 1 ? 'tipologia' : 'tipologie'}`;
}
window.updateConfezionamentoSetupBadge = updateConfezionamentoSetupBadge;

function addPackagingTypeConfig() {
  const g = (id) => {
    const el = document.getElementById(id);
    return el ? String(el.value || '').trim() : '';
  };
  const prodotto = g('pkgNewProdotto') || 'Tutti i prodotti';
  const nome = g('pkgNewNome');
  const pesoNettoKg = parseFloat(g('pkgNewPesoNetto').replace(',', '.')) || 0;

  if (!nome || pesoNettoKg <= 0) {
    if (typeof showToast === 'function') showToast('Inserisci il nome della confezione e il peso netto (kg).');
    return;
  }

  const list = _getPackagingTypesList();
  list.push({
    id: 'pkg_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    prodotto,
    nome,
    pesoNettoKg: Number(pesoNettoKg.toFixed(2)),
    scartoPct: 0
  });

  renderConfezionamentoSetupSection();
  updateConfezionamentoSetupBadge();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast(`Tipologia "${nome}" salvata!`);
}
window.addPackagingTypeConfig = addPackagingTypeConfig;

function deletePackagingTypeConfig(pkgId) {
  window.packagingTypesConfig = _getPackagingTypesList().filter(p => p && p.id !== pkgId);
  renderConfezionamentoSetupSection();
  updateConfezionamentoSetupBadge();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast('Tipologia di confezionamento rimossa.');
}
window.deletePackagingTypeConfig = deletePackagingTypeConfig;

const PACKAGING_PRESET_OPTIONS_HTML = `
  <optgroup label="Cartone">
    <option value="Cartone — Poliform">Cartone — Poliform</option>
    <option value="Cartone — Vaschetta PE">Cartone — Vaschetta PE</option>
    <option value="Cartone — Busta PE">Cartone — Busta PE</option>
  </optgroup>
  <option value="Cassa">Cassa</option>
  <option value="Bins/Cassone">Bins/Cassone</option>
`;

function renderConfezionamentoSetupSection() {
  const cont = document.getElementById('confezionamentoSetupContainer');
  if (!cont) return;
  updateConfezionamentoSetupBadge();

  const list = _getPackagingTypesList();
  const cropList = _getProdottiRaccoltoList();
  const sortedCrops = [...cropList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));

  const fLbl = 'display:block; font-size:11px; font-weight:800; color:#94A3B8; margin-bottom:4px; text-transform:uppercase; letter-spacing:0.4px;';
  const fIn = 'width:100%; background:#07130D; border:1px solid rgba(52,211,153,0.35); color:#F8FAFC; border-radius:8px; padding:8px 10px; font-size:12.5px; font-weight:600; box-sizing:border-box;';
  const thStyle = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:13px 16px; white-space:nowrap;';

  cont.innerHTML = `
    <div style="background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.35); border-radius:14px; padding:16px 18px; margin-bottom:16px; box-shadow:0 6px 20px rgba(0,0,0,0.3);">
      <div style="font-size:14px; font-weight:850; color:#F8FAFC; margin-bottom:12px;">➕ Aggiungi Tipologia di Confezionamento</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:10px; align-items:end;">
        <div>
          <label style="${fLbl}">Prodotto</label>
          <select id="pkgNewProdotto" style="${fIn}">
            <option value="Tutti i prodotti">🌱 Tutti i prodotti</option>
            ${sortedCrops.map(c => `<option value="${_escSped(c.name || c.id)}">${_escSped((c.icon || '') + ' ' + (c.name || c.id))}</option>`).join('')}
          </select>
        </div>
        <div>
          <label style="${fLbl}">Tipologia Confezione *</label>
          <select id="pkgNewNome" style="${fIn}">
            ${PACKAGING_PRESET_OPTIONS_HTML}
          </select>
        </div>
        <div>
          <label style="${fLbl}">Peso Netto / Confezione (kg) *</label>
          <input id="pkgNewPesoNetto" type="number" min="0.1" step="0.1" placeholder="Es. 5.0" style="${fIn}" />
        </div>
        <div>
          <button type="button" onclick="addPackagingTypeConfig()"
            style="width:100%; background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:9px 14px; border-radius:8px; font-size:12.5px; font-weight:900; cursor:pointer;">
            ✓ Aggiungi Tipologia
          </button>
        </div>
      </div>
    </div>

    <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.25); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35);">
      <table style="width:100%; border-collapse:collapse; min-width:760px; text-align:left; font-variant-numeric:tabular-nums;">
        <thead>
          <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
            <th style="${thStyle}">Prodotto</th>
            <th style="${thStyle}">Tipologia di Confezionamento</th>
            <th style="${thStyle} text-align:center;">Peso Netto / Conf.</th>
            <th style="${thStyle} text-align:center;">Raccolto Necessario / Conf.</th>
            <th style="${thStyle} text-align:right;">Azioni</th>
          </tr>
        </thead>
        <tbody>
          ${list.length === 0 ? `
            <tr>
              <td colspan="5" style="padding:32px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                Nessuna tipologia di confezionamento configurata. Aggiungi la prima tipologia qui sopra per attivare il calcolo automatico del raccolto necessario negli Ordini.
              </td>
            </tr>
          ` : list.map(p => {
            const raccPerConf = p.scartoPct > 0 ? (p.pesoNettoKg / (1 - p.scartoPct / 100)) : p.pesoNettoKg;
            return `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                <td style="padding:13px 16px; font-weight:800; color:#F8FAFC;">${_escSped(_getSpedCropIcon(p.prodotto))} ${_escSped(p.prodotto)}</td>
                <td style="padding:13px 16px; font-weight:800; color:#34D399;">${_escSped(p.nome)}</td>
                <td style="padding:13px 16px; text-align:center; font-weight:850; color:#E2E8F0;">${Number(p.pesoNettoKg).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} kg</td>
                <td style="padding:13px 16px; text-align:center; font-weight:900; color:#FBBF24;">${raccPerConf.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg</td>
                <td style="padding:13px 16px; text-align:right;">
                  <button type="button" onclick="deletePackagingTypeConfig('${_escSped(p.id)}')" title="Elimina"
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
window.renderConfezionamentoSetupSection = renderConfezionamentoSetupSection;

// =========================================================================
// SETUP AZIENDA: PRODOTTI DESTINATI AL RACCOLTO (CON POP-UP ORTAGGI / FRUTTA)
// =========================================================================

const PRODOTTI_RACCOLTO_CATALOG = {
  ortaggi: [
    { icon: '🍅', name: 'Pomodoro' },
    { icon: '🍅', name: 'Pomodoro Datterino' },
    { icon: '🍅', name: 'Pomodoro Ciliegino' },
    { icon: '🍅', name: 'Pomodoro San Marzano' },
    { icon: '🍅', name: 'Pomodoro Cuore di Bue' },
    { icon: '🥬', name: 'Finocchi' },
    { icon: '🥬', name: 'Lattuga' },
    { icon: '🥬', name: 'Rucola' },
    { icon: '🥬', name: 'Spinaci' },
    { icon: '🥬', name: 'Cavolfiore' },
    { icon: '🥦', name: 'Broccoli' },
    { icon: '🍆', name: 'Melanzane' },
    { icon: '🫑', name: 'Peperoni' },
    { icon: '🌶️', name: 'Peperoncini' },
    { icon: '🥒', name: 'Zucchine' },
    { icon: '🥒', name: 'Cetrioli' },
    { icon: '🥕', name: 'Carote' },
    { icon: '🧅', name: 'Cipolle' },
    { icon: '🧄', name: 'Aglio' },
    { icon: '🥔', name: 'Patate' },
    { icon: '🫛', name: 'Piselli' },
    { icon: '🫛', name: 'Fagiolini' },
    { icon: '🫛', name: 'Fave' },
    { icon: '🌽', name: 'Mais Dolce' },
    { icon: '🎃', name: 'Zucca' },
    { icon: '🌿', name: 'Carciofi' },
    { icon: '🌿', name: 'Sedano' },
    { icon: '🌿', name: 'Asparagi' },
    { icon: '🥗', name: 'Scarola / Cicoria' }
  ],
  frutta: [
    { icon: '🍓', name: 'Fragole' },
    { icon: '🍉', name: 'Anguria' },
    { icon: '🍈', name: 'Melone Retato' },
    { icon: '🍈', name: 'Melone Giallo' },
    { icon: '🍑', name: 'Pesche' },
    { icon: '🍑', name: 'Nettarine' },
    { icon: '🍑', name: 'Albicocche' },
    { icon: '🍒', name: 'Ciliegie' },
    { icon: '🍇', name: 'Uva da Tavola' },
    { icon: '🍊', name: 'Arance' },
    { icon: '🍊', name: 'Clementine' },
    { icon: '🍋', name: 'Limoni' },
    { icon: '🍐', name: 'Pere' },
    { icon: '🍎', name: 'Mele' },
    { icon: '🥝', name: 'Kiwi' },
    { icon: '🫐', name: 'Mirtilli' },
    { icon: '🫐', name: 'More' },
    { icon: '🍓', name: 'Lamponi' },
    { icon: '🫒', name: 'Olive' },
    { icon: '🌰', name: 'Castagne' },
    { icon: '🥭', name: 'Fichi' }
  ]
};

window._prodRaccPickerTab = window._prodRaccPickerTab || 'ortaggi';

function _getProdottiRaccoltoList() {
  if (!Array.isArray(window.prodottiRaccoltoConfig)) {
    window.prodottiRaccoltoConfig = [];
  }
  return window.prodottiRaccoltoConfig;
}

function updateProdottiRaccoltoSetupBadge() {
  const badge = document.getElementById('setupBadge_prodotti_raccolto');
  if (!badge) return;
  const n = _getProdottiRaccoltoList().length;
  badge.textContent = `${n} ${n === 1 ? 'prodotto' : 'prodotti'}`;
}
window.updateProdottiRaccoltoSetupBadge = updateProdottiRaccoltoSetupBadge;

function openProdottiRaccoltoPickerModal() {
  let overlay = document.getElementById('prodottiRaccoltoPickerOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'prodottiRaccoltoPickerOverlay';
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.72); backdrop-filter:blur(4px); z-index:9999; display:flex; align-items:center; justify-content:center; padding:16px;';
    overlay.onclick = (e) => { if (e.target === overlay) closeProdottiRaccoltoPickerModal(); };
    document.body.appendChild(overlay);
  }
  overlay.style.display = 'flex';
  _renderProdottiRaccoltoPickerModalContent();
}
window.openProdottiRaccoltoPickerModal = openProdottiRaccoltoPickerModal;

function closeProdottiRaccoltoPickerModal() {
  const overlay = document.getElementById('prodottiRaccoltoPickerOverlay');
  if (overlay) overlay.style.display = 'none';
}
window.closeProdottiRaccoltoPickerModal = closeProdottiRaccoltoPickerModal;

function setProdottiRaccoltoPickerTab(tab) {
  window._prodRaccPickerTab = (tab === 'frutta') ? 'frutta' : 'ortaggi';
  _renderProdottiRaccoltoPickerModalContent();
}
window.setProdottiRaccoltoPickerTab = setProdottiRaccoltoPickerTab;

function _confirmAndCascadeDeleteProdottoRaccolto(targetName) {
  const key = String(targetName || '').trim().toLowerCase();
  const fieldsArr = (typeof farmFields !== 'undefined' && Array.isArray(farmFields)) ? farmFields : [];
  const linkedFields = fieldsArr.filter(ff => String((ff && ff.raccoltoDestinato) || '').trim().toLowerCase() === key);

  const setup = (typeof getMagazzinoSetupObj === 'function') ? getMagazzinoSetupObj() : null;
  const tareRows = (setup && Array.isArray(setup.tareRighe)) ? setup.tareRighe : [];
  const linkedTare = tareRows.filter(r => String((r && r.prodotto) || '').trim().toLowerCase() === key);

  const details = [];
  if (linkedFields.length > 0) {
    details.push(`• la destinazione del raccolto nei campi: ${linkedFields.map(f => f.name).join(', ')}`);
  }
  if (linkedTare.length > 0) {
    details.push(`• ${linkedTare.length} ${linkedTare.length === 1 ? 'configurazione di pesi e mezzi di trasporto' : 'configurazioni di pesi e mezzi di trasporto'} in Setup Pesi & Tare`);
  }

  const msg = details.length > 0
    ? `Eliminare "${targetName}" dai Prodotti in Raccolta?\n\nAttenzione: verranno eliminati anche:\n${details.join('\n')}\n\nVuoi procedere?`
    : `Eliminare "${targetName}" dai Prodotti in Raccolta?`;

  if (!window.confirm(msg)) return false;

  // 1. Rimuovi dai Prodotti in Raccolta
  window.prodottiRaccoltoConfig = _getProdottiRaccoltoList().filter(
    c => String((c && c.name) || '').trim().toLowerCase() !== key
  );

  // 2. Rimuovi la destinazione del raccolto dai campi collegati
  linkedFields.forEach(ff => { ff.raccoltoDestinato = ''; });

  // 3. Rimuovi i pesi relativi ai mezzi di trasporto collegati
  if (setup && Array.isArray(setup.tareRighe)) {
    setup.tareRighe = setup.tareRighe.filter(
      r => String((r && r.prodotto) || '').trim().toLowerCase() !== key
    );
  }

  if (typeof saveHarvests === 'function') saveHarvests();
  renderProdottiRaccoltoSetupSection();
  updateProdottiRaccoltoSetupBadge();
  if (typeof renderFarmFieldsSection === 'function') renderFarmFieldsSection();
  if (typeof renderFieldSimulatorSection === 'function') renderFieldSimulatorSection();
  if (typeof renderMagazzinoSetupPanel === 'function') renderMagazzinoSetupPanel();
  if (typeof renderPlantingSection === 'function') renderPlantingSection();
  if (typeof showToast === 'function') showToast(`"${targetName}" eliminato insieme ai collegamenti nei campi e nei pesi trasporto.`);
  return true;
}

function selectProdottoRaccoltoFromCatalog(name, icon) {
  const list = _getProdottiRaccoltoList();
  const existingIdx = list.findIndex(c => String(c.name || '').toLowerCase().trim() === String(name || '').toLowerCase().trim());
  if (existingIdx !== -1) {
    const ok = _confirmAndCascadeDeleteProdottoRaccolto(name);
    if (ok) _renderProdottiRaccoltoPickerModalContent();
    return;
  }
  list.push({
    id: 'pr_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    name,
    icon: icon || '🌱'
  });
  if (typeof showToast === 'function') showToast(`"${name}" aggiunto ai prodotti in raccolta!`);
  if (typeof saveHarvests === 'function') saveHarvests();
  renderProdottiRaccoltoSetupSection();
  updateProdottiRaccoltoSetupBadge();
  _renderProdottiRaccoltoPickerModalContent();
}
window.selectProdottoRaccoltoFromCatalog = selectProdottoRaccoltoFromCatalog;

function _renderProdottiRaccoltoPickerModalContent() {
  const overlay = document.getElementById('prodottiRaccoltoPickerOverlay');
  if (!overlay) return;

  const activeTab = window._prodRaccPickerTab || 'ortaggi';
  const items = [...(PRODOTTI_RACCOLTO_CATALOG[activeTab] || [])].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' })
  );
  const selectedNames = new Set(_getProdottiRaccoltoList().map(c => String(c.name || '').toLowerCase().trim()));

  const tabBtn = (key, label) => {
    const isAct = activeTab === key;
    return `<button type="button" onclick="setProdottiRaccoltoPickerTab('${key}')"
      style="flex:1; padding:10px 14px; border-radius:10px; font-size:13.5px; font-weight:850; cursor:pointer; border:1.5px solid ${isAct ? 'rgba(52,211,153,0.65)' : 'rgba(255,255,255,0.12)'}; background:${isAct ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.04)'}; color:${isAct ? '#34D399' : '#CBD5E1'}; transition:all 0.15s;">
      ${label}
    </button>`;
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:740px; max-height:85vh; display:flex; flex-direction:column; background:linear-gradient(145deg, #091B12 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.45); border-radius:16px; box-shadow:0 20px 50px rgba(0,0,0,0.6); overflow:hidden;">
      <div style="display:flex; justify-content:space-between; align-items:center; padding:16px 20px; border-bottom:1px solid rgba(52,211,153,0.22);">
        <div>
          <div style="font-size:16px; font-weight:900; color:#F8FAFC;">🌱 Seleziona Prodotti da Raccolta</div>
          <div style="font-size:12px; color:#94A3B8; margin-top:2px;">Clicca sui prodotti per aggiungerli o rimuoverli dalla tabella aziendale.</div>
        </div>
        <button type="button" onclick="closeProdottiRaccoltoPickerModal()"
          style="width:34px; height:34px; border-radius:9px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); color:#E2E8F0; font-size:16px; font-weight:800; cursor:pointer;">✕</button>
      </div>

      <div style="display:flex; gap:10px; padding:14px 20px 10px;">
        ${tabBtn('ortaggi', '🥬 Ortaggi')}
        ${tabBtn('frutta', '🍓 Frutta')}
      </div>

      <div style="padding:10px 20px 20px; overflow-y:auto; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px;">
        ${items.map(it => {
          const isSel = selectedNames.has(it.name.toLowerCase());
          return `
            <button type="button" onclick="selectProdottoRaccoltoFromCatalog('${_escSped(it.name)}', '${_escSped(it.icon)}')"
              style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:11px 12px; border-radius:11px; text-align:left; cursor:pointer; border:1.5px solid ${isSel ? 'rgba(52,211,153,0.75)' : 'rgba(255,255,255,0.10)'}; background:${isSel ? 'rgba(16,185,129,0.20)' : 'rgba(255,255,255,0.03)'}; color:#F8FAFC; transition:all 0.15s;">
              <span style="display:flex; align-items:center; gap:8px; min-width:0;">
                <span style="font-size:20px; flex-shrink:0;">${_escSped(it.icon)}</span>
                <span style="font-size:13px; font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${_escSped(it.name)}</span>
              </span>
              ${isSel ? '<span style="font-size:12px; font-weight:900; color:#34D399; flex-shrink:0;">✓</span>' : '<span style="font-size:12px; color:#64748B; flex-shrink:0;">+</span>'}
            </button>
          `;
        }).join('')}
      </div>

      <div style="padding:12px 20px; border-top:1px solid rgba(52,211,153,0.22); display:flex; justify-content:flex-end;">
        <button type="button" onclick="closeProdottiRaccoltoPickerModal()"
          style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:9px 20px; border-radius:9px; font-size:13px; font-weight:900; cursor:pointer;">
          ✓ Fine Selezione
        </button>
      </div>
    </div>
  `;
}

function deleteProdottoRaccoltoSetup(prodId) {
  const item = _getProdottiRaccoltoList().find(c => c && c.id === prodId);
  if (!item) return;
  _confirmAndCascadeDeleteProdottoRaccolto(item.name);
}
window.deleteProdottoRaccoltoSetup = deleteProdottoRaccoltoSetup;

function renderProdottiRaccoltoSetupSection() {
  const cont = document.getElementById('prodottiRaccoltoSetupContainer');
  if (!cont) return;
  updateProdottiRaccoltoSetupBadge();

  const list = [..._getProdottiRaccoltoList()].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' })
  );

  const thStyle = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:13px 16px; white-space:nowrap;';

  cont.innerHTML = `
    <div style="display:flex; justify-content:flex-end; align-items:center; margin-bottom:14px;">
      <button type="button" onclick="openProdottiRaccoltoPickerModal()"
        style="background:linear-gradient(135deg, #10B981, #059669); color:#042F2E; border:none; border-radius:10px; padding:10px 18px; font-size:13px; font-weight:900; cursor:pointer; display:inline-flex; align-items:center; gap:7px; box-shadow:0 4px 14px rgba(16,185,129,0.28);">
        <span>➕</span>
        <span>Aggiungi Prodotto</span>
      </button>
    </div>

    <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.25); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35);">
      <table style="width:100%; border-collapse:collapse; text-align:left;">
        <thead>
          <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
            <th style="${thStyle}">Nome del Prodotto</th>
            <th style="${thStyle} text-align:right;">Azioni</th>
          </tr>
        </thead>
        <tbody>
          ${list.length === 0 ? `
            <tr>
              <td colspan="2" style="padding:32px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                Nessun prodotto inserito. Clicca su <strong style="color:#34D399; cursor:pointer;" onclick="openProdottiRaccoltoPickerModal()">➕ Aggiungi Prodotto</strong> per selezionare ortaggi o frutta.
              </td>
            </tr>
          ` : list.map(c => `
            <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
              <td style="padding:13px 16px;">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="width:34px; height:34px; flex-shrink:0; border-radius:10px; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.4); display:flex; align-items:center; justify-content:center; font-size:18px;">
                    ${_escSped(c.icon || '🌱')}
                  </div>
                  <span style="font-size:15px; font-weight:850; color:#F8FAFC;">${_escSped(c.name)}</span>
                </div>
              </td>
              <td style="padding:13px 16px; text-align:right;">
                <button type="button" onclick="deleteProdottoRaccoltoSetup('${_escSped(c.id)}')" title="Elimina prodotto"
                  style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#F87171; border-radius:7px; padding:5px 9px; font-size:12px; font-weight:800; cursor:pointer;">🗑</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
window.renderProdottiRaccoltoSetupSection = renderProdottiRaccoltoSetupSection;
