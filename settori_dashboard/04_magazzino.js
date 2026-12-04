/**
 * AiGrario — Dashboard Titolare
 * Modulo: 04_magazzino.js
 * Settore: 📦 Magazzino (sector-magazzino)
 * Descrizione: Navigazione a 3 grandi badge:
 *              1) Pesate via Telegram
 *              2) Stoccaggio in Frigorifero
 *              3) Setup Pesi & Tare Trasporto a 3 livelli:
 *                 - Livello 1: Pedana in EPAL, Pedana Leggera, Bin
 *                 - Livello 2: Cassetta o Cartone (caricati su Pedana in EPAL o Pedana Leggera)
 *                 - Livello 3: Prodotto (peso netto prodotto e configurazione carico)
 */

window._activeMagazzinoSection = 'hub';
window._selectedMagPesateCropId = null;
window._selectedMagFrigoCell = 'ALL';
window._magazzinoPollTimer = null;
window._magImballiFilter = 'all';
window._magShowAddMezzoForm = false;
window._magShowAddImballoForm = false;
window._magLavFilter = 'all';
window._selectedMagLavSub = null;
window._magShowNewOrdineForm = false;

const DEFAULT_MAGAZZINO_SETUP = {
  mezziTrasporto: [
    {
      id: 'pedana_epal',
      categoria: 'pedana_epal',
      nome: 'Pedana in EPAL',
      icon: '🪵',
      pesoTaraKg: 25.0,
      supportaImballi: true,
      dimensioni: '80 × 120 cm',
      note: 'Bancale europeo standard certificato EPAL — ospita cassette o cartoni'
    },
    {
      id: 'pedana_leggera',
      categoria: 'pedana_leggera',
      nome: 'Pedana Leggera',
      icon: '📦',
      pesoTaraKg: 12.0,
      supportaImballi: true,
      dimensioni: '80 × 120 cm',
      note: 'Bancale leggero / a perdere in legno — ospita cassette o cartoni'
    },
    {
      id: 'bin',
      categoria: 'bin',
      nome: 'Bin (Cassone)',
      icon: '🧺',
      pesoTaraKg: 35.0,
      supportaImballi: false,
      dimensioni: '100 × 120 cm',
      note: 'Cassone plastico / bins agricolo — il prodotto va direttamente nel bin'
    }
  ],
  imballiPedana: [
    {
      id: 'cassetta_plastica',
      tipo: 'cassetta',
      nome: 'Cassetta Plastica (CPR / IFCO)',
      pesoTaraKg: 1.50,
      compatibileCon: ['pedana_epal', 'pedana_leggera'],
      colliPerPedanaDefault: 40,
      note: 'Cassetta plastica riutilizzabile standard 40×60'
    },
    {
      id: 'cassetta_legno',
      tipo: 'cassetta',
      nome: 'Cassetta Legno',
      pesoTaraKg: 0.90,
      compatibileCon: ['pedana_epal', 'pedana_leggera'],
      colliPerPedanaDefault: 48,
      note: 'Cassetta in legno 30×50'
    },
    {
      id: 'cartone_30x40',
      tipo: 'cartone',
      nome: 'Cartone 30×40 (Platoncino)',
      pesoTaraKg: 0.45,
      compatibileCon: ['pedana_epal', 'pedana_leggera'],
      colliPerPedanaDefault: 80,
      note: 'Cartone leggero per fragole / datterino / piccoli frutti'
    },
    {
      id: 'cartone_40x60',
      tipo: 'cartone',
      nome: 'Cartone 40×60',
      pesoTaraKg: 0.70,
      compatibileCon: ['pedana_epal', 'pedana_leggera'],
      colliPerPedanaDefault: 40,
      note: 'Cartone grande per ortaggi'
    }
  ],
  prodottiSetup: {
    fragole:            { mezzoId: 'pedana_epal',    imballoId: 'cartone_30x40',     colliPerMezzo: 80, pesoNettoPerColloKg: 2.0 },
    fragole_industria:  { mezzoId: 'bin',            imballoId: null,                colliPerMezzo: 1,  pesoNettoPerColloKg: 220.0 },
    datterino:          { mezzoId: 'pedana_epal',    imballoId: 'cassetta_plastica', colliPerMezzo: 60, pesoNettoPerColloKg: 5.0 },
    pomodoro_normale:   { mezzoId: 'pedana_epal',    imballoId: 'cassetta_plastica', colliPerMezzo: 32, pesoNettoPerColloKg: 18.0 },
    pomodoro_industria: { mezzoId: 'bin',            imballoId: null,                colliPerMezzo: 1,  pesoNettoPerColloKg: 300.0 },
    finocchi:           { mezzoId: 'bin',            imballoId: null,                colliPerMezzo: 1,  pesoNettoPerColloKg: 250.0 },
    fagiolini:          { mezzoId: 'pedana_leggera', imballoId: 'cassetta_plastica', colliPerMezzo: 48, pesoNettoPerColloKg: 5.0 },
    piselli:            { mezzoId: 'pedana_leggera', imballoId: 'cassetta_plastica', colliPerMezzo: 40, pesoNettoPerColloKg: 10.0 },
    melanzane:          { mezzoId: 'pedana_epal',    imballoId: 'cassetta_plastica', colliPerMezzo: 32, pesoNettoPerColloKg: 18.0 },
    zucchine:           { mezzoId: 'pedana_epal',    imballoId: 'cassetta_plastica', colliPerMezzo: 40, pesoNettoPerColloKg: 10.0 },
    peperoni:           { mezzoId: 'pedana_epal',    imballoId: 'cassetta_plastica', colliPerMezzo: 32, pesoNettoPerColloKg: 18.0 }
  }
};

function _cloneMagObj(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function _formatItNum(val, minDec = 1, maxDec = 2) {
  const n = Number(val);
  if (!isFinite(n)) return '0';
  return n.toLocaleString('it-IT', { minimumFractionDigits: minDec, maximumFractionDigits: maxDec });
}

function _ensureMagazzinoSetupIntegrity(raw) {
  const base = (raw && typeof raw === 'object') ? raw : _cloneMagObj(DEFAULT_MAGAZZINO_SETUP);

  if (!Array.isArray(base.mezziTrasporto) || base.mezziTrasporto.length === 0) {
    base.mezziTrasporto = _cloneMagObj(DEFAULT_MAGAZZINO_SETUP.mezziTrasporto);
  } else {
    // Garantisce presenza dei 3 mezzi fondamentali se mancanti
    const ids = new Set(base.mezziTrasporto.map(m => m && m.id));
    DEFAULT_MAGAZZINO_SETUP.mezziTrasporto.forEach(def => {
      if (!ids.has(def.id)) {
        base.mezziTrasporto.push(_cloneMagObj(def));
      }
    });
    base.mezziTrasporto.forEach(m => {
      m.pesoTaraKg = Math.max(0, Number(m.pesoTaraKg) || 0);
      if (typeof m.supportaImballi !== 'boolean') {
        m.supportaImballi = (m.categoria !== 'bin' && m.id !== 'bin');
      }
      if (!m.icon) {
        m.icon = m.supportaImballi ? (m.categoria === 'pedana_leggera' ? '📦' : '🪵') : '🧺';
      }
    });
  }

  if (!Array.isArray(base.imballiPedana) || base.imballiPedana.length === 0) {
    base.imballiPedana = _cloneMagObj(DEFAULT_MAGAZZINO_SETUP.imballiPedana);
  } else {
    const pedanaIds = base.mezziTrasporto.filter(m => m.supportaImballi).map(m => m.id);
    base.imballiPedana.forEach(imb => {
      imb.tipo = (String(imb.tipo || '').toLowerCase() === 'cartone') ? 'cartone' : 'cassetta';
      imb.pesoTaraKg = Math.max(0, Number(imb.pesoTaraKg) || 0);
      imb.colliPerPedanaDefault = Math.max(1, parseInt(imb.colliPerPedanaDefault, 10) || 40);
      if (!Array.isArray(imb.compatibileCon) || imb.compatibileCon.length === 0) {
        imb.compatibileCon = pedanaIds.slice();
      } else {
        // Esclude mezzi che non supportano imballi (es. Bin)
        imb.compatibileCon = imb.compatibileCon.filter(mid => pedanaIds.includes(mid));
        if (imb.compatibileCon.length === 0) imb.compatibileCon = pedanaIds.slice();
      }
    });
  }

  if (!base.prodottiSetup || typeof base.prodottiSetup !== 'object') {
    base.prodottiSetup = _cloneMagObj(DEFAULT_MAGAZZINO_SETUP.prodottiSetup);
  }

  // Sincronizza con i prodotti aziendali (harvests)
  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const validMezziIds = new Set(base.mezziTrasporto.map(m => m.id));
  const validImbIds = new Set(base.imballiPedana.map(i => i.id));
  const firstPedana = base.mezziTrasporto.find(m => m.supportaImballi) || base.mezziTrasporto[0];
  const firstImb = base.imballiPedana[0] || null;

  cropList.forEach(crop => {
    if (!crop || !crop.id) return;
    if (!base.prodottiSetup[crop.id]) {
      const defP = DEFAULT_MAGAZZINO_SETUP.prodottiSetup[crop.id];
      if (defP) {
        base.prodottiSetup[crop.id] = _cloneMagObj(defP);
      } else {
        const contLow = String(crop.harvestContainer || crop.container || '').toLowerCase();
        const isBin = contLow.includes('bin') || contLow.includes('casson');
        const isCartone = contLow.includes('carton') || contLow.includes('plat');
        const suggestedImb = isBin
          ? null
          : (base.imballiPedana.find(i => i.tipo === (isCartone ? 'cartone' : 'cassetta')) || firstImb);
        base.prodottiSetup[crop.id] = {
          mezzoId: isBin ? 'bin' : (firstPedana ? firstPedana.id : 'pedana_epal'),
          imballoId: isBin ? null : (suggestedImb ? suggestedImb.id : null),
          colliPerMezzo: isBin ? 1 : (suggestedImb ? suggestedImb.colliPerPedanaDefault : 40),
          pesoNettoPerColloKg: Number(crop.harvestContainerWeight || crop.unitWeight) || (isBin ? 250.0 : 5.0)
        };
      }
    }

    // Normalizza riferimenti del prodotto
    const cfg = base.prodottiSetup[crop.id];
    if (!validMezziIds.has(cfg.mezzoId)) {
      cfg.mezzoId = firstPedana ? firstPedana.id : 'pedana_epal';
    }
    const mezzo = base.mezziTrasporto.find(m => m.id === cfg.mezzoId);
    if (mezzo && !mezzo.supportaImballi) {
      cfg.imballoId = null;
      cfg.colliPerMezzo = 1;
    } else {
      const compatList = base.imballiPedana.filter(i => !Array.isArray(i.compatibileCon) || i.compatibileCon.includes(cfg.mezzoId));
      if (!cfg.imballoId || !validImbIds.has(cfg.imballoId) || (compatList.length > 0 && !compatList.some(i => i.id === cfg.imballoId))) {
        cfg.imballoId = compatList[0] ? compatList[0].id : (firstImb ? firstImb.id : null);
      }
      cfg.colliPerMezzo = Math.max(1, parseInt(cfg.colliPerMezzo, 10) || 40);
    }
    cfg.pesoNettoPerColloKg = Math.max(0.1, Number(cfg.pesoNettoPerColloKg) || 1.0);
  });

  return base;
}

function getMagazzinoSetupObj() {
  if (!window.magazzinoSetup) {
    let loaded = null;
    try {
      const key = (typeof STORAGE_MAGAZZINO_SETUP_KEY !== 'undefined') ? STORAGE_MAGAZZINO_SETUP_KEY : 'agriagent_magazzino_setup_v1';
      const raw = localStorage.getItem(key);
      if (raw) loaded = JSON.parse(raw);
    } catch (e) {}
    window.magazzinoSetup = _ensureMagazzinoSetupIntegrity(loaded);
  } else {
    window.magazzinoSetup = _ensureMagazzinoSetupIntegrity(window.magazzinoSetup);
  }
  return window.magazzinoSetup;
}
window.getMagazzinoSetupObj = getMagazzinoSetupObj;

function applyMagazzinoSetupFromState(setupObj) {
  window.magazzinoSetup = _ensureMagazzinoSetupIntegrity(setupObj);
  try {
    const key = (typeof STORAGE_MAGAZZINO_SETUP_KEY !== 'undefined') ? STORAGE_MAGAZZINO_SETUP_KEY : 'agriagent_magazzino_setup_v1';
    localStorage.setItem(key, JSON.stringify(window.magazzinoSetup));
  } catch (e) {}
  refreshMagazzinoUI();
}
window.applyMagazzinoSetupFromState = applyMagazzinoSetupFromState;

function _saveMagazzinoSetupLocalCache() {
  try {
    const key = (typeof STORAGE_MAGAZZINO_SETUP_KEY !== 'undefined') ? STORAGE_MAGAZZINO_SETUP_KEY : 'agriagent_magazzino_setup_v1';
    localStorage.setItem(key, JSON.stringify(getMagazzinoSetupObj()));
  } catch (e) {}
}

function _getTodayIsoLocalMag() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function _isSameDayLocalMag(isoStr, todayStr) {
  if (!isoStr) return false;
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return false;
  const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return ds === todayStr;
}

function _escapeMagHtml(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _formatMagQli(kg) {
  const qli = (Number(kg) || 0) / 100;
  return `${qli.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Q.li`;
}

function _formatMagKg(kg) {
  const n = Number(kg) || 0;
  if (n <= 0) return '0,00 Q.li';
  return _formatMagQli(n);
}

function _matchesMagCrop(rawText, crop) {
  if (!crop) return true;
  const txt = String(rawText || '').trim().toLowerCase();
  if (!txt) return false;
  const cid = String(crop.id || '').toLowerCase();
  const cname = String(crop.name || '').toLowerCase();

  // Disambiguazioni per prodotti simili
  if (cid === 'fragole') {
    if (txt.includes('industria') && txt.includes('fragol')) return false;
    return txt.includes('fragol') || txt === 'fragole';
  }
  if (cid === 'fragole_industria') {
    return txt.includes('fragole_industria') || (txt.includes('fragol') && txt.includes('industria'));
  }
  if (cid === 'datterino') {
    return txt.includes('datterin') || txt.includes('ciliegin');
  }
  if (cid === 'pomodoro_industria') {
    return txt.includes('pomodoro_industria') || (txt.includes('pomodor') && txt.includes('industria'));
  }
  if (cid === 'pomodoro_normale') {
    if (txt.includes('datterin') || txt.includes('ciliegin') || txt.includes('industria')) return false;
    return txt.includes('pomodor') || txt.includes('tavola');
  }

  if (cid && txt.includes(cid)) return true;
  if (cname && (txt.includes(cname) || cname.includes(txt))) return true;
  const firstWord = cname.split(/[\s/]+/)[0];
  if (firstWord && firstWord.length >= 4 && txt.includes(firstWord)) return true;
  return false;
}

function _getMagazzinoLiveStats(cropObj = null) {
  const todayStr = _getTodayIsoLocalMag();
  const allLots = (typeof getRealHarvestLots === 'function')
    ? getRealHarvestLots()
    : (Array.isArray(window.lottiRaccolto) ? window.lottiRaccolto : []);
  const feed = (typeof getRealTelegramFeed === 'function')
    ? getRealTelegramFeed()
    : (Array.isArray(window.telegramFeed) ? window.telegramFeed : []);
  const allPesate = Array.isArray(window.pesateMagazzino) ? window.pesateMagazzino : [];

  const allMagMsgsRaw = feed.filter(m => {
    if (!m) return false;
    return String(m.role || '').toLowerCase() === 'magazzino' ||
      String(m.reparto || '').toLowerCase() === 'magazzino' ||
      String(m.channel || '').toLowerCase().includes('magazzino');
  });

  const lots = cropObj
    ? allLots.filter(l => l && _matchesMagCrop(`${l.coltura || ''} ${l.colturaId || ''}`, cropObj))
    : allLots;

  const pesate = cropObj
    ? allPesate.filter(p => p && _matchesMagCrop(`${p.prodotto || ''} ${p.prodottoId || ''} ${p.note || ''}`, cropObj))
    : allPesate;

  const allMagMsgs = cropObj
    ? allMagMsgsRaw.filter(m => _matchesMagCrop(`${m.prodotto || ''} ${m.text || ''} ${m.aiSummary || ''}`, cropObj))
    : allMagMsgsRaw;

  const todayLoads = lots.filter(l => l && _isSameDayLocalMag(l.timestamp, todayStr));
  const todayLoadsKg = todayLoads.reduce((acc, l) => acc + (Number(l.kgStimati || l.totalKg) || 0), 0);

  const todayPesate = pesate.filter(p => p && _isSameDayLocalMag(p.timestamp, todayStr));
  const todayPesateKg = todayPesate.reduce((acc, p) => acc + (Number(p.pesoNetto ?? p.pesoLordo) || 0), 0);
  const totalPesateKg = pesate.reduce((acc, p) => acc + (Number(p.pesoNetto ?? p.pesoLordo) || 0), 0);

  return {
    todayLoads,
    todayLoadsKg,
    allMagMsgs,
    pesate,
    todayPesate,
    todayPesateKg,
    totalPesateKg
  };
}

function _renderMagPesateProductsHub() {
  const hubCont = document.getElementById('magPesateProductsHubView');
  if (!hubCont) return;

  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];

  hubCont.innerHTML = `
    ${cropList.length === 0 ? `
      <div class="card" style="text-align:center; padding:28px; color:#94A3B8;">
        Nessun prodotto configurato in azienda. Aggiungi i prodotti in <strong>Setup Azienda → Schede Parametri Raccolta</strong>.
      </div>
    ` : `
      <!-- Tabella Prodotti Magazzino -->
      <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; overflow-x: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.35);">
        <table style="width: 100%; border-collapse: collapse; min-width: 700px; text-align: left;">
          <thead>
            <tr style="background: rgba(0,0,0,0.35); border-bottom: 1px solid rgba(52,211,153,0.22);">
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Prodotto</th>
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Supporto</th>
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Imballaggio</th>
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap; text-align: right;">Oggi</th>
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap; text-align: right;">Registro</th>
            </tr>
          </thead>
          <tbody>
            ${cropList.map(crop => {
              const st = _getMagazzinoLiveStats(crop);
              const bd = (typeof computeProductLoadBreakdown === 'function') ? computeProductLoadBreakdown(crop.id) : null;
              const mezzoLabel = bd && bd.mezzo ? bd.mezzo.nome : 'Pedana';
              const imbLabel = bd && bd.isBin
                ? 'Diretto nel Bin'
                : (bd && bd.imballo ? bd.imballo.nome : (crop.harvestContainer || 'Colli'));
              const qliTodayTxt = _formatMagQli(st.todayPesateKg);
              const hasActivity = st.todayPesate.length > 0;
              const baseBg = hasActivity ? 'rgba(52,211,153,0.05)' : 'transparent';

              return `
                <tr
                  onclick="openMagPesateProductDetail('${_escapeMagHtml(crop.id)}')"
                  style="cursor: pointer; border-bottom: 1px solid rgba(255,255,255,0.06); background: ${baseBg}; transition: background 0.18s ease;"
                  onmouseenter="this.style.background='rgba(52,211,153,0.10)';"
                  onmouseleave="this.style.background='${baseBg}';"
                >
                  <td style="padding: 13px 16px; white-space: nowrap;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                      <div style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px; background: rgba(16,185,129,0.16); border: 1px solid rgba(52,211,153,0.4); display: flex; align-items: center; justify-content: center; font-size: 18px;">
                        ${_escapeMagHtml(crop.icon || '🌱')}
                      </div>
                      <span style="font-size: 15px; font-weight: 850; color: #F8FAFC;">${_escapeMagHtml(crop.name || crop.id)}</span>
                    </div>
                  </td>
                  <td style="padding: 13px 16px; font-size: 13px; color: #CBD5E1; white-space: nowrap;">
                    ${_escapeMagHtml(mezzoLabel)}
                  </td>
                  <td style="padding: 13px 16px; font-size: 13px; color: #94A3B8; white-space: nowrap;">
                    ${_escapeMagHtml(imbLabel)}
                  </td>
                  <td style="padding: 13px 16px; text-align: right; white-space: nowrap;">
                    <span style="font-size: 17px; font-weight: 900; color: #34D399;">${qliTodayTxt}</span>
                  </td>
                  <td style="padding: 13px 16px; text-align: right; white-space: nowrap;">
                    <span style="font-size: 12px; font-weight: 800; color: #34D399; display: inline-flex; align-items: center; gap: 5px;">Apri Registro Pesate <span>➔</span></span>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `}
  `;
}

function _renderMagPesateLivePanel() {
  const globalStats = _getMagazzinoLiveStats(null);

  // Hub badge summary (sempre calcolato sul totale aziendale)
  const hubPesateBadge = document.getElementById('magHubBadge_pesate');
  if (hubPesateBadge) {
    if (globalStats.todayPesate.length > 0) {
      hubPesateBadge.textContent = `⚖️ ${globalStats.todayPesate.length} pesate oggi (${_formatMagQli(globalStats.todayPesateKg)})`;
    } else {
      hubPesateBadge.textContent = `⚖️ Pesate via Telegram Live`;
    }
  }

  // Aggiorna la griglia dei prodotti se siamo nella sottosezione hub
  if (window._selectedMagPesateCropId === null) {
    _renderMagPesateProductsHub();
    return;
  }

  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const selectedCrop = (window._selectedMagPesateCropId && window._selectedMagPesateCropId !== 'ALL')
    ? (cropList.find(c => c.id === window._selectedMagPesateCropId) || null)
    : null;

  const {
    todayLoads,
    todayLoadsKg,
    allMagMsgs,
    pesate,
    todayPesate,
    todayPesateKg,
    totalPesateKg
  } = _getMagazzinoLiveStats(selectedCrop);

  // KPIs
  const kPesateOggi = document.getElementById('kpiMagPesateOggi');
  if (kPesateOggi) kPesateOggi.textContent = todayPesate.length.toLocaleString('it-IT');

  const kKgOggi = document.getElementById('kpiMagKgOggi');
  if (kKgOggi) kKgOggi.textContent = _formatMagQli(todayPesateKg);

  const kPesateTot = document.getElementById('kpiMagPesateTot');
  if (kPesateTot) kPesateTot.textContent = pesate.length.toLocaleString('it-IT');

  const kKgTot = document.getElementById('kpiMagKgTot');
  if (kKgTot) kKgTot.textContent = _formatMagQli(totalPesateKg);

  // Header dinamici Chat & Registro (stile Raccolta Campo)
  const cropTitleSuffix = selectedCrop ? ` • ${selectedCrop.name || selectedCrop.id}` : '';
  const chatTitleEl = document.getElementById('magChatTitle');
  if (chatTitleEl) chatTitleEl.textContent = `Chat Magazzino${cropTitleSuffix}`;

  const chatSubEl = document.getElementById('magChatSubtitle');
  if (chatSubEl) {
    const staffList = Array.isArray(window.personaleAziendale) ? window.personaleAziendale : [];
    const magNames = staffList
      .filter(p => p && /magazzin|mulett/i.test(`${p.ruolo || ''} ${p.reparto || ''} ${p.role || ''}`))
      .map(p => String(p.nome || p.name || '').trim())
      .filter(Boolean);
    chatSubEl.textContent = magNames.length > 0 ? magNames.join(', ') : 'Bot Magazzino';
  }

  const tableTitleEl = document.getElementById('magPesateTableTitle');
  if (tableTitleEl) tableTitleEl.textContent = `Registro Pesate Ufficiali${cropTitleSuffix}`;

  const countPill = document.getElementById('magPesateCountPill');
  if (countPill) {
    countPill.textContent = `${pesate.length} ${pesate.length === 1 ? 'pesata' : 'pesate'}`;
  }

  // 1. Colonna sinistra: Chat Messaggi Telegram Magazzino (bolle stile Raccolta Campo)
  const chatCont = document.getElementById('magTelegramChatContainer');
  if (chatCont) {
    if (allMagMsgs.length === 0) {
      chatCont.innerHTML = `
        <div style="text-align:center; padding:40px 18px; color:#94A3B8;">
          <div style="font-size:32px; margin-bottom:10px;">📡</div>
          <div style="font-size:14px; font-weight:800; color:white;">In attesa di messaggi sul Bot Magazzino</div>
          <div style="font-size:11.5px; margin-top:6px; line-height:1.5; color:#94A3B8;">
            I messaggi testuali e le note vocali inviate dai magazzinieri o mulettisti${selectedCrop ? ` per <b>${_escapeMagHtml(selectedCrop.name || selectedCrop.id)}</b>` : ''} appariranno qui in tempo reale con trascrizione e calcolo automatico delle tare.
          </div>
        </div>
      `;
    } else {
      chatCont.innerHTML = allMagMsgs.slice(0, 30).map(m => {
        const dt = m.timestamp ? new Date(m.timestamp) : null;
        const timeStr = (dt && !isNaN(dt.getTime()))
          ? dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
          : '--:--';
        const isVoice = m.type === 'voice';
        const sender = _escapeMagHtml(m.sender || 'Magazziniere');
        const usernameStr = m.username ? `@${_escapeMagHtml(String(m.username).replace('@', ''))}` : '';
        const msgText = _escapeMagHtml(m.text || m.rawText || m.aiSummary || 'Messaggio magazzino');
        const botReplyRaw = m.reply || (m.aiSummary && m.aiSummary !== m.text ? m.aiSummary : '');
        const botReply = botReplyRaw ? _escapeMagHtml(botReplyRaw) : '';
        return `
          <div style="display:flex; flex-direction:column; gap:6px;">
            <div style="align-self:flex-end; max-width:90%; background:#2B5278; color:white; border-radius:12px 12px 2px 12px; padding:10px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.25);">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px; font-size:10.5px; color:#93C5FD; font-weight:700;">
                <span>👤 ${sender}${usernameStr ? ` ${usernameStr}` : ''}</span>
                <span>${isVoice ? '🎙️ Nota Vocale' : '💬 Testo'}</span>
              </div>
              <div style="font-size:12.5px; line-height:1.4; word-break:break-word;">${msgText}</div>
              <div style="font-size:10px; text-align:right; color:#93C5FD; margin-top:4px; font-weight:700;">
                ${timeStr} • <span>✓✓</span>
              </div>
            </div>
            ${botReply ? `
              <div style="align-self:flex-start; max-width:90%; background:#182533; border:1px solid rgba(56,189,248,0.3); color:white; border-radius:12px 12px 12px 2px; padding:10px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.25);">
                <div style="font-size:10.5px; font-weight:800; color:#38BDF8; margin-bottom:4px; display:flex; align-items:center; gap:4px;">
                  <span>🤖 AiGrario Bot</span>
                  ${m.campo ? `<span style="font-size:10px; color:#94A3B8; font-weight:600;">[${_escapeMagHtml(m.campo)}]</span>` : ''}
                </div>
                <div style="font-size:12px; line-height:1.4; word-break:break-word;">${botReply}</div>
                <div style="font-size:10px; text-align:right; color:#94A3B8; margin-top:4px;">
                  ${timeStr}
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }).join('');
    }
  }

  // 2. Colonna destra: Registro Pesate Ufficiali Telegram (tabella sticky stile Raccolta Campo)
  const tblWrap = document.getElementById('magPesateTableWrap');
  if (tblWrap) {
    tblWrap.innerHTML = `
      <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
        <thead style="position:sticky; top:0; z-index:2;">
          <tr style="background:#0F172A; color:#94A3B8; font-weight:700; border-bottom:1px solid rgba(255,255,255,0.1); font-size:11px; text-transform:uppercase; letter-spacing:0.4px;">
            <th style="padding:10px 12px;">Ora / Data</th>
            <th style="padding:10px 12px;">Operatore</th>
            <th style="padding:10px 12px;">Mezzo / Colli</th>
            <th style="padding:10px 12px;">Lordo / Tara</th>
            <th style="padding:10px 12px;">Peso Netto</th>
          </tr>
        </thead>
        <tbody>
          ${pesate.length === 0 ? `
            <tr>
              <td colspan="5" style="text-align:center; padding:32px 16px; color:#94A3B8;">
                <div style="font-size:24px; margin-bottom:6px;">⚖️</div>
                <div style="font-weight:700; color:white; font-size:13px;">Nessuna pesata registrata${selectedCrop ? ` per ${_escapeMagHtml(selectedCrop.name || selectedCrop.id)}` : ''}</div>
                <div style="font-size:11.5px; margin-top:3px; color:#94A3B8;">Quando il magazziniere o mulettista invia un messaggio o nota vocale a Telegram, la pesata apparirà qui.</div>
              </td>
            </tr>
          ` : pesate.slice(0, 40).map((p, idx) => {
            const dt = p.timestamp ? new Date(p.timestamp) : null;
            const ora = (dt && !isNaN(dt.getTime())) ? dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '--:--';
            const data = (dt && !isNaN(dt.getTime())) ? dt.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '';
            const rawOper = String(p.operatore || 'Magazziniere').trim();
            const cleanOper = _escapeMagHtml(rawOper.replace(/\s*\(.*?\)\s*/g, ' ').trim() || rawOper);
            const mezzoStr = p.mezzoTrasporto
              ? `${p.numeroMezzi && Number(p.numeroMezzi) > 1 ? `${p.numeroMezzi}× ` : ''}${_escapeMagHtml(p.mezzoTrasporto)}`
              : '';
            const colliStr = p.unita
              ? `${p.unita} ${_escapeMagHtml(p.contenitore || 'colli')}`
              : '';
            const mezzoColliMain = [mezzoStr, colliStr].filter(Boolean).join(' • ') || _escapeMagHtml(p.prodotto || 'Merce');
            const campoOrigin = p.campo ? `<div style="font-size:10.5px; color:#94A3B8;">${_escapeMagHtml(p.campo)}</div>` : '';
            const lordoTxt = p.pesoLordo != null ? _formatMagQli(p.pesoLordo) : '—';
            const taraTxt = p.tara != null ? `Tara ${_formatMagQli(p.tara)}` : '';
            const netto = p.pesoNetto != null ? _formatMagQli(p.pesoNetto) : '—';
            return `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.05); background:${idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)'};">
                <td style="padding:10px 12px; font-weight:700; color:white;">
                  <div>${ora}</div>
                  <div style="font-size:10.5px; color:#94A3B8;">${data}</div>
                </td>
                <td style="padding:10px 12px; font-weight:700; color:white;">
                  ${cleanOper}
                </td>
                <td style="padding:10px 12px; font-weight:800; color:white;">
                  <div>${mezzoColliMain}</div>
                  ${campoOrigin}
                </td>
                <td style="padding:10px 12px; color:#CBD5E1;">
                  <div style="font-weight:700;">Lordo ${lordoTxt}</div>
                  ${taraTxt ? `<div style="font-size:10.5px; color:#94A3B8;">${taraTxt}</div>` : ''}
                </td>
                <td style="padding:10px 12px; font-weight:800; color:#FCD34D; white-space:nowrap;">
                  ${netto}
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }
}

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

function renderMagazzinoSetupPanel() {
  const container = document.getElementById('magazzinoSetupContainer');
  _updateMagSetupBadges();
  if (!container) return;

  const setup = getMagazzinoSetupObj();
  const pedaneList = setup.mezziTrasporto.filter(m => m.supportaImballi);
  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];

  const filteredImballi = setup.imballiPedana.filter(i => {
    if (window._magImballiFilter === 'cassetta') return i.tipo === 'cassetta';
    if (window._magImballiFilter === 'cartone') return i.tipo === 'cartone';
    return true;
  });

  const nCassette = setup.imballiPedana.filter(i => i.tipo === 'cassetta').length;
  const nCartoni = setup.imballiPedana.filter(i => i.tipo === 'cartone').length;

  // Stato iniziale calcolatore
  if (!window._magCalcState) {
    const firstCrop = cropList[0];
    const b = firstCrop ? computeProductLoadBreakdown(firstCrop.id) : null;
    window._magCalcState = {
      cropId: firstCrop ? firstCrop.id : '',
      mezzoId: b && b.mezzo ? b.mezzo.id : 'pedana_epal',
      numeroMezzi: 1,
      imballoId: b && b.imballo ? b.imballo.id : (setup.imballiPedana[0] ? setup.imballiPedana[0].id : ''),
      numeroColli: b ? b.colli : 40,
      pesoLordoKg: b ? b.pesoLordoAtteso : 200
    };
  }

  container.innerHTML = `
    <!-- ============================================================
         LIVELLO 1: MEZZI DI TRASPORTO BASE (EPAL, LEGGERA, BIN)
         ============================================================ -->
    <div class="card" style="margin-bottom:20px; border-color:rgba(16,185,129,0.36);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div>
          <span style="display:inline-block; font-size:10.5px; font-weight:850; text-transform:uppercase; color:#34D399; background:rgba(16,185,129,0.15); border:1px solid rgba(52,211,153,0.38); padding:2px 8px; border-radius:6px; margin-bottom:5px;">
            1️⃣ Livello 1
          </span>
          <h3 style="margin:0;">Mezzi di Trasporto Base: Pedana in EPAL, Pedana Leggera e Bin</h3>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" onclick="resetMagazzinoSetupDefaults()" class="action-btn" style="font-size:12px; padding:7px 12px;">
            ↺ Ripristina Default
          </button>
          <button type="button" onclick="toggleMagAddMezzoForm()" class="action-btn" style="background:rgba(16,185,129,0.15); border-color:rgba(52,211,153,0.45); color:#34D399;">
            ${window._magShowAddMezzoForm ? '✕ Chiudi Modulo' : '➕ Aggiungi Variante Mezzo'}
          </button>
        </div>
      </div>

      ${window._magShowAddMezzoForm ? `
        <div style="background:rgba(0,0,0,0.28); border:1px solid rgba(52,211,153,0.38); border-radius:12px; padding:14px 16px; margin-bottom:16px;">
          <div style="font-size:12.5px; font-weight:800; color:#34D399; margin-bottom:10px;">➕ Nuova Variante Mezzo di Trasporto (Livello 1)</div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px; align-items:end;">
            <div>
              <label style="display:block; font-size:11px; color:#94A3B8; font-weight:700; margin-bottom:4px;">Tipologia Base</label>
              <select id="magNewMezzoCat" style="width:100%;">
                <option value="pedana_epal">🪵 Pedana in EPAL (carica cassette/cartoni)</option>
                <option value="pedana_leggera">📦 Pedana Leggera (carica cassette/cartoni)</option>
                <option value="bin">🧺 Bin / Cassone (carico diretto prodotto)</option>
              </select>
            </div>
            <div>
              <label style="display:block; font-size:11px; color:#94A3B8; font-weight:700; margin-bottom:4px;">Nome Mezzo</label>
              <input type="text" id="magNewMezzoNome" placeholder="Es. Bin Basso / Pedana 100×120" style="width:100%;">
            </div>
            <div>
              <label style="display:block; font-size:11px; color:#94A3B8; font-weight:700; margin-bottom:4px;">Peso Tara (kg)</label>
              <input type="number" id="magNewMezzoPeso" step="0.1" min="0" value="25" style="width:100%;">
            </div>
            <div>
              <button type="button" onclick="addCustomMagMezzo()" class="btn-save-main" style="width:100%; justify-content:center;">
                ✅ Aggiungi Mezzo
              </button>
            </div>
          </div>
        </div>
      ` : ''}

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:14px;">
        ${setup.mezziTrasporto.map(m => {
          const isCore = ['pedana_epal', 'pedana_leggera', 'bin'].includes(m.id);
          const accent = '#34D399';
          const accentBg = 'rgba(16,185,129,0.14)';
          const modeLabel = m.supportaImballi
            ? '📦 Carica Cassette / Cartoni (Liv. 2)'
            : '🧺 Carico Diretto Prodotto (No Liv. 2)';
          return `
            <div style="background:rgba(255,255,255,0.03); border:1.5px solid ${accent}55; border-radius:14px; padding:16px; display:flex; flex-direction:column; gap:12px;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                  <div style="width:42px; height:42px; flex-shrink:0; border-radius:11px; background:${accentBg}; border:1px solid ${accent}66; display:flex; align-items:center; justify-content:center; font-size:21px;">
                    ${_escapeMagHtml(m.icon || '📦')}
                  </div>
                  <div style="min-width:0;">
                    <input type="text" value="${_escapeMagHtml(m.nome)}"
                      onchange="updateMagMezzoField('${_escapeMagHtml(m.id)}', 'nome', this.value)"
                      style="width:100%; font-size:14px; font-weight:800; padding:4px 8px; background:rgba(0,0,0,0.28); border-color:rgba(255,255,255,0.12);">
                    <div style="margin-top:4px;">
                      <span style="display:inline-block; font-size:10.5px; font-weight:800; color:${accent}; background:${accentBg}; padding:2px 7px; border-radius:5px;">
                        ${modeLabel}
                      </span>
                    </div>
                  </div>
                </div>
                ${!isCore ? `
                  <button type="button" onclick="deleteMagMezzo('${_escapeMagHtml(m.id)}')" title="Rimuovi variante"
                    style="background:rgba(251,113,133,0.12); border:1px solid rgba(251,113,133,0.35); color:#FB7185; border-radius:7px; padding:4px 8px; font-size:11px; font-weight:800; cursor:pointer;">
                    🗑️
                  </button>
                ` : `
                  <span style="font-size:10px; font-weight:800; color:#64748B; text-transform:uppercase; padding:3px 6px; border:1px solid rgba(255,255,255,0.08); border-radius:5px;">Standard</span>
                `}
              </div>

              <div style="background:rgba(0,0,0,0.22); border-radius:10px; padding:11px 12px;">
                <label style="display:block; font-size:11px; font-weight:800; color:${accent}; text-transform:uppercase; margin-bottom:4px;">Peso Tara (kg)</label>
                <div style="display:flex; align-items:center; gap:6px;">
                  <input type="number" step="0.1" min="0" value="${Number(m.pesoTaraKg || 0)}"
                    oninput="updateMagMezzoField('${_escapeMagHtml(m.id)}', 'pesoTaraKg', this.value)"
                    style="width:100%; font-size:18px; font-weight:900; color:#FFFFFF; padding:7px 10px; border-color:${accent}66;">
                  <span style="font-size:12px; font-weight:800; color:#94A3B8;">kg</span>
                </div>
              </div>

              <div>
                <input type="text" value="${_escapeMagHtml(m.note || '')}" placeholder="Note operative..."
                  onchange="updateMagMezzoField('${_escapeMagHtml(m.id)}', 'note', this.value)"
                  style="width:100%; font-size:11.5px; color:#CBD5E1; background:transparent; border:1px dashed rgba(255,255,255,0.12); padding:5px 8px;">
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- ============================================================
         LIVELLO 2: CASSETTA O CARTONE SU PEDANA EPAL / LEGGERA
         ============================================================ -->
    <div class="card" style="margin-bottom:20px; border-color:rgba(16,185,129,0.36);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <div>
          <span style="display:inline-block; font-size:10.5px; font-weight:850; text-transform:uppercase; color:#34D399; background:rgba(16,185,129,0.15); border:1px solid rgba(52,211,153,0.38); padding:2px 8px; border-radius:6px; margin-bottom:5px;">
            2️⃣ Livello 2
          </span>
          <h3 style="margin:0;">Cassetta o Cartone (caricati su Pedana in EPAL o Pedana Leggera)</h3>
          <p style="margin:3px 0 0 0; font-size:12px; color:#94A3B8;">
            Imposta il peso tara vuoto di ciascuna cassetta o cartone. Questi contenitori si abbinano solo alle pedane (non al Bin).
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <div style="display:flex; gap:5px;">
            <button type="button" onclick="setMagImballiFilter('all')" class="f-pill ${window._magImballiFilter === 'all' ? 'active' : ''}" style="padding:5px 11px; font-size:11.5px;">
              Tutti (${setup.imballiPedana.length})
            </button>
            <button type="button" onclick="setMagImballiFilter('cassetta')" class="f-pill ${window._magImballiFilter === 'cassetta' ? 'active' : ''}" style="padding:5px 11px; font-size:11.5px;">
              📦 Cassette (${nCassette})
            </button>
            <button type="button" onclick="setMagImballiFilter('cartone')" class="f-pill ${window._magImballiFilter === 'cartone' ? 'active' : ''}" style="padding:5px 11px; font-size:11.5px;">
              🗃️ Cartoni (${nCartoni})
            </button>
          </div>
          <button type="button" onclick="toggleMagAddImballoForm()" class="action-btn" style="background:rgba(16,185,129,0.15); border-color:rgba(52,211,153,0.45); color:#34D399;">
            ${window._magShowAddImballoForm ? '✕ Chiudi Modulo' : '➕ Aggiungi Cassetta / Cartone'}
          </button>
        </div>
      </div>

      ${window._magShowAddImballoForm ? `
        <div style="background:rgba(0,0,0,0.28); border:1px solid rgba(52,211,153,0.38); border-radius:12px; padding:14px 16px; margin-bottom:16px;">
          <div style="font-size:12.5px; font-weight:800; color:#34D399; margin-bottom:10px;">➕ Nuova Cassetta o Cartone (Livello 2)</div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(165px, 1fr)); gap:10px; align-items:end;">
            <div>
              <label style="display:block; font-size:11px; color:#94A3B8; font-weight:700; margin-bottom:4px;">Tipo Contenitore</label>
              <select id="magNewImbTipo" style="width:100%;">
                <option value="cassetta">📦 Cassetta</option>
                <option value="cartone">🗃️ Cartone</option>
              </select>
            </div>
            <div>
              <label style="display:block; font-size:11px; color:#94A3B8; font-weight:700; margin-bottom:4px;">Nome / Formato</label>
              <input type="text" id="magNewImbNome" placeholder="Es. Cassetta CPR Bassa / Cartone 30×50" style="width:100%;">
            </div>
            <div>
              <label style="display:block; font-size:11px; color:#94A3B8; font-weight:700; margin-bottom:4px;">Peso Tara Vuoto (kg)</label>
              <input type="number" id="magNewImbPeso" step="0.05" min="0" value="0.50" style="width:100%;">
            </div>
            <div>
              <label style="display:block; font-size:11px; color:#94A3B8; font-weight:700; margin-bottom:4px;">Colli Standard / Pedana</label>
              <input type="number" id="magNewImbColli" step="1" min="1" value="40" style="width:100%;">
            </div>
            <div>
              <button type="button" onclick="addCustomMagImballo()" class="btn-save-main" style="width:100%; justify-content:center;">
                ✅ Aggiungi Imballo
              </button>
            </div>
          </div>
        </div>
      ` : ''}

      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Tipo</th>
              <th>Nome / Formato Cassetta o Cartone</th>
              <th>Peso Tara Vuoto (kg)</th>
              <th>Caricabile su Pedana</th>
              <th>Colli / Pedana Std</th>
              <th>Tara Imballi su Pedana Piena</th>
              <th style="width:52px;">Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${filteredImballi.map(imb => {
              const taraPedana = (Number(imb.pesoTaraKg) || 0) * (parseInt(imb.colliPerPedanaDefault, 10) || 1);
              const grammi = Math.round((Number(imb.pesoTaraKg) || 0) * 1000);
              return `
                <tr>
                  <td>
                    <select onchange="updateMagImballoField('${_escapeMagHtml(imb.id)}', 'tipo', this.value)" style="min-width:118px; font-weight:750;">
                      <option value="cassetta" ${imb.tipo === 'cassetta' ? 'selected' : ''}>📦 Cassetta</option>
                      <option value="cartone" ${imb.tipo === 'cartone' ? 'selected' : ''}>🗃️ Cartone</option>
                    </select>
                  </td>
                  <td>
                    <input type="text" value="${_escapeMagHtml(imb.nome)}"
                      onchange="updateMagImballoField('${_escapeMagHtml(imb.id)}', 'nome', this.value)"
                      style="width:100%; min-width:190px; font-weight:750;">
                    <input type="text" value="${_escapeMagHtml(imb.note || '')}" placeholder="Note imballo..."
                      onchange="updateMagImballoField('${_escapeMagHtml(imb.id)}', 'note', this.value)"
                      style="width:100%; margin-top:4px; font-size:11px; color:#94A3B8; background:transparent; border:1px dashed rgba(255,255,255,0.1); padding:3px 7px;">
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:6px;">
                      <input type="number" step="0.05" min="0" value="${Number(imb.pesoTaraKg || 0)}"
                        oninput="updateMagImballoField('${_escapeMagHtml(imb.id)}', 'pesoTaraKg', this.value)"
                        style="width:88px; font-weight:850; font-size:14px; color:#34D399; border-color:rgba(52,211,153,0.45);">
                      <span style="font-size:11.5px; color:#94A3B8; font-weight:700;">kg</span>
                    </div>
                    <div id="magImbGr_${_escapeMagHtml(imb.id)}" style="font-size:10.5px; color:#94A3B8; margin-top:3px;">= ${grammi.toLocaleString('it-IT')} g / pezzo</div>
                  </td>
                  <td>
                    <div style="display:flex; flex-direction:column; gap:4px;">
                      ${pedaneList.map(ped => {
                        const checked = Array.isArray(imb.compatibileCon) && imb.compatibileCon.includes(ped.id);
                        return `
                          <label style="display:inline-flex; align-items:center; gap:6px; font-size:11.5px; color:${checked ? '#F8FAFC' : '#64748B'}; cursor:pointer; white-space:nowrap;">
                            <input type="checkbox" ${checked ? 'checked' : ''}
                              onchange="toggleMagImballoCompat('${_escapeMagHtml(imb.id)}', '${_escapeMagHtml(ped.id)}', this.checked)"
                              style="accent-color:#10B981;">
                            <span>${_escapeMagHtml(ped.icon || '🪵')} ${_escapeMagHtml(ped.nome)}</span>
                          </label>
                        `;
                      }).join('')}
                    </div>
                  </td>
                  <td>
                    <input type="number" step="1" min="1" value="${parseInt(imb.colliPerPedanaDefault, 10) || 40}"
                      oninput="updateMagImballoField('${_escapeMagHtml(imb.id)}', 'colliPerPedanaDefault', this.value)"
                      style="width:74px; font-weight:800; text-align:center;">
                  </td>
                  <td>
                    <span id="magImbTot_${_escapeMagHtml(imb.id)}" class="badge b-green" style="white-space:nowrap;">
                      ${_formatItNum(taraPedana, 1, 2)} kg
                    </span>
                  </td>
                  <td style="text-align:center;">
                    <button type="button" onclick="deleteMagImballo('${_escapeMagHtml(imb.id)}')" title="Elimina contenitore"
                      style="background:rgba(251,113,133,0.12); border:1px solid rgba(251,113,133,0.35); color:#FB7185; border-radius:7px; padding:5px 8px; font-size:12px; cursor:pointer;">
                      🗑️
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============================================================
         LIVELLO 3: IL PRODOTTO (ABBINAMENTO & PESO NETTO PRODOTTO)
         ============================================================ -->
    <div class="card" style="margin-bottom:20px; border-color:rgba(16,185,129,0.36);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div>
          <span style="display:inline-block; font-size:10.5px; font-weight:850; text-transform:uppercase; color:#34D399; background:rgba(16,185,129,0.15); border:1px solid rgba(52,211,153,0.38); padding:2px 8px; border-radius:6px; margin-bottom:5px;">
            3️⃣ Livello 3
          </span>
          <h3 style="margin:0;">Il Prodotto — Abbinamento Mezzo, Imballo e Peso Netto Standard</h3>
          <p style="margin:3px 0 0 0; font-size:12px; color:#94A3B8;">
            Associa a ogni prodotto il suo supporto (Pedana EPAL, Pedana Leggera o Bin), la cassetta/cartone caricata su pedana e il peso netto del solo prodotto.
          </p>
        </div>
        <span class="badge b-green">${cropList.length} Prodotti Aziendali</span>
      </div>

      ${cropList.length === 0 ? `
        <div style="text-align:center; padding:24px; color:#94A3B8; font-size:13px;">
          Nessun prodotto configurato nell'azienda. Aggiungi le colture in <strong>Setup Azienda → Schede Parametri Raccolta</strong>.
        </div>
      ` : `
        <div style="overflow-x:auto;">
          <table style="width:100%; table-layout:auto; border-collapse:collapse;">
            <thead>
              <tr>
                <th style="width:15%; min-width:125px;">Prodotto</th>
                <th style="width:20%; min-width:165px;">1. Mezzo Base</th>
                <th style="width:25%; min-width:200px;">2. Cassetta / Cartone</th>
                <th style="width:8%; min-width:68px; text-align:center;">Colli</th>
                <th style="width:10%; min-width:86px; text-align:center;">Netto / Collo</th>
                <th style="width:22%; min-width:210px;">Riepilogo 1 Mezzo</th>
              </tr>
            </thead>
            <tbody>
              ${cropList.map(crop => {
                const cfg = setup.prodottiSetup[crop.id] || {};
                const bd = computeProductLoadBreakdown(crop.id);
                const compatImballi = setup.imballiPedana.filter(i => !Array.isArray(i.compatibileCon) || i.compatibileCon.includes(cfg.mezzoId));
                return `
                  <tr>
                    <td style="width:15%; min-width:125px; vertical-align:middle;">
                      <div style="font-weight:800; color:#F8FAFC; font-size:13.5px; line-height:1.3;">${_escapeMagHtml(crop.icon || '🌱')} ${_escapeMagHtml(crop.name || crop.id)}</div>
                      <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">Raccolta: ${_escapeMagHtml(crop.harvestContainer || crop.container || '—')}</div>
                    </td>
                    <td style="width:20%; min-width:165px; vertical-align:middle;">
                      <div style="display:flex; flex-direction:column; gap:4px;">
                        ${setup.mezziTrasporto.map(m => {
                          const checked = cfg.mezzoId === m.id;
                          return `
                            <label style="display:flex; align-items:center; gap:7px; padding:5px 8px; border-radius:7px; cursor:pointer; font-size:11.5px; line-height:1.25; transition:all 0.15s ease; ${checked
                              ? 'background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.5); color:#F8FAFC; font-weight:800;'
                              : 'background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); color:#94A3B8; font-weight:600;'}">
                              <input type="radio" name="magProdMezzo_${_escapeMagHtml(crop.id)}" value="${_escapeMagHtml(m.id)}" ${checked ? 'checked' : ''}
                                onchange="updateMagProdottoField('${_escapeMagHtml(crop.id)}', 'mezzoId', '${_escapeMagHtml(m.id)}')"
                                style="accent-color:#10B981; margin:0; flex-shrink:0;">
                              <span style="flex:1; min-width:0;">${_escapeMagHtml(m.icon || '📦')} ${_escapeMagHtml(m.nome)}</span>
                              <span style="font-size:10.5px; color:${checked ? '#34D399' : '#64748B'}; white-space:nowrap;">${_formatItNum(m.pesoTaraKg, 1, 1)} kg</span>
                            </label>
                          `;
                        }).join('')}
                      </div>
                    </td>
                    <td style="width:25%; min-width:200px; vertical-align:middle;">
                      ${bd.isBin ? `
                        <span style="display:inline-flex; align-items:center; gap:6px; font-size:11.5px; font-weight:750; color:#6EE7B7; background:rgba(16,185,129,0.14); border:1px solid rgba(52,211,153,0.35); padding:6px 10px; border-radius:8px; white-space:nowrap;">
                          🧺 Diretto nel Bin (0 kg imballo)
                        </span>
                      ` : `
                        <div style="display:flex; flex-direction:column; gap:4px;">
                          ${compatImballi.map(i => {
                            const checked = cfg.imballoId === i.id;
                            return `
                              <label style="display:flex; align-items:center; gap:7px; padding:5px 8px; border-radius:7px; cursor:pointer; font-size:11.5px; line-height:1.25; transition:all 0.15s ease; ${checked
                                ? 'background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.5); color:#F8FAFC; font-weight:800;'
                                : 'background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.08); color:#94A3B8; font-weight:600;'}">
                                <input type="radio" name="magProdImb_${_escapeMagHtml(crop.id)}" value="${_escapeMagHtml(i.id)}" ${checked ? 'checked' : ''}
                                  onchange="updateMagProdottoField('${_escapeMagHtml(crop.id)}', 'imballoId', '${_escapeMagHtml(i.id)}')"
                                  style="accent-color:#10B981; margin:0; flex-shrink:0;">
                                <span style="flex:1; min-width:0;">${i.tipo === 'cartone' ? '🗃️' : '📦'} ${_escapeMagHtml(i.nome)}</span>
                                <span style="font-size:10.5px; color:${checked ? '#34D399' : '#64748B'}; white-space:nowrap;">${_formatItNum(i.pesoTaraKg, 2, 2)} kg</span>
                              </label>
                            `;
                          }).join('')}
                        </div>
                      `}
                    </td>
                    <td style="width:8%; min-width:68px; text-align:center; vertical-align:middle;">
                      ${bd.isBin ? `
                        <span style="font-size:12px; font-weight:800; color:#6EE7B7;">1 Bin</span>
                      ` : `
                        <input type="number" step="1" min="1" value="${bd.colli}"
                          oninput="updateMagProdottoField('${_escapeMagHtml(crop.id)}', 'colliPerMezzo', this.value)"
                          style="width:60px; font-weight:800; text-align:center; padding:6px 5px;">
                      `}
                    </td>
                    <td style="width:10%; min-width:86px; text-align:center; vertical-align:middle;">
                      <div style="display:inline-flex; align-items:center; justify-content:center; gap:4px;">
                        <input type="number" step="0.1" min="0.1" value="${bd.pesoNettoPerCollo}"
                          oninput="updateMagProdottoField('${_escapeMagHtml(crop.id)}', 'pesoNettoPerColloKg', this.value)"
                          style="width:68px; font-weight:850; text-align:center; padding:6px 5px; color:#34D399; border-color:rgba(52,211,153,0.45);">
                        <span style="font-size:11px; color:#94A3B8; font-weight:700;">kg</span>
                      </div>
                    </td>
                    <td id="magProdSummary_${_escapeMagHtml(crop.id)}" style="width:22%; min-width:210px; vertical-align:middle;">
                      ${_renderMagProdSummaryHtml(bd)}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>

    <!-- ============================================================
         SIMULATORE / CALCOLATORE RAPIDO PESATA (BILANCIA -> NETTO)
         ============================================================ -->
    <div class="card" style="background:linear-gradient(145deg, #091B14 0%, #0D241C 100%); border:1.5px solid rgba(52,211,153,0.38);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
        <div>
          <h3 style="margin:0;">🧮 Verifica Calcolo Pesata Live (Bilancia ➔ Scomputo Tare ➔ Netto Prodotto)</h3>
          <p style="margin:3px 0 0 0; font-size:12px; color:#94A3B8;">
            Simula una pesata reale in magazzino per verificare subito la sottrazione automatica delle tare di Livello 1 e Livello 2.
          </p>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:12px; align-items:end; margin-bottom:16px;">
        <div>
          <label style="display:block; font-size:11px; font-weight:800; color:#34D399; margin-bottom:4px;">3. Prodotto</label>
          <select id="magCalcCrop" onchange="onMagCalcCropChange(this.value)" style="width:100%;">
            ${cropList.map(c => `<option value="${_escapeMagHtml(c.id)}" ${window._magCalcState.cropId === c.id ? 'selected' : ''}>${_escapeMagHtml(c.icon || '🌱')} ${_escapeMagHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label style="display:block; font-size:11px; font-weight:800; color:#34D399; margin-bottom:4px;">1. Mezzo di Trasporto</label>
          <select id="magCalcMezzo" onchange="onMagCalcInputChange()" style="width:100%;">
            ${setup.mezziTrasporto.map(m => `<option value="${_escapeMagHtml(m.id)}" ${window._magCalcState.mezzoId === m.id ? 'selected' : ''}>${_escapeMagHtml(m.icon || '📦')} ${_escapeMagHtml(m.nome)} (${_formatItNum(m.pesoTaraKg, 1, 1)} kg)</option>`).join('')}
          </select>
        </div>
        <div>
          <label style="display:block; font-size:11px; font-weight:700; color:#6EE7B7; margin-bottom:4px;">N° Mezzi</label>
          <input type="number" id="magCalcNumMezzi" min="1" step="1" value="${window._magCalcState.numeroMezzi}" oninput="onMagCalcInputChange()" style="width:100%;">
        </div>
        <div id="magCalcImbWrap">
          <label style="display:block; font-size:11px; font-weight:800; color:#34D399; margin-bottom:4px;">2. Cassetta / Cartone</label>
          <select id="magCalcImballo" onchange="onMagCalcInputChange()" style="width:100%;">
            ${setup.imballiPedana.map(i => `<option value="${_escapeMagHtml(i.id)}" ${window._magCalcState.imballoId === i.id ? 'selected' : ''}>${i.tipo === 'cartone' ? '🗃️' : '📦'} ${_escapeMagHtml(i.nome)} (${_formatItNum(i.pesoTaraKg, 2, 2)} kg)</option>`).join('')}
          </select>
        </div>
        <div id="magCalcColliWrap">
          <label style="display:block; font-size:11px; font-weight:700; color:#6EE7B7; margin-bottom:4px;">N° Cassette / Cartoni</label>
          <input type="number" id="magCalcNumColli" min="0" step="1" value="${window._magCalcState.numeroColli}" oninput="onMagCalcInputChange()" style="width:100%;">
        </div>
        <div>
          <label style="display:block; font-size:11px; font-weight:850; color:#FFFFFF; margin-bottom:4px;">⚖️ Peso Lordo Bilancia (kg)</label>
          <input type="number" id="magCalcLordo" min="0" step="0.5" value="${window._magCalcState.pesoLordoKg}" oninput="onMagCalcInputChange()"
            style="width:100%; font-size:15px; font-weight:900; border-color:#34D399;">
        </div>
      </div>

      <div id="magCalcResultBox"></div>
    </div>
  `;

  _refreshMagCalcResult();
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
    <div style="font-size:10.5px; color:#94A3B8; margin-top:4px; line-height:1.3;">
      Liv.1: ${_formatItNum(bd.taraMezzo, 1, 1)} kg${bd.isBin ? ' (Bin diretto)' : ` + Liv.2: ${bd.colli}×${_formatItNum(bd.taraSingoloImballo, 2, 2)} = ${_formatItNum(bd.taraImballiTot, 1, 2)} kg`}
    </div>
  `;
}

function _refreshMagCalcResult() {
  const resBox = document.getElementById('magCalcResultBox');
  if (!resBox) return;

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

  resBox.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px;">
      <div style="background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.28); border-radius:11px; padding:12px 14px;">
        <div style="font-size:10.5px; font-weight:800; color:#34D399; text-transform:uppercase;">1. Tara Mezzo (Liv. 1)</div>
        <div style="font-size:21px; font-weight:900; color:#F8FAFC; margin:4px 0;">− ${_formatItNum(tara1, 1, 2)} kg</div>
        <div style="font-size:11px; color:#94A3B8;">${nMezzi} × ${_escapeMagHtml(mezzo ? mezzo.nome : 'Mezzo')} (${_formatItNum(mezzo ? mezzo.pesoTaraKg : 0, 1, 1)} kg)</div>
      </div>
      <div style="background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.28); border-radius:11px; padding:12px 14px;">
        <div style="font-size:10.5px; font-weight:800; color:#34D399; text-transform:uppercase;">2. Tara Imballi (Liv. 2)</div>
        <div style="font-size:21px; font-weight:900; color:#F8FAFC; margin:4px 0;">− ${_formatItNum(tara2, 1, 2)} kg</div>
        <div style="font-size:11px; color:#94A3B8;">${isBin ? 'Carico diretto nel Bin (nessuna cassetta/cartone)' : `${nColli} × ${_escapeMagHtml(imballo ? imballo.nome : '')} (${_formatItNum(imballo ? imballo.pesoTaraKg : 0, 2, 2)} kg)`}</div>
      </div>
      <div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.14); border-radius:11px; padding:12px 14px;">
        <div style="font-size:10.5px; font-weight:800; color:#CBD5E1; text-transform:uppercase;">Tara Complessiva</div>
        <div style="font-size:21px; font-weight:900; color:#F8FAFC; margin:4px 0;">${_formatItNum(taraTot, 1, 2)} kg</div>
        <div style="font-size:11px; color:#94A3B8;">Lordo ${_formatItNum(lordo, 1, 1)} kg − Tara ${_formatItNum(taraTot, 1, 2)} kg</div>
      </div>
      <div style="background:${invalid ? 'rgba(251,113,133,0.15)' : 'rgba(16,185,129,0.18)'}; border:1.5px solid ${invalid ? '#FB7185' : '#34D399'}; border-radius:11px; padding:12px 14px;">
        <div style="font-size:10.5px; font-weight:850; color:${invalid ? '#FB7185' : '#34D399'}; text-transform:uppercase;">3. Peso Netto Prodotto</div>
        <div style="font-size:24px; font-weight:900; color:#FFFFFF; margin:3px 0;">
          ${invalid ? '⚠️ Lordo ≤ Tara' : `${_formatItNum(Math.max(0, netto), 1, 2)} kg`}
        </div>
        <div style="font-size:11px; color:${invalid ? '#FDA4AF' : '#6EE7B7'}; font-weight:700;">
          ${invalid
            ? 'Inserisci un peso lordo superiore alla tara totale'
            : (avgPerCollo != null
                ? `Media: ${_formatItNum(avgPerCollo, 2, 2)} kg netti / collo`
                : `${_formatItNum(Math.max(0, netto) / 100, 2, 2)} Quintali netti`)}
        </div>
      </div>
    </div>
  `;
}

// --- Azioni Interattive Setup Pesi Magazzino ---

function toggleMagAddMezzoForm() {
  window._magShowAddMezzoForm = !window._magShowAddMezzoForm;
  renderMagazzinoSetupPanel();
}
window.toggleMagAddMezzoForm = toggleMagAddMezzoForm;

function toggleMagAddImballoForm() {
  window._magShowAddImballoForm = !window._magShowAddImballoForm;
  renderMagazzinoSetupPanel();
}
window.toggleMagAddImballoForm = toggleMagAddImballoForm;

function setMagImballiFilter(f) {
  window._magImballiFilter = f || 'all';
  renderMagazzinoSetupPanel();
}
window.setMagImballiFilter = setMagImballiFilter;

function updateMagMezzoField(mezzoId, field, value) {
  const setup = getMagazzinoSetupObj();
  const m = setup.mezziTrasporto.find(x => x.id === mezzoId);
  if (!m) return;

  if (field === 'pesoTaraKg') {
    m.pesoTaraKg = Math.max(0, parseFloat(value) || 0);
  } else {
    m[field] = String(value || '').trim();
  }

  _saveMagazzinoSetupLocalCache();
  if (typeof markUnsavedChanges === 'function') markUnsavedChanges();

  // Aggiorna riepiloghi prodotti e calcolatore senza perdere il focus sull'input
  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  cropList.forEach(crop => {
    const cell = document.getElementById('magProdSummary_' + crop.id);
    if (cell) cell.innerHTML = _renderMagProdSummaryHtml(computeProductLoadBreakdown(crop.id));
  });
  _refreshMagCalcResult();
}
window.updateMagMezzoField = updateMagMezzoField;

function addCustomMagMezzo() {
  const cat = document.getElementById('magNewMezzoCat')?.value || 'pedana_epal';
  const nome = (document.getElementById('magNewMezzoNome')?.value || '').trim();
  const peso = Math.max(0, parseFloat(document.getElementById('magNewMezzoPeso')?.value) || 0);

  if (!nome) {
    if (typeof showToast === 'function') showToast('Inserisci il nome del mezzo di trasporto.');
    return;
  }

  const setup = getMagazzinoSetupObj();
  const supportaImballi = (cat !== 'bin');
  const icon = cat === 'bin' ? '🧺' : (cat === 'pedana_leggera' ? '📦' : '🪵');
  const id = `${cat}_${Date.now().toString(36)}`;

  setup.mezziTrasporto.push({
    id,
    categoria: cat,
    nome,
    icon,
    pesoTaraKg: peso,
    supportaImballi,
    note: supportaImballi ? 'Supporto pedana personalizzato — ospita cassette o cartoni' : 'Bin personalizzato — carico diretto prodotto'
  });

  if (supportaImballi) {
    setup.imballiPedana.forEach(imb => {
      if (Array.isArray(imb.compatibileCon) && !imb.compatibileCon.includes(id)) {
        imb.compatibileCon.push(id);
      }
    });
  }

  window._magShowAddMezzoForm = false;
  _saveMagazzinoSetupLocalCache();
  if (typeof saveHarvests === 'function') saveHarvests();
  renderMagazzinoSetupPanel();
  if (typeof showToast === 'function') showToast(`Mezzo "${nome}" aggiunto e salvato!`);
}
window.addCustomMagMezzo = addCustomMagMezzo;

function deleteMagMezzo(mezzoId) {
  if (['pedana_epal', 'pedana_leggera', 'bin'].includes(mezzoId)) return;
  const setup = getMagazzinoSetupObj();
  setup.mezziTrasporto = setup.mezziTrasporto.filter(m => m.id !== mezzoId);
  setup.imballiPedana.forEach(imb => {
    if (Array.isArray(imb.compatibileCon)) {
      imb.compatibileCon = imb.compatibileCon.filter(id => id !== mezzoId);
    }
  });
  window.magazzinoSetup = _ensureMagazzinoSetupIntegrity(setup);
  _saveMagazzinoSetupLocalCache();
  if (typeof saveHarvests === 'function') saveHarvests();
  renderMagazzinoSetupPanel();
  if (typeof showToast === 'function') showToast('Variante mezzo rimossa.');
}
window.deleteMagMezzo = deleteMagMezzo;

function updateMagImballoField(imballoId, field, value) {
  const setup = getMagazzinoSetupObj();
  const imb = setup.imballiPedana.find(i => i.id === imballoId);
  if (!imb) return;

  if (field === 'pesoTaraKg') {
    imb.pesoTaraKg = Math.max(0, parseFloat(value) || 0);
  } else if (field === 'colliPerPedanaDefault') {
    imb.colliPerPedanaDefault = Math.max(1, parseInt(value, 10) || 1);
  } else if (field === 'tipo') {
    imb.tipo = (value === 'cartone') ? 'cartone' : 'cassetta';
  } else {
    imb[field] = String(value || '').trim();
  }

  _saveMagazzinoSetupLocalCache();
  if (typeof markUnsavedChanges === 'function') markUnsavedChanges();

  // Aggiorna grammi e tara totale pedana inline senza perdere focus
  const grEl = document.getElementById('magImbGr_' + imballoId);
  if (grEl) grEl.textContent = `= ${Math.round((Number(imb.pesoTaraKg) || 0) * 1000).toLocaleString('it-IT')} g / pezzo`;
  const totEl = document.getElementById('magImbTot_' + imballoId);
  if (totEl) totEl.textContent = `${_formatItNum((Number(imb.pesoTaraKg) || 0) * (parseInt(imb.colliPerPedanaDefault, 10) || 1), 1, 2)} kg`;

  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  cropList.forEach(crop => {
    const cell = document.getElementById('magProdSummary_' + crop.id);
    if (cell) cell.innerHTML = _renderMagProdSummaryHtml(computeProductLoadBreakdown(crop.id));
  });
  _refreshMagCalcResult();

  if (field === 'tipo') {
    renderMagazzinoSetupPanel();
  }
}
window.updateMagImballoField = updateMagImballoField;

function toggleMagImballoCompat(imballoId, mezzoId, checked) {
  const setup = getMagazzinoSetupObj();
  const imb = setup.imballiPedana.find(i => i.id === imballoId);
  if (!imb) return;
  if (!Array.isArray(imb.compatibileCon)) imb.compatibileCon = [];
  if (checked) {
    if (!imb.compatibileCon.includes(mezzoId)) imb.compatibileCon.push(mezzoId);
  } else {
    if (imb.compatibileCon.length <= 1) {
      if (typeof showToast === 'function') showToast('Ogni cassetta/cartone deve essere compatibile con almeno una pedana.');
      renderMagazzinoSetupPanel();
      return;
    }
    imb.compatibileCon = imb.compatibileCon.filter(id => id !== mezzoId);
  }
  window.magazzinoSetup = _ensureMagazzinoSetupIntegrity(setup);
  _saveMagazzinoSetupLocalCache();
  if (typeof markUnsavedChanges === 'function') markUnsavedChanges();
  renderMagazzinoSetupPanel();
}
window.toggleMagImballoCompat = toggleMagImballoCompat;

function addCustomMagImballo() {
  const tipo = document.getElementById('magNewImbTipo')?.value === 'cartone' ? 'cartone' : 'cassetta';
  const nome = (document.getElementById('magNewImbNome')?.value || '').trim();
  const peso = Math.max(0, parseFloat(document.getElementById('magNewImbPeso')?.value) || 0);
  const colli = Math.max(1, parseInt(document.getElementById('magNewImbColli')?.value, 10) || 40);

  if (!nome) {
    if (typeof showToast === 'function') showToast('Inserisci il nome della cassetta o del cartone.');
    return;
  }

  const setup = getMagazzinoSetupObj();
  const pedaneIds = setup.mezziTrasporto.filter(m => m.supportaImballi).map(m => m.id);
  const id = `${tipo}_${Date.now().toString(36)}`;
  setup.imballiPedana.push({
    id,
    tipo,
    nome,
    pesoTaraKg: peso,
    compatibileCon: pedaneIds,
    colliPerPedanaDefault: colli,
    note: tipo === 'cartone' ? 'Cartone caricato su pedana' : 'Cassetta caricata su pedana'
  });

  window._magShowAddImballoForm = false;
  _saveMagazzinoSetupLocalCache();
  if (typeof saveHarvests === 'function') saveHarvests();
  renderMagazzinoSetupPanel();
  if (typeof showToast === 'function') showToast(`${tipo === 'cartone' ? 'Cartone' : 'Cassetta'} "${nome}" aggiunto e salvato!`);
}
window.addCustomMagImballo = addCustomMagImballo;

function deleteMagImballo(imballoId) {
  const setup = getMagazzinoSetupObj();
  if (setup.imballiPedana.length <= 1) {
    if (typeof showToast === 'function') showToast('Deve rimanere almeno un contenitore (cassetta o cartone).');
    return;
  }
  setup.imballiPedana = setup.imballiPedana.filter(i => i.id !== imballoId);
  window.magazzinoSetup = _ensureMagazzinoSetupIntegrity(setup);
  _saveMagazzinoSetupLocalCache();
  if (typeof saveHarvests === 'function') saveHarvests();
  renderMagazzinoSetupPanel();
  if (typeof showToast === 'function') showToast('Contenitore rimosso.');
}
window.deleteMagImballo = deleteMagImballo;

function updateMagProdottoField(cropId, field, value) {
  const setup = getMagazzinoSetupObj();
  if (!setup.prodottiSetup[cropId]) setup.prodottiSetup[cropId] = {};
  const cfg = setup.prodottiSetup[cropId];

  if (field === 'mezzoId') {
    cfg.mezzoId = value;
    const mezzo = setup.mezziTrasporto.find(m => m.id === value);
    if (mezzo && !mezzo.supportaImballi) {
      cfg.imballoId = null;
      cfg.colliPerMezzo = 1;
      // Se passa a Bin da un peso da cassetta piccolo, suggerisce peso da bin realistico
      if ((Number(cfg.pesoNettoPerColloKg) || 0) < 50) {
        cfg.pesoNettoPerColloKg = 250.0;
      }
    } else {
      const compat = setup.imballiPedana.filter(i => !Array.isArray(i.compatibileCon) || i.compatibileCon.includes(value));
      if (!cfg.imballoId || !compat.some(i => i.id === cfg.imballoId)) {
        cfg.imballoId = compat[0] ? compat[0].id : (setup.imballiPedana[0]?.id || null);
      }
      const chosenImb = setup.imballiPedana.find(i => i.id === cfg.imballoId);
      if ((parseInt(cfg.colliPerMezzo, 10) || 1) <= 1) {
        cfg.colliPerMezzo = chosenImb ? chosenImb.colliPerPedanaDefault : 40;
      }
      // Se passa da Bin a Pedana con peso netto altissimo da bin, riporta al peso collo della coltura
      if ((Number(cfg.pesoNettoPerColloKg) || 0) > 60) {
        const crop = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests.find(c => c.id === cropId) : null;
        cfg.pesoNettoPerColloKg = (crop && Number(crop.harvestContainerWeight) <= 40) ? Number(crop.harvestContainerWeight) : 5.0;
      }
    }
    _saveMagazzinoSetupLocalCache();
    if (typeof markUnsavedChanges === 'function') markUnsavedChanges();
    renderMagazzinoSetupPanel();
    return;
  }

  if (field === 'imballoId') {
    cfg.imballoId = value;
    const imb = setup.imballiPedana.find(i => i.id === value);
    if (imb && (!cfg.colliPerMezzo || cfg.colliPerMezzo <= 1)) {
      cfg.colliPerMezzo = imb.colliPerPedanaDefault;
    }
    _saveMagazzinoSetupLocalCache();
    if (typeof markUnsavedChanges === 'function') markUnsavedChanges();
    renderMagazzinoSetupPanel();
    return;
  }

  if (field === 'colliPerMezzo') {
    cfg.colliPerMezzo = Math.max(1, parseInt(value, 10) || 1);
  } else if (field === 'pesoNettoPerColloKg') {
    cfg.pesoNettoPerColloKg = Math.max(0.1, parseFloat(value) || 0.1);
  }

  _saveMagazzinoSetupLocalCache();
  if (typeof markUnsavedChanges === 'function') markUnsavedChanges();

  const cell = document.getElementById('magProdSummary_' + cropId);
  if (cell) cell.innerHTML = _renderMagProdSummaryHtml(computeProductLoadBreakdown(cropId));
  _refreshMagCalcResult();
}
window.updateMagProdottoField = updateMagProdottoField;

function onMagCalcCropChange(cropId) {
  const bd = computeProductLoadBreakdown(cropId);
  window._magCalcState = {
    cropId,
    mezzoId: bd.mezzo ? bd.mezzo.id : 'pedana_epal',
    numeroMezzi: 1,
    imballoId: bd.imballo ? bd.imballo.id : (getMagazzinoSetupObj().imballiPedana[0]?.id || ''),
    numeroColli: bd.isBin ? 0 : bd.colli,
    pesoLordoKg: bd.pesoLordoAtteso
  };
  renderMagazzinoSetupPanel();
}
window.onMagCalcCropChange = onMagCalcCropChange;

function onMagCalcInputChange() {
  window._magCalcState = {
    cropId: document.getElementById('magCalcCrop')?.value || '',
    mezzoId: document.getElementById('magCalcMezzo')?.value || 'pedana_epal',
    numeroMezzi: Math.max(1, parseInt(document.getElementById('magCalcNumMezzi')?.value, 10) || 1),
    imballoId: document.getElementById('magCalcImballo')?.value || '',
    numeroColli: Math.max(0, parseInt(document.getElementById('magCalcNumColli')?.value, 10) || 0),
    pesoLordoKg: Math.max(0, parseFloat(document.getElementById('magCalcLordo')?.value) || 0)
  };
  _refreshMagCalcResult();
}
window.onMagCalcInputChange = onMagCalcInputChange;

function resetMagazzinoSetupDefaults() {
  window.magazzinoSetup = _ensureMagazzinoSetupIntegrity(_cloneMagObj(DEFAULT_MAGAZZINO_SETUP));
  window._magCalcState = null;
  _saveMagazzinoSetupLocalCache();
  if (typeof saveHarvests === 'function') saveHarvests();
  renderMagazzinoSetupPanel();
  if (typeof showToast === 'function') showToast('Setup pesi magazzino ripristinato ai valori standard!');
}
window.resetMagazzinoSetupDefaults = resetMagazzinoSetupDefaults;

function openMagazzinoSetupFromAnywhere() {
  if (typeof openSectorById === 'function') {
    openSectorById('magazzino');
  }
  openMagazzinoSection('setup');
}
window.openMagazzinoSetupFromAnywhere = openMagazzinoSetupFromAnywhere;

// ============================================================================
// FRIGORIFERO & NAVIGAZIONE SETTORE MAGAZZINO
// ============================================================================

function _renderMagFrigoFilters() {
  const filtersEl = document.getElementById('magFrigoCellFilters');
  if (filtersEl) filtersEl.innerHTML = '';
  const tbody = document.getElementById('magFrigoTableBody');
  if (!tbody) return;
  Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
    tr.style.display = '';
  });
}

function filtraCellaFrigoMagazzino(cella) {
  window._selectedMagFrigoCell = cella || 'ALL';
  _renderMagFrigoFilters();
}
window.filtraCellaFrigoMagazzino = filtraCellaFrigoMagazzino;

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
  const tbody = document.getElementById('magFrigoTableBody');
  if (tbody) {
    Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
      const tds = tr.querySelectorAll('td');
      if (tds.length < 3) return;
      const prodLabel = (tds[0].textContent || '').trim();
      const qtyTxt = (tds[2].textContent || '').trim();
      const mKg = qtyTxt.match(/\(([\d.,]+)\s*kg/i);
      const kg = mKg ? parseFloat(mKg[1].replace(/\./g, '').replace(',', '.')) || 0 : 0;
      const key = prodLabel.replace(/^[^\wÀ-ú]+/, '').trim().toLowerCase();
      if (key) stockMap[key] = { label: prodLabel, kg };
    });
  }
  // Sottrai grezzo già impegnato o scaricato dalle lavorazioni
  _getMagLavorazioniList().forEach(o => {
    if (!o || !Array.isArray(o.righe)) return;
    const stato = o.stato || 'da_lavorare';
    const consumedKg = Number(o.pesoGrezzoPrelevatoKg) || Number(o.pesoNettoLavoratoKg) || 0;
    if (stato === 'da_lavorare' || consumedKg <= 0) return;
    const firstProd = String((o.righe[0] && o.righe[0].prodotto) || '').trim().toLowerCase();
    const matchedKey = Object.keys(stockMap).find(k => k.includes(firstProd) || firstProd.includes(k));
    if (matchedKey) {
      stockMap[matchedKey].kg = Math.max(0, Number((stockMap[matchedKey].kg - consumedKg).toFixed(2)));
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

  const cliente = (cliEl && cliEl.value || '').trim();
  if (!cliente) {
    if (typeof showToast === 'function') showToast('Inserisci il nome del cliente');
    return;
  }
  const payload = {
    cliente,
    dataConsegna: (dateEl && dateEl.value) || _getTodayIsoLocalMag(),
    prodotto: (prodEl && prodEl.value) || 'Fragole',
    colli: Math.max(0, parseInt((colliEl && colliEl.value) || '0', 10) || 0),
    imballo: (imbEl && imbEl.value) || 'Cassette / Cartoni',
    pesoRichiestoKg: Math.max(0, parseFloat((kgEl && kgEl.value) || '0') || 0),
    note: (noteEl && noteEl.value || '').trim(),
    canale: 'Telegram Commerciale'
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
      window._magShowNewOrdineForm = false;
      renderMagLavorazioniPanel();
      _updateMagLavorazioniBadge();
      const sentTxt = data.telegram && data.telegram.sent
        ? `Ordine inviato su Telegram Magazzino (${data.telegram.recipients} destinatari)!`
        : 'Ordine salvato in Lavorazioni (configura Bot Magazzino per la notifica Telegram).';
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

  const readyList = list.filter(o => o.stato === 'pronto_spedizione');
  const readyNettoKg = readyList.reduce((acc, o) => acc + (Number(o.pesoNettoLavoratoKg) || Number(o.pesoRichiestoTotKg) || 0), 0);
  const readyScartoKg = readyList.reduce((acc, o) => acc + (Number(o.pesoScartoKg) || 0), 0);

  // HUB A 2 CARD: 1) Lavorazioni in Preparazione | 2) Lavorazioni Pronte per la Spedizione
  if (window._selectedMagLavSub === null) {
    cont.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(360px, 1fr)); gap:22px; margin-top:8px;">
        <button type="button" onclick="openMagLavorazioniSub('preparazione')"
          style="text-align:left; background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(16,185,129,0.42); border-radius:18px; padding:28px 26px; cursor:pointer; display:flex; flex-direction:column; justify-content:space-between; gap:22px; min-height:240px; transition:all 0.22s ease; box-shadow:0 12px 32px rgba(0,0,0,0.38);"
          onmouseenter="this.style.borderColor='#34D399'; this.style.transform='translateY(-3px)'; this.style.boxShadow='0 18px 40px rgba(16,185,129,0.22)';"
          onmouseleave="this.style.borderColor='rgba(16,185,129,0.42)'; this.style.transform='translateY(0)'; this.style.boxShadow='0 12px 32px rgba(0,0,0,0.38)';"
        >
          <div style="display:flex; align-items:flex-start; gap:18px;">
            <div style="width:64px; height:64px; flex-shrink:0; border-radius:16px; background:rgba(16,185,129,0.16); border:1.5px solid rgba(52,211,153,0.45); display:flex; align-items:center; justify-content:center; font-size:32px; box-shadow:0 6px 18px rgba(0,0,0,0.3);">
              ⚙️
            </div>
            <div style="min-width:0; flex:1;">
              <span style="display:inline-block; font-size:10.5px; font-weight:850; text-transform:uppercase; letter-spacing:0.6px; color:#34D399; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.35); padding:3px 9px; border-radius:6px; margin-bottom:8px;">
                Sottosezione 1 • Linea &amp; Confezionamento
              </span>
              <h3 style="margin:0 0 8px 0; font-size:22px; font-weight:900; color:#F8FAFC; letter-spacing:-0.3px;">
                ⚙️ Lavorazioni in Preparazione
              </h3>
              <p style="margin:0; font-size:13.5px; color:#94A3B8; line-height:1.55;">
                Ordini ricevuti dal Commerciale su Telegram da lavorare o in corso, con verifica giacenza Cella Frigo, grezzo prelevato, netto lavorato e scarto.
              </p>
            </div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding-top:16px; border-top:1px solid rgba(255,255,255,0.08); flex-wrap:wrap;">
            <span style="font-size:12px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.15); border:1px solid rgba(52,211,153,0.35); padding:5px 11px; border-radius:8px;">
              ⚙️ ${prepList.length} ${prepList.length === 1 ? 'ordine' : 'ordini'} (${_formatMagQli(prepReqKg)})
            </span>
            <span style="font-size:13.5px; font-weight:850; color:#34D399;">
              Apri In Preparazione ➔
            </span>
          </div>
        </button>

        <button type="button" onclick="openMagLavorazioniSub('pronte')"
          style="text-align:left; background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(16,185,129,0.42); border-radius:18px; padding:28px 26px; cursor:pointer; display:flex; flex-direction:column; justify-content:space-between; gap:22px; min-height:240px; transition:all 0.22s ease; box-shadow:0 12px 32px rgba(0,0,0,0.38);"
          onmouseenter="this.style.borderColor='#34D399'; this.style.transform='translateY(-3px)'; this.style.boxShadow='0 18px 40px rgba(16,185,129,0.22)';"
          onmouseleave="this.style.borderColor='rgba(16,185,129,0.42)'; this.style.transform='translateY(0)'; this.style.boxShadow='0 12px 32px rgba(0,0,0,0.38)';"
        >
          <div style="display:flex; align-items:flex-start; gap:18px;">
            <div style="width:64px; height:64px; flex-shrink:0; border-radius:16px; background:rgba(16,185,129,0.16); border:1.5px solid rgba(52,211,153,0.45); display:flex; align-items:center; justify-content:center; font-size:32px; box-shadow:0 6px 18px rgba(0,0,0,0.3);">
              ✅
            </div>
            <div style="min-width:0; flex:1;">
              <span style="display:inline-block; font-size:10.5px; font-weight:850; text-transform:uppercase; letter-spacing:0.6px; color:#34D399; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.35); padding:3px 9px; border-radius:6px; margin-bottom:8px;">
                Sottosezione 2 • Banchina &amp; Carico Mezzi
              </span>
              <h3 style="margin:0 0 8px 0; font-size:22px; font-weight:900; color:#F8FAFC; letter-spacing:-0.3px;">
                ✅ Lavorazioni Pronte per la Spedizione
              </h3>
              <p style="margin:0; font-size:13.5px; color:#94A3B8; line-height:1.55;">
                Ordini per cliente completati e pallettizzati in banchina, con peso netto spedibile, scarto registrato e collegamento diretto a Spedizioni.
              </p>
            </div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding-top:16px; border-top:1px solid rgba(255,255,255,0.08); flex-wrap:wrap;">
            <span style="font-size:12px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.15); border:1px solid rgba(52,211,153,0.35); padding:5px 11px; border-radius:8px;">
              ✅ ${readyList.length} ${readyList.length === 1 ? 'ordine pronto' : 'ordini pronti'} (${_formatMagQli(readyNettoKg)})
            </span>
            <span style="font-size:13.5px; font-weight:850; color:#34D399;">
              Apri Pronte Spedizione ➔
            </span>
          </div>
        </button>
      </div>
    `;
    return;
  }

  // SOTTOSEZIONE 2: LAVORAZIONI PRONTE PER LA SPEDIZIONE
  if (window._selectedMagLavSub === 'pronte') {
    const spedList = Array.isArray(window.spedizioniLive) ? window.spedizioniLive : [];
    cont.innerHTML = `
      <div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi green">
          <div class="kpi-lbl">Ordini Pronti in Banchina</div>
          <div class="kpi-num">${readyList.length}</div>
          <div class="kpi-sub">Collegati al Settore Spedizioni</div>
        </div>
        <div class="kpi teal">
          <div class="kpi-lbl">Peso Netto Spedibile</div>
          <div class="kpi-num">${_formatMagQli(readyNettoKg)}</div>
          <div class="kpi-sub">Totale merce pronta per carico mezzi</div>
        </div>
        <div class="kpi green">
          <div class="kpi-lbl">Scarto di Lavorazione</div>
          <div class="kpi-num" style="color:#FCA5A5;">${_formatMagQli(readyScartoKg)}</div>
          <div class="kpi-sub">Scarto cumulato sulle lavorazioni chiuse</div>
        </div>
      </div>

      ${readyList.length === 0 ? _renderMagLavEmptyBox(
        '✅',
        'Nessuna lavorazione pronta per la spedizione',
        'Quando completi un ordine in "Lavorazioni in Preparazione" (da dashboard o dal Bot Telegram Magazzino), apparirà qui pronto per la spedizione.'
      ) : `
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(380px, 1fr)); gap:16px;">
          ${readyList.map(ord => {
            const grezzoVal = Number(ord.pesoGrezzoPrelevatoKg) || 0;
            const nettoVal = Number(ord.pesoNettoLavoratoKg) || Number(ord.pesoRichiestoTotKg) || 0;
            const scartoVal = Number(ord.pesoScartoKg) || 0;
            const scartoPct = grezzoVal > 0 ? ` (${((scartoVal / grezzoVal) * 100).toFixed(1)}%)` : '';
            const spItem = spedList.find(s => s && s.lavorazioneId === ord.id);
            const spState = spItem ? (spItem.stato || 'prep') : 'prep';
            const spBadge = spState === 'done'
              ? '<span class="badge b-green">🟢 Consegnato</span>'
              : (spState === 'transit'
                ? '<span class="badge b-blue">🚚 In Consegna</span>'
                : '<span class="badge b-amber">📦 Pronto in Banchina</span>');
            const righeHtml = (Array.isArray(ord.righe) ? ord.righe : []).map(r => `
              <span style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#E2E8F0; background:rgba(255,255,255,0.06); padding:4px 9px; border-radius:7px;">
                <strong>${_escapeMagHtml(r.prodotto || 'Prodotto')}</strong>: ${r.colli ? `${r.colli} ${_escapeMagHtml(r.imballo || 'colli')}` : _escapeMagHtml(r.imballo || '')}
              </span>
            `).join('');

            return `
              <div style="background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.58); border-radius:16px; padding:18px 20px; display:flex; flex-direction:column; gap:12px; box-shadow:0 8px 24px rgba(0,0,0,0.28);">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
                  <div>
                    <div style="font-size:16.5px; font-weight:900; color:#F8FAFC;">${_escapeMagHtml(ord.cliente || 'Cliente')}</div>
                    <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">
                      Consegna: <strong style="color:#E2E8F0;">${_escapeMagHtml(ord.dataConsegna || 'Oggi')}</strong> • Mezzo: <strong style="color:#6EE7B7;">${ord.pedane || 1}× ${_escapeMagHtml(ord.mezzoTrasporto || 'Pedana in EPAL')}</strong> (${ord.colli || 0} colli)
                    </div>
                  </div>
                  ${spBadge}
                </div>

                ${righeHtml ? `<div style="display:flex; flex-wrap:wrap; gap:6px;">${righeHtml}</div>` : ''}

                <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; background:rgba(0,0,0,0.24); border:1px solid rgba(52,211,153,0.25); border-radius:12px; padding:12px 14px;">
                  <div>
                    <div style="font-size:10px; font-weight:700; color:#94A3B8; text-transform:uppercase;">Grezzo Cella</div>
                    <div style="font-size:16px; font-weight:850; color:#F8FAFC; margin-top:2px;">${_formatMagQli(grezzoVal)}</div>
                  </div>
                  <div>
                    <div style="font-size:10px; font-weight:700; color:#6EE7B7; text-transform:uppercase;">Netto Spedibile</div>
                    <div style="font-size:16px; font-weight:900; color:#34D399; margin-top:2px;">${_formatMagQli(nettoVal)}</div>
                  </div>
                  <div>
                    <div style="font-size:10px; font-weight:700; color:#FCA5A5; text-transform:uppercase;">Scarto</div>
                    <div style="font-size:16px; font-weight:850; color:#FCA5A5; margin-top:2px;">${_formatMagQli(scartoVal)}${scartoPct}</div>
                  </div>
                </div>

                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:11.5px; color:#94A3B8;">
                  <span>Operatore: <strong style="color:#E2E8F0;">${_escapeMagHtml(ord.operatore || 'Magazzino')}</strong></span>
                </div>

                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding-top:8px; border-top:1px solid rgba(255,255,255,0.08);">
                  <button type="button" onclick="updateMagLavOrder('${_escapeMagHtml(ord.id)}', 'in_lavorazione')" style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#E2E8F0; padding:6px 11px; border-radius:8px; font-size:11.5px; font-weight:750; cursor:pointer;">
                    ↩️ Riapri in Preparazione
                  </button>
                  <button type="button" onclick="document.querySelector('[data-sec=&quot;spedizioni&quot;]') ? document.querySelector('[data-sec=&quot;spedizioni&quot;]').click() : (document.querySelector('[data-sector=&quot;spedizioni&quot;]') && document.querySelector('[data-sector=&quot;spedizioni&quot;]').click())" style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:7px 13px; border-radius:8px; font-size:12px; font-weight:900; cursor:pointer;">
                    🚚 Vedi in Spedizioni ➔
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
    return;
  }

  // SOTTOSEZIONE 1: LAVORAZIONI IN PREPARAZIONE
  const activeFilter = (window._magLavFilter === 'da_lavorare' || window._magLavFilter === 'in_lavorazione')
    ? window._magLavFilter
    : 'all';
  const filteredPrep = prepList.filter(o => {
    const st = o.stato || 'da_lavorare';
    if (activeFilter === 'all') return true;
    return st === activeFilter;
  });

  const pillBtn = (key, label, count) => {
    const isAct = activeFilter === key;
    return `
      <button type="button" onclick="setMagLavFilter('${key}')"
        style="padding:7px 14px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer; border:1px solid ${isAct ? '#34D399' : 'rgba(52,211,153,0.3)'}; background:${isAct ? 'rgba(16,185,129,0.22)' : 'rgba(6,20,13,0.65)'}; color:${isAct ? '#34D399' : '#CBD5E1'};">
        ${label} (${count})
      </button>
    `;
  };

  cont.innerHTML = `
    <div class="kpi-grid" style="margin-bottom:16px;">
      <div class="kpi green">
        <div class="kpi-lbl">Ordini da Lavorare</div>
        <div class="kpi-num">${nTodo}</div>
        <div class="kpi-sub">Inviati dal Commerciale su Telegram</div>
      </div>
      <div class="kpi teal">
        <div class="kpi-lbl">In Lavorazione</div>
        <div class="kpi-num">${nProg}</div>
        <div class="kpi-sub">Confezionamento &amp; pallettizzazione attivi</div>
      </div>
      <div class="kpi green">
        <div class="kpi-lbl">Richiesto in Preparazione</div>
        <div class="kpi-num">${_formatMagQli(prepReqKg)}</div>
        <div class="kpi-sub">Volume totale ordini ancora da chiudere</div>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${pillBtn('all', 'Tutte in Preparazione', prepList.length)}
        ${pillBtn('da_lavorare', 'Da Lavorare', nTodo)}
        ${pillBtn('in_lavorazione', 'In Lavorazione', nProg)}
      </div>
      <button type="button" onclick="toggleMagNewOrdineForm()"
        style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:9px 16px; border-radius:10px; font-size:12.5px; font-weight:900; cursor:pointer; box-shadow:0 6px 18px rgba(16,185,129,0.28);">
        ${window._magShowNewOrdineForm ? '✕ Chiudi Modulo Ordine' : '📤 Nuovo Ordine Commerciale ➔ Telegram Magazzino'}
      </button>
    </div>

    ${window._magShowNewOrdineForm ? `
      <div style="background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.5); border-radius:16px; padding:18px 20px; margin-bottom:18px;">
        <div style="font-size:14.5px; font-weight:850; color:#F8FAFC; margin-bottom:12px;">
          📤 Invia Ordine di Lavorazione al Magazzino via Telegram
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:12px;">
          <div>
            <label style="display:block; font-size:11px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Cliente *</label>
            <input id="magNewLavCliente" type="text" placeholder="Es. Ortofrutta Centrale Srl" style="width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.35); color:white; padding:8px 10px; border-radius:8px; font-size:12.5px;" />
          </div>
          <div>
            <label style="display:block; font-size:11px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Consegna Prevista</label>
            <input id="magNewLavData" type="date" value="${_getTodayIsoLocalMag()}" style="width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.35); color:white; padding:8px 10px; border-radius:8px; font-size:12.5px;" />
          </div>
          <div>
            <label style="display:block; font-size:11px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Prodotto *</label>
            <select id="magNewLavProdotto" style="width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.35); color:white; padding:8px 10px; border-radius:8px; font-size:12.5px;">
              ${cropList.map(c => `<option value="${_escapeMagHtml(c.name || c.id)}">${_escapeMagHtml((c.icon || '') + ' ' + (c.name || c.id))}</option>`).join('')}
            </select>
          </div>
          <div>
            <label style="display:block; font-size:11px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Colli Richiesti</label>
            <input id="magNewLavColli" type="number" min="0" value="60" style="width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.35); color:white; padding:8px 10px; border-radius:8px; font-size:12.5px;" />
          </div>
          <div>
            <label style="display:block; font-size:11px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Imballo</label>
            <input id="magNewLavImballo" type="text" value="Platoncini / Cassette" style="width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.35); color:white; padding:8px 10px; border-radius:8px; font-size:12.5px;" />
          </div>
          <div>
            <label style="display:block; font-size:11px; font-weight:700; color:#94A3B8; margin-bottom:4px;">Peso Richiesto (kg)</label>
            <input id="magNewLavKg" type="number" min="0" step="0.5" value="120" style="width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.35); color:white; padding:8px 10px; border-radius:8px; font-size:12.5px;" />
          </div>
        </div>
        <div style="margin-top:10px; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          <input id="magNewLavNote" type="text" placeholder="Note lavorazione (es. calibro prima scelta, etichetta cliente...)" style="flex:1; min-width:240px; background:#06140D; border:1px solid rgba(52,211,153,0.35); color:white; padding:8px 10px; border-radius:8px; font-size:12.5px;" />
          <button type="button" onclick="submitMagNewOrdineTelegram()" style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:9px 18px; border-radius:9px; font-size:12.5px; font-weight:900; cursor:pointer;">
            📲 Conferma e Invia su Telegram Magazzino
          </button>
        </div>
      </div>
    ` : ''}

    ${filteredPrep.length === 0 ? _renderMagLavEmptyBox(
      '⚙️',
      'Nessuna lavorazione in preparazione',
      'Gli ordini inviati dal Reparto Commerciale via Telegram appaiono qui per il controllo giacenza Cella Frigo, il confezionamento e la registrazione dello scarto.'
    ) : `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(400px, 1fr)); gap:16px;">
        ${filteredPrep.map(ord => {
          const st = ord.stato || 'da_lavorare';
          const avail = _evalOrderCellaAvailability(ord, stockMap);
          const reqQli = _formatMagQli(ord.pesoRichiestoTotKg || 0);
          const grezzoVal = Number(ord.pesoGrezzoPrelevatoKg) || 0;
          const nettoVal = Number(ord.pesoNettoLavoratoKg) || 0;
          const scartoVal = Number(ord.pesoScartoKg) || 0;
          const scartoPct = grezzoVal > 0 ? ` (${((scartoVal / grezzoVal) * 100).toFixed(1)}%)` : '';
          const stBadge = st === 'in_lavorazione'
            ? '<span class="badge b-blue">⚙️ In Lavorazione</span>'
            : '<span class="badge b-amber">⏳ Da Lavorare</span>';
          const righeHtml = (Array.isArray(ord.righe) ? ord.righe : []).map(r => `
            <span style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#E2E8F0; background:rgba(255,255,255,0.06); padding:4px 9px; border-radius:7px;">
              <strong>${_escapeMagHtml(r.prodotto || 'Prodotto')}</strong>: ${r.colli ? `${r.colli} ${_escapeMagHtml(r.imballo || 'colli')}` : _escapeMagHtml(r.imballo || '')} • ${_formatMagQli(r.pesoRichiestoKg || 0)}
            </span>
          `).join('');

          return `
            <div style="background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(16,185,129,0.34); border-radius:16px; padding:18px 20px; display:flex; flex-direction:column; gap:12px; box-shadow:0 8px 24px rgba(0,0,0,0.28);">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
                <div>
                  <div style="font-size:16.5px; font-weight:900; color:#F8FAFC;">${_escapeMagHtml(ord.cliente || 'Cliente')}</div>
                  <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">
                    Consegna: <strong style="color:#E2E8F0;">${_escapeMagHtml(ord.dataConsegna || 'Oggi')}</strong> • 📲 ${_escapeMagHtml(ord.canale || 'Telegram Commerciale')} • Richiesto: <strong style="color:#6EE7B7;">${reqQli}</strong>
                  </div>
                </div>
                <div style="display:flex; flex-direction:column; align-items:flex-end; gap:5px;">
                  ${stBadge}
                  <span class="badge ${avail.badgeClass}" style="font-size:10.5px;">${avail.label}</span>
                </div>
              </div>

              ${righeHtml ? `<div style="display:flex; flex-wrap:wrap; gap:6px;">${righeHtml}</div>` : ''}
              ${ord.note ? `<div style="font-size:11.5px; color:#CBD5E1; background:rgba(0,0,0,0.22); padding:7px 10px; border-radius:8px;">📝 ${_escapeMagHtml(ord.note)}</div>` : ''}

              <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; background:rgba(0,0,0,0.22); border:1px solid rgba(52,211,153,0.2); border-radius:11px; padding:10px 12px;">
                <div>
                  <label style="display:block; font-size:10px; font-weight:700; color:#94A3B8; margin-bottom:3px;">Grezzo Cella (kg)</label>
                  <input id="lavGrezzo_${_escapeMagHtml(ord.id)}" type="number" step="0.5" min="0" value="${grezzoVal || ''}" oninput="updateMagLavWastePreview('${_escapeMagHtml(ord.id)}')" style="width:100%; background:#06140D; border:1px solid rgba(255,255,255,0.16); color:white; padding:6px 8px; border-radius:7px; font-size:12.5px; font-weight:700;" />
                </div>
                <div>
                  <label style="display:block; font-size:10px; font-weight:700; color:#6EE7B7; margin-bottom:3px;">Netto Lavorato (kg)</label>
                  <input id="lavNetto_${_escapeMagHtml(ord.id)}" type="number" step="0.5" min="0" value="${nettoVal || ''}" oninput="updateMagLavWastePreview('${_escapeMagHtml(ord.id)}')" style="width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.4); color:#34D399; padding:6px 8px; border-radius:7px; font-size:12.5px; font-weight:800;" />
                </div>
                <div>
                  <label style="display:block; font-size:10px; font-weight:700; color:#FCA5A5; margin-bottom:3px;">Scarto (kg)</label>
                  <input id="lavScarto_${_escapeMagHtml(ord.id)}" type="number" step="0.5" min="0" value="${scartoVal || ''}" oninput="updateMagLavWastePreview('${_escapeMagHtml(ord.id)}')" style="width:100%; background:#06140D; border:1px solid rgba(248,113,113,0.4); color:#FCA5A5; padding:6px 8px; border-radius:7px; font-size:12.5px; font-weight:800;" />
                </div>
                <div>
                  <label style="display:block; font-size:10px; font-weight:700; color:#94A3B8; margin-bottom:3px;">Pedane</label>
                  <input id="lavPedane_${_escapeMagHtml(ord.id)}" type="number" min="1" value="${ord.pedane || 1}" style="width:100%; background:#06140D; border:1px solid rgba(255,255,255,0.16); color:white; padding:6px 8px; border-radius:7px; font-size:12px;" />
                </div>
                <div>
                  <label style="display:block; font-size:10px; font-weight:700; color:#94A3B8; margin-bottom:3px;">Mezzo</label>
                  <select id="lavMezzo_${_escapeMagHtml(ord.id)}" style="width:100%; background:#06140D; border:1px solid rgba(255,255,255,0.16); color:white; padding:6px 8px; border-radius:7px; font-size:12px;">
                    ${['Pedana in EPAL', 'Pedana Leggera', 'Bin (Cassone)'].map(m => `<option value="${m}" ${(ord.mezzoTrasporto || 'Pedana in EPAL') === m ? 'selected' : ''}>${m}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label style="display:block; font-size:10px; font-weight:700; color:#94A3B8; margin-bottom:3px;">Colli Totali</label>
                  <input id="lavColli_${_escapeMagHtml(ord.id)}" type="number" min="0" value="${ord.colli || 0}" style="width:100%; background:#06140D; border:1px solid rgba(255,255,255,0.16); color:white; padding:6px 8px; border-radius:7px; font-size:12px;" />
                </div>
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:11.5px; color:#94A3B8;">
                <span>Scarto registrato: <strong id="lavScartoLive_${_escapeMagHtml(ord.id)}" style="color:#FCA5A5;">${_formatMagQli(scartoVal)}${scartoPct}</strong></span>
                <span>Operatore: <strong style="color:#E2E8F0;">${_escapeMagHtml(ord.operatore || 'Magazzino')}</strong></span>
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding-top:8px; border-top:1px solid rgba(255,255,255,0.08);">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  <button type="button" onclick="resendMagLavToTelegram('${_escapeMagHtml(ord.id)}')" style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.4); color:#7DD3FC; padding:6px 10px; border-radius:8px; font-size:11.5px; font-weight:750; cursor:pointer;">
                    📲 Invia su Telegram
                  </button>
                  <button type="button" onclick="updateMagLavOrder('${_escapeMagHtml(ord.id)}', null)" style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#E2E8F0; padding:6px 10px; border-radius:8px; font-size:11.5px; font-weight:750; cursor:pointer;">
                    💾 Salva
                  </button>
                  <button type="button" onclick="deleteMagLavOrder('${_escapeMagHtml(ord.id)}')" style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.35); color:#FCA5A5; padding:6px 9px; border-radius:8px; font-size:11.5px; font-weight:750; cursor:pointer;" title="Elimina ordine">
                    🗑️
                  </button>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  ${st === 'da_lavorare' ? `
                    <button type="button" onclick="updateMagLavOrder('${_escapeMagHtml(ord.id)}', 'in_lavorazione')" style="background:rgba(16,185,129,0.2); border:1px solid rgba(52,211,153,0.5); color:#34D399; padding:7px 12px; border-radius:8px; font-size:12px; font-weight:850; cursor:pointer;">
                      ▶ Avvia Lavorazione
                    </button>
                  ` : ''}
                  <button type="button" onclick="updateMagLavOrder('${_escapeMagHtml(ord.id)}', 'pronto_spedizione')" style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:7px 13px; border-radius:8px; font-size:12px; font-weight:900; cursor:pointer;">
                    ✅ Pronto per Spedizione
                  </button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
}
window.renderMagLavorazioniPanel = renderMagLavorazioniPanel;

function _ensureMagazzinoLivePolling() {
  if (window._magazzinoPollTimer) return;
  window._magazzinoPollTimer = setInterval(async () => {
    const sec = document.getElementById('sector-magazzino');
    if (!sec || !sec.classList.contains('active')) return;
    if (typeof fetchLiveTelegramUpdates === 'function') {
      const changed = await fetchLiveTelegramUpdates();
      if (changed) refreshMagazzinoUI();
    }
  }, 4000);
}

function openMagazzinoHub() {
  window._activeMagazzinoSection = 'hub';
  window._selectedMagPesateCropId = null;
  window._selectedMagLavSub = null;
  const hub = document.getElementById('magazzinoHubView');
  const detail = document.getElementById('magazzinoDetailView');
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const saveBtn = document.getElementById('magazzinoHeaderSaveBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');

  if (hub) hub.style.display = 'block';
  if (detail) detail.style.display = 'none';
  if (backBtn) {
    backBtn.style.display = 'none';
    backBtn.textContent = '◀ Torna al Magazzino';
  }
  if (saveBtn) saveBtn.style.display = 'none';
  if (title) title.textContent = '📦 Settore Magazzino';
  if (sub) sub.textContent = 'Scegli una delle tre sezioni per gestire pesate, giacenze in cella frigorifera o lavorazioni ordini dal Commerciale.';

  ['pesate', 'frigo', 'lavorazioni', 'setup'].forEach(k => {
    const p = document.getElementById('magSub_' + k);
    if (p) p.style.display = 'none';
  });

  refreshMagazzinoUI();
  _ensureMagazzinoLivePolling();
}
window.openMagazzinoHub = openMagazzinoHub;

function openMagLavorazioniHub() {
  window._selectedMagLavSub = null;
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');
  if (backBtn) {
    backBtn.style.display = 'inline-flex';
    backBtn.textContent = '◀ Torna al Magazzino';
  }
  if (title) title.textContent = '📦 Magazzino — Lavorazioni';
  if (sub) sub.textContent = 'Scegli una sottosezione: gestisci gli ordini in preparazione oppure controlla le lavorazioni pronte per la spedizione.';
  renderMagLavorazioniPanel();
}
window.openMagLavorazioniHub = openMagLavorazioniHub;

function openMagLavorazioniSub(subKey) {
  window._selectedMagLavSub = (subKey === 'pronte') ? 'pronte' : 'preparazione';
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');
  if (backBtn) {
    backBtn.style.display = 'inline-flex';
    backBtn.textContent = '◀ Torna a Lavorazioni';
  }
  if (window._selectedMagLavSub === 'pronte') {
    if (title) title.textContent = '✅ Lavorazioni — Pronte per la Spedizione';
    if (sub) sub.textContent = 'Ordini completati in banchina, pronti per il carico mezzi e collegati al Settore Spedizioni.';
  } else {
    if (title) title.textContent = '⚙️ Lavorazioni — In Preparazione';
    if (sub) sub.textContent = 'Ordini ricevuti dal Commerciale via Telegram con verifica Cella Frigo, lavorazione e registrazione scarto.';
  }
  renderMagLavorazioniPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openMagLavorazioniSub = openMagLavorazioniSub;

function openMagPesateProductsHub() {
  window._selectedMagPesateCropId = null;
  const prodHub = document.getElementById('magPesateProductsHubView');
  const prodDetail = document.getElementById('magPesateDetailPanel');
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');

  if (prodHub) prodHub.style.display = 'block';
  if (prodDetail) prodDetail.style.display = 'none';
  if (backBtn) {
    backBtn.style.display = 'inline-flex';
    backBtn.textContent = '◀ Torna al Magazzino';
  }
  if (title) title.textContent = '⚖️ Magazzino — Pesate per Prodotto';
  if (sub) sub.textContent = 'Seleziona il prodotto da pesare per aprire il registro delle pesate ricevute via Telegram.';

  _renderMagPesateProductsHub();
}
window.openMagPesateProductsHub = openMagPesateProductsHub;

function openMagPesateProductDetail(cropId) {
  window._selectedMagPesateCropId = cropId || 'ALL';
  const prodHub = document.getElementById('magPesateProductsHubView');
  const prodDetail = document.getElementById('magPesateDetailPanel');
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');

  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const crop = (window._selectedMagPesateCropId !== 'ALL')
    ? cropList.find(c => c.id === window._selectedMagPesateCropId)
    : null;

  if (prodHub) prodHub.style.display = 'none';
  if (prodDetail) prodDetail.style.display = 'block';
  if (backBtn) {
    backBtn.style.display = 'inline-flex';
    backBtn.textContent = '◀ Torna ai Prodotti da Pesare';
  }
  if (crop) {
    if (title) title.textContent = `⚖️ Pesate — ${crop.icon || '🌱'} ${crop.name}`;
    if (sub) sub.textContent = `Registro delle pesate comunicate via Telegram per ${crop.name}.`;
  } else {
    if (title) title.textContent = '⚖️ Pesate — Tutti i Prodotti';
    if (sub) sub.textContent = 'Registro complessivo di tutte le pesate comunicate via Telegram dai magazzinieri e mulettisti.';
  }

  _renderMagPesateLivePanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openMagPesateProductDetail = openMagPesateProductDetail;

function handleMagazzinoHeaderBack() {
  if (window._activeMagazzinoSection === 'pesate' && window._selectedMagPesateCropId !== null) {
    openMagPesateProductsHub();
  } else if (window._activeMagazzinoSection === 'lavorazioni' && window._selectedMagLavSub !== null) {
    openMagLavorazioniHub();
  } else {
    openMagazzinoHub();
  }
}
window.handleMagazzinoHeaderBack = handleMagazzinoHeaderBack;

function openMagazzinoSection(sectionKey) {
  const key = (sectionKey === 'frigo' || sectionKey === 'lavorazioni' || sectionKey === 'setup') ? sectionKey : 'pesate';
  window._activeMagazzinoSection = key;

  const hub = document.getElementById('magazzinoHubView');
  const detail = document.getElementById('magazzinoDetailView');
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const saveBtn = document.getElementById('magazzinoHeaderSaveBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');

  if (hub) hub.style.display = 'none';
  if (detail) detail.style.display = 'block';
  if (backBtn) {
    backBtn.style.display = 'inline-flex';
    backBtn.textContent = '◀ Torna al Magazzino';
  }
  if (saveBtn) saveBtn.style.display = (key === 'setup') ? 'inline-flex' : 'none';

  ['pesate', 'frigo', 'lavorazioni', 'setup'].forEach(k => {
    const p = document.getElementById('magSub_' + k);
    if (p) p.style.display = (k === key) ? 'block' : 'none';
  });

  if (key === 'pesate') {
    openMagPesateProductsHub();
  } else if (key === 'frigo') {
    if (title) title.textContent = '❄️ Magazzino — Stoccaggio in Frigorifero';
    if (sub) sub.textContent = 'Giacenze live nella cella frigorifera per prodotto.';
  } else if (key === 'lavorazioni') {
    openMagLavorazioniHub();
  } else {
    if (title) title.textContent = '⚙️ Magazzino — Setup Pesi & Tare Trasporto';
    if (sub) sub.textContent = 'Livello 1: Pedana EPAL / Pedana Leggera / Bin • Livello 2: Cassetta o Cartone su pedana • Livello 3: Prodotto.';
    renderMagazzinoSetupPanel();
  }

  refreshMagazzinoUI();
  _ensureMagazzinoLivePolling();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openMagazzinoSection = openMagazzinoSection;

function refreshMagazzinoUI() {
  _renderMagPesateLivePanel();
  _renderMagFrigoFilters();
  _updateMagSetupBadges();
  _updateMagLavorazioniBadge();
  if (window._activeMagazzinoSection === 'lavorazioni') {
    const lavCont = document.getElementById('magLavorazioniContainer');
    const activeEl = document.activeElement;
    const isEditingLav = lavCont && activeEl && lavCont.contains(activeEl) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(activeEl.tagName);
    if (!isEditingLav) {
      renderMagLavorazioniPanel();
    }
  }
  if (window._activeMagazzinoSection === 'setup') {
    // Non sovrascrive se l'utente sta digitando in un input dentro #magazzinoSetupContainer
    const cont = document.getElementById('magazzinoSetupContainer');
    const activeEl = document.activeElement;
    const isEditingInside = cont && activeEl && cont.contains(activeEl) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(activeEl.tagName);
    if (!isEditingInside) {
      renderMagazzinoSetupPanel();
    }
  }
}
window.refreshMagazzinoUI = refreshMagazzinoUI;
