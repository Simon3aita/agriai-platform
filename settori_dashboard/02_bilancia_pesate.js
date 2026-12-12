/**
 * AiGrario — Dashboard Titolare
 * Modulo: 02_bilancia_pesate.js
 * Settore: ⚖️ Bilancia - Pesate (sector-magazzino)
 * Descrizione: Pesate via Telegram, stato/helper condivisi Magazzino e orchestratore sezioni.
 */

window._activeMagazzinoSection = 'hub';
window._selectedMagPesateCropId = null;
window._selectedMagFrigoSub = null;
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

function _kgToQliRounded(kg) {
  const n = Number(kg) || 0;
  return Math.round((n * 10) + (n >= 0 ? 1e-9 : -1e-9)) / 1000;
}

function _formatMagQli(kg) {
  const qli = _kgToQliRounded(kg);
  return `${qli.toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} Q.li`;
}

function _formatMagTaraKg(kg) {
  const n = Number(kg) || 0;
  const isInt = Math.abs(n - Math.round(n)) < 0.001;
  return `${n.toLocaleString('it-IT', { minimumFractionDigits: isInt ? 0 : 1, maximumFractionDigits: 2 })} kg`;
}


function _matchesMagCrop(rawText, crop) {
  if (!crop) return true;
  const txt = String(rawText || '').trim().toLowerCase();
  if (!txt) return false;
  const cid = String(crop.id || '').toLowerCase();
  const cname = String(crop.name || '').toLowerCase();

  // Match esatto prioritario
  if (cname && txt === cname) return true;
  if (cid && txt === cid) return true;

  // Disambiguazioni per prodotti simili e varietà
  if (cid === 'fragole' || cname === 'fragole') {
    if (txt.includes('industria')) return false;
    return txt.includes('fragol');
  }
  if (cid === 'fragole_industria' || (cname.includes('fragol') && cname.includes('industria'))) {
    return txt.includes('fragole_industria') || (txt.includes('fragol') && txt.includes('industria'));
  }
  if (cname.includes('ciliegin')) {
    return txt.includes('ciliegin');
  }
  if (cid === 'datterino' || cname.includes('datterin')) {
    return txt.includes('datterin');
  }
  if (cid === 'pomodoro_industria' || (cname.includes('pomodor') && cname.includes('industria'))) {
    return txt.includes('pomodoro_industria') || (txt.includes('pomodor') && txt.includes('industria'));
  }
  if (cid === 'pomodoro_normale' || cname === 'pomodoro' || cname.startsWith('pomodoro ')) {
    if (txt.includes('datterin') || txt.includes('ciliegin') || txt.includes('industria')) return false;
    return txt === 'pomodoro' || txt === 'pomodori' || txt.includes('pomodoro normale') || txt.includes('tavola');
  }

  if (cname && txt.includes(cname)) return true;
  if (cid && !cid.startsWith('frg_') && !cid.startsWith('prod_') && txt.includes(cid)) return true;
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

  const _resolveRecCropText = (rec) => {
    if (!rec) return '';
    const campoStr = String(rec.campo || '').trim().toLowerCase();
    if (campoStr && typeof farmFields !== 'undefined' && Array.isArray(farmFields)) {
      const fMatch = farmFields.find(f =>
        String(f.name || '').trim().toLowerCase() === campoStr ||
        String(f.id || '').trim().toLowerCase() === campoStr
      );
      if (fMatch && String(fMatch.raccoltoDestinato || '').trim()) {
        return String(fMatch.raccoltoDestinato).trim();
      }
    }
    return String(rec.prodotto || rec.coltura || '').trim();
  };

  const lots = cropObj
    ? allLots.filter(l => l && _matchesMagCrop(_resolveRecCropText(l), cropObj))
    : allLots;

  const pesate = cropObj
    ? allPesate.filter(p => p && _matchesMagCrop(_resolveRecCropText(p), cropObj))
    : allPesate;

  const allMagMsgs = cropObj
    ? allMagMsgsRaw.filter(m => {
        const eff = _resolveRecCropText(m);
        if (eff) return _matchesMagCrop(eff, cropObj);
        return true; // Messaggio generico del Bot Magazzino senza prodotto esplicito: mostralo sempre in chat
      })
    : allMagMsgsRaw;

  const todayLoads = lots.filter(l => l && _isSameDayLocalMag(l.timestamp, todayStr));
  const todayLoadsKg = todayLoads.reduce((acc, l) => acc + (Number(l.kgStimati || l.totalKg) || 0), 0);

  const todayPesate = pesate.filter(p => p && _isSameDayLocalMag(p.timestamp, todayStr));
  const todayPesateLordoKg = todayPesate.reduce((acc, p) => acc + (Number(p.pesoLordo ?? p.pesoNetto) || 0), 0);
  const todayPesateTaraKg = todayPesate.reduce((acc, p) => {
    if (p.tara != null) return acc + (Number(p.tara) || 0);
    const tm = Number(p.taraMezzo ?? p.tara_mezzo_kg) || 0;
    const ti = Number(p.taraImballi ?? p.tara_imballi_kg) || 0;
    return acc + tm + ti;
  }, 0);
  const todayPesateKg = todayPesate.reduce((acc, p) => acc + (Number(p.pesoNetto ?? p.pesoLordo) || 0), 0);
  const totalPesateKg = pesate.reduce((acc, p) => acc + (Number(p.pesoNetto ?? p.pesoLordo) || 0), 0);

  return {
    todayLoads,
    todayLoadsKg,
    allMagMsgs,
    pesate,
    todayPesate,
    todayPesateLordoKg,
    todayPesateTaraKg,
    todayPesateKg,
    totalPesateKg
  };
}

function _renderMagPesateProductsHub() {
  const hubCont = document.getElementById('magPesateProductsHubView');
  if (!hubCont) return;

  const fieldsArr = (typeof farmFields !== 'undefined' && Array.isArray(farmFields)) ? farmFields : [];
  const activeFieldCropNames = new Set(
    fieldsArr
      .map(ff => String((ff && ff.raccoltoDestinato) || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const allHarvests = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const prodList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
  const cropList = Array.from(activeFieldCropNames).map(n => {
    const h = allHarvests.find(c => String((c && c.name) || '').trim().toLowerCase() === n);
    const p = prodList.find(x => String((x && x.name) || '').trim().toLowerCase() === n);
    if (h) return { ...h, icon: (p && p.icon) || h.icon || '🌱' };
    if (p) return { id: p.id, name: p.name, icon: p.icon || '🌱' };
    return { id: 'fld_' + n, name: n.charAt(0).toUpperCase() + n.slice(1), icon: '🌱' };
  }).sort((a, b) =>
    String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'it', { sensitivity: 'base' })
  );

  hubCont.innerHTML = `
    ${cropList.length === 0 ? `
      <div class="card" style="text-align:center; padding:28px; color:#94A3B8;">
        Nessun prodotto attualmente in raccolta nei campi. Assegna i raccolti ai campi in <strong>Raccolta nei Campi Aziendali → Campi in Raccolta</strong>.
      </div>
    ` : `
      <!-- Tabella Prodotti Magazzino -->
      <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; overflow-x: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.35);">
        <table style="width: 100%; border-collapse: collapse; min-width: 700px; text-align: left;">
          <thead>
            <tr style="background: rgba(0,0,0,0.35); border-bottom: 1px solid rgba(52,211,153,0.22);">
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Prodotto</th>
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Campo di Raccolta</th>
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap; text-align: right;">Peso Lordo</th>
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap; text-align: right;">Tara</th>
              <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap; text-align: right;">Peso Netto</th>
            </tr>
          </thead>
          <tbody>
            ${cropList.map(crop => {
              const st = _getMagazzinoLiveStats(crop);
              const cropKey = String((crop && crop.name) || '').trim().toLowerCase();
              const campiNomi = fieldsArr
                .filter(ff => String((ff && ff.raccoltoDestinato) || '').trim().toLowerCase() === cropKey)
                .map(ff => ff.name)
                .filter(Boolean);
              const campoLabel = campiNomi.length > 0 ? campiNomi.join(', ') : '—';
              const tareRowsOv = (typeof _getMagTareRows === 'function') ? (_getMagTareRows() || []) : [];
              const trOv = tareRowsOv.find(r => String((r && r.prodotto) || '').trim().toLowerCase() === cropKey);
              let ovTaraKg = 0;
              let ovPedane = 0;
              let ovCasse = 0;
              let ovBins = 0;
              (st.todayPesate || []).forEach(p => {
                const nm = Number(p.numeroMezzi) || (p.mezzoTrasporto ? 1 : 0);
                const nc = Number(p.unita) || 0;
                const isB = /bin|casson/i.test(String(p.mezzoTrasporto || p.contenitore || ''));
                if (isB) ovBins += (nm || nc || 1);
                else {
                  ovPedane += (nm || 1);
                  ovCasse += nc;
                }
                let pt = Number(p.tara) || ((Number(p.taraMezzo) || 0) + (Number(p.taraImballi) || 0));
                if (pt <= 0) {
                  if (isB) {
                    const bUnit = (trOv && Number(trOv.taraBinsKg || trOv.taraContenitoreKg) > 0) ? Number(trOv.taraBinsKg || trOv.taraContenitoreKg) : 35;
                    pt = (nm || nc || 1) * bUnit;
                  } else {
                    const pUnit = (trOv && Number(trOv.taraMezzoKg) > 0) ? Number(trOv.taraMezzoKg) : 15;
                    const cUnit = (trOv && Number(trOv.taraContenitoreKg) > 0) ? Number(trOv.taraContenitoreKg) : 1.5;
                    pt = (nm || 1) * pUnit + nc * cUnit;
                  }
                }
                ovTaraKg += pt;
              });
              const ovNettoKg = Number(st.todayPesateKg) || 0;
              const ovLordoKg = Math.max(Number(st.todayPesateLordoKg) || 0, ovNettoKg + ovTaraKg);
              const qliLordoTxt = _formatMagQli(ovLordoKg);
              const qliTaraTxt = _formatMagQli(ovTaraKg);
              const qliTodayTxt = _formatMagQli(ovNettoKg);
              const taraParts = [];
              if (ovPedane > 0) taraParts.push(`${ovPedane} ${ovPedane === 1 ? 'pedana' : 'pedane'}`);
              if (ovCasse > 0) taraParts.push(`${ovCasse} casse`);
              if (ovBins > 0) taraParts.push(`${ovBins} ${ovBins === 1 ? 'bin' : 'bins'}`);
              const taraSubTxt = taraParts.join(' • ');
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
                  <td style="padding: 13px 16px; font-size: 13.5px; font-weight: 750; color: #CBD5E1; white-space: nowrap;">
                    🗺️ ${_escapeMagHtml(campoLabel)}
                  </td>
                  <td style="padding: 13px 16px; text-align: right; white-space: nowrap;">
                    <span style="font-size: 15px; font-weight: 800; color: #E2E8F0;">${qliLordoTxt}</span>
                  </td>
                  <td style="padding: 13px 16px; text-align: right; white-space: nowrap;">
                    <div style="font-size: 14.5px; font-weight: 800; color: ${ovTaraKg > 0 ? '#FBBF24' : '#94A3B8'};">${qliTaraTxt}</div>
                    ${taraSubTxt ? `<div style="font-size: 10.5px; color: #94A3B8; font-weight: 700; margin-top: 2px;">${taraSubTxt}</div>` : ''}
                  </td>
                  <td style="padding: 13px 16px; text-align: right; white-space: nowrap;">
                    <span style="font-size: 17px; font-weight: 900; color: #34D399;">${qliTodayTxt}</span>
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
  const frigoHdrBtnP = document.getElementById('magFrigoHeaderEditBtn');
  if (frigoHdrBtnP) frigoHdrBtnP.style.display = 'none';
  _ensureMagazzinoLivePolling();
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
    chatSubEl.textContent = magNames.length > 0 ? magNames.join(', ') : '';
    chatSubEl.style.display = magNames.length > 0 ? '' : 'none';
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
          <div style="font-size:14px; font-weight:800; color:white;">In attesa di messaggi Telegram</div>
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
        const botReply = botReplyRaw
          ? _escapeMagHtml(botReplyRaw)
              .replace(/&lt;(\/?)(b|i|strong|em)&gt;/gi, '<$1$2>')
              .replace(/\n/g, '<br>')
          : '';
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
                  <span>🤖 AiGrario</span>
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
      <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left; table-layout:fixed;">
        <colgroup>
          <col style="width:11%;">
          <col style="width:16%;">
          <col style="width:20%;">
          <col style="width:31%;">
          <col style="width:14%;">
          <col style="width:8%;">
        </colgroup>
        <thead style="position:sticky; top:0; z-index:2;">
          <tr style="background:#0F172A; color:#94A3B8; font-weight:700; border-bottom:1px solid rgba(255,255,255,0.1); font-size:11px; text-transform:uppercase; letter-spacing:0.4px;">
            <th style="padding:10px 10px;">Ora / Data</th>
            <th style="padding:10px 10px;">Campo di Provenienza</th>
            <th style="padding:10px 10px;">Mezzo / Colli</th>
            <th style="padding:10px 10px;">Tara</th>
            <th style="padding:10px 10px; text-align:right;">Peso Netto</th>
            <th style="padding:10px 8px; text-align:right;"></th>
          </tr>
        </thead>
        <tbody>
          ${pesate.length === 0 ? `
            <tr>
              <td colspan="6" style="text-align:center; padding:32px 16px; color:#94A3B8;">
                <div style="font-size:24px; margin-bottom:6px;">⚖️</div>
                <div style="font-weight:700; color:white; font-size:13px;">Nessuna pesata registrata${selectedCrop ? ` per ${_escapeMagHtml(selectedCrop.name || selectedCrop.id)}` : ''}</div>
                <div style="font-size:11.5px; margin-top:3px; color:#94A3B8;">Quando il magazziniere o mulettista invia un messaggio o nota vocale a Telegram, la pesata apparirà qui.</div>
              </td>
            </tr>
          ` : pesate.slice(0, 40).map((p, idx) => {
            const dt = p.timestamp ? new Date(p.timestamp) : null;
            const ora = (dt && !isNaN(dt.getTime())) ? dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '--:--';
            const data = (dt && !isNaN(dt.getTime())) ? dt.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '';
            const campoOriginTxt = p.campo ? _escapeMagHtml(p.campo) : '—';
            const shortMezzo = (raw) => {
              const s = String(raw || '').trim();
              const low = s.toLowerCase();
              if (low.includes('pedan')) return 'Pedana';
              if (low.includes('bin')) return 'Bin';
              return s;
            };
            const shortCont = (raw) => {
              const s = String(raw || '').trim();
              const low = s.toLowerCase();
              if (low.includes('cass')) return 'Cassetta';
              if (low.includes('carton')) return 'Cartone';
              if (low.includes('bin')) return 'Bin';
              return s || 'Cassetta';
            };
            const mezzoStr = p.mezzoTrasporto
              ? `${p.numeroMezzi && Number(p.numeroMezzi) > 1 ? `${p.numeroMezzi}× ` : ''}${_escapeMagHtml(shortMezzo(p.mezzoTrasporto))}`
              : '';
            const colliStr = p.unita
              ? `${p.unita} ${_escapeMagHtml(shortCont(p.contenitore))}`
              : '';
            const lordoTxt = p.pesoLordo != null ? _formatMagQli(p.pesoLordo) : '—';

            // Snapshot storico congelato: se la pesata ha i valori salvati (snapshotLocked o taraMezzo/taraImballi),
            // mostra sempre i dati memorizzati al momento della pesata senza ricalcolarli con eventuali modifiche successive
            const numMezzi = Number(p.numeroMezzi) || (p.mezzoTrasporto ? 1 : 0);
            const numColli = Number(p.unita) || 0;
            const isBinsRow = /bin|casson/i.test(String(p.mezzoTrasporto || p.contenitore || ''));
            let pesoPedaneKg = p.taraMezzo != null ? Number(p.taraMezzo) : (p.tara_mezzo_kg != null ? Number(p.tara_mezzo_kg) : 0);
            let pesoCassetteKg = p.taraImballi != null ? Number(p.taraImballi) : (p.tara_imballi_kg != null ? Number(p.tara_imballi_kg) : 0);
            let taraTotKg = p.tara != null ? Number(p.tara) : Number((pesoPedaneKg + pesoCassetteKg).toFixed(2));
            let usedLiveTareConfig = false;

            if (taraTotKg <= 0) {
              const tareRows = (typeof _getMagTareRows === 'function') ? (_getMagTareRows() || []) : [];
              const prodLow = String(p.prodotto || (selectedCrop && selectedCrop.name) || '').trim().toLowerCase();
              const _prodMatch = (a, b) => {
                if (!a || !b) return false;
                if (a === b || a.includes(b) || b.includes(a)) return true;
                return a.length >= 4 && b.length >= 4 && a.slice(0, -1) === b.slice(0, -1);
              };
              const tr = tareRows.find(r => {
                if (!r || !_prodMatch(String(r.prodotto || '').trim().toLowerCase(), prodLow)) return false;
                const rIsBin = /bns|bnz|bin|casson/i.test(String(r.contenitoreTipo || r.contenitore || r.mezzoTipo || ''));
                return rIsBin === isBinsRow;
              }) || tareRows.find(r => r && _prodMatch(String(r.prodotto || '').trim().toLowerCase(), prodLow));
              if (isBinsRow) {
                const nBins = numMezzi || numColli || 1;
                const binUnitTare = (tr && Number(tr.taraBinsKg || tr.taraContenitoreKg) > 0) ? Number(tr.taraBinsKg || tr.taraContenitoreKg) : 35;
                pesoPedaneKg = Number((nBins * binUnitTare).toFixed(2));
                pesoCassetteKg = 0;
                taraTotKg = pesoPedaneKg;
              } else {
                const pedUnit = (tr && Number(tr.taraMezzoKg) > 0) ? Number(tr.taraMezzoKg) : 15;
                const cassUnit = (tr && Number(tr.taraContenitoreKg) > 0) ? Number(tr.taraContenitoreKg) : 1.5;
                pesoPedaneKg = Number(((numMezzi || 1) * pedUnit).toFixed(2));
                pesoCassetteKg = Number((numColli * cassUnit).toFixed(2));
                taraTotKg = Number((pesoPedaneKg + pesoCassetteKg).toFixed(2));
              }
              usedLiveTareConfig = !p.snapshotLocked;
            }
            const nettoKgVal = (usedLiveTareConfig && p.pesoLordo != null)
              ? Math.max(0, Number((Number(p.pesoLordo) - taraTotKg).toFixed(2)))
              : (p.pesoNetto != null ? Number(p.pesoNetto) : null);
            const netto = nettoKgVal != null ? _formatMagQli(nettoKgVal) : '—';
            const taraCellHtml = isBinsRow
              ? `<div style="font-size:12px; font-weight:800; color:white;">Peso bins: ${_formatMagTaraKg(taraTotKg)}</div>`
              : `
                <div style="font-size:12px; font-weight:800; color:white;">Peso pedane: ${_formatMagTaraKg(pesoPedaneKg)}</div>
                <div style="font-size:12px; font-weight:700; color:#CBD5E1; margin-top:2px;">Peso cassette: ${_formatMagTaraKg(pesoCassetteKg)}</div>
                <div style="font-size:10.5px; font-weight:600; color:#94A3B8; margin-top:3px;">Totale: ${_formatMagTaraKg(taraTotKg)}</div>
              `;
            return `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.05); background:${idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)'};">
                <td style="padding:10px 10px; font-weight:700; color:white; white-space:nowrap;">
                  <div>${ora}</div>
                  <div style="font-size:10.5px; color:#94A3B8;">${data}</div>
                </td>
                <td style="padding:10px 12px; font-weight:700; color:white; white-space:normal; word-break:break-word; line-height:1.3; min-width:110px; max-width:160px;">
                  ${campoOriginTxt}
                </td>
                <td style="padding:10px 12px; font-weight:800; color:white; white-space:normal; line-height:1.3; min-width:95px;">
                  ${mezzoStr ? `<div>${mezzoStr}</div>` : ''}
                  ${colliStr ? `<div style="margin-top:2px; color:#CBD5E1; font-weight:700;">${colliStr}</div>` : ''}
                  ${(!mezzoStr && !colliStr) ? `<div>${_escapeMagHtml(p.prodotto || 'Merce')}</div>` : ''}
                </td>
                <td style="padding:10px 12px; color:white; white-space:normal; line-height:1.3;">
                  ${taraCellHtml}
                </td>
                <td style="padding:10px 10px; font-weight:800; color:#FCD34D; white-space:nowrap; text-align:right;">
                  ${netto}
                </td>
                <td style="padding:10px 8px; text-align:right; white-space:nowrap;">
                  <button type="button" onclick="eliminaSingolaPesataMagazzino('${_escapeMagHtml(p.id || '')}')" title="Elimina questa pesata"
                    style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#F87171; border-radius:6px; padding:4px 7px; font-size:11.5px; cursor:pointer;">🗑</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }
}


async function eliminaSingolaPesataMagazzino(pesataId) {
  if (!pesataId) return;
  if (!window.confirm('Eliminare questa pesata dal registro?')) return;
  try {
    const resp = await fetch('/api/magazzino/pesate/elimina', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pesataId })
    });
    const data = await resp.json();
    if (data && data.ok) {
      window.pesateMagazzino = Array.isArray(data.pesateMagazzino) ? data.pesateMagazzino : [];
      refreshMagazzinoUI();
      if (typeof showToast === 'function') showToast('Pesata eliminata.');
    }
  } catch (err) {
    console.error('Errore eliminazione pesata:', err);
  }
}
window.eliminaSingolaPesataMagazzino = eliminaSingolaPesataMagazzino;

async function cancellaRegistroPesateMagazzino() {
  const cropList = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  const selectedCrop = (window._selectedMagPesateCropId && window._selectedMagPesateCropId !== 'ALL')
    ? (cropList.find(c => c.id === window._selectedMagPesateCropId) || null)
    : null;
  const stats = _getMagazzinoLiveStats(selectedCrop);
  const pesateList = stats.pesate || [];
  if (pesateList.length === 0) {
    if (typeof showToast === 'function') showToast('Il registro è già vuoto.');
    return;
  }
  const label = selectedCrop ? ` di ${selectedCrop.name || selectedCrop.id}` : '';
  if (!window.confirm(`Sei sicuro di voler cancellare tutte le ${pesateList.length} pesate${label} dal registro?`)) return;
  const ids = pesateList.map(p => p && p.id).filter(Boolean);
  try {
    const resp = await fetch('/api/magazzino/pesate/elimina', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearAll: true, ids })
    });
    const data = await resp.json();
    if (data && data.ok) {
      window.pesateMagazzino = Array.isArray(data.pesateMagazzino) ? data.pesateMagazzino : [];
      refreshMagazzinoUI();
      if (typeof showToast === 'function') showToast('Registro pesate svuotato.');
    }
  } catch (err) {
    console.error('Errore svuotamento registro pesate:', err);
  }
}
window.cancellaRegistroPesateMagazzino = cancellaRegistroPesateMagazzino;

async function svuotaChatMagazzino() {
  if (!window.confirm('Sei sicuro di voler svuotare tutti i messaggi della Chat Magazzino?')) return;
  const feed = (typeof getRealTelegramFeed === 'function')
    ? getRealTelegramFeed()
    : (Array.isArray(window.telegramFeed) ? window.telegramFeed : []);
  const msgIds = feed
    .filter(m => m && (
      String(m.role || '').toLowerCase() === 'magazzino' ||
      String(m.reparto || '').toLowerCase() === 'magazzino' ||
      String(m.channel || '').toLowerCase().includes('magazzino')
    ))
    .map(m => m.id)
    .filter(Boolean);
  try {
    const resp = await fetch('/api/magazzino/chat/svuota', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msgIds })
    });
    const data = await resp.json();
    if (data && data.ok) {
      if (Array.isArray(data.telegramFeed)) {
        window.telegramFeed = data.telegramFeed;
        if (typeof telegramFeed !== 'undefined' && Array.isArray(telegramFeed)) {
          telegramFeed.length = 0;
          data.telegramFeed.forEach(m => telegramFeed.push(m));
        }
      }
      refreshMagazzinoUI();
      if (typeof showToast === 'function') showToast('Chat Magazzino svuotata.');
    }
  } catch (err) {
    console.error('Errore svuotamento chat magazzino:', err);
  }
}
window.svuotaChatMagazzino = svuotaChatMagazzino;

function _ensureMagazzinoLivePolling() {
  if (window._magazzinoPollTimer) return;
  window._magazzinoPollTimer = setInterval(async () => {
    const sec = document.getElementById('sector-magazzino');
    if (!sec || !sec.classList.contains('active')) return;
    if (typeof fetchLiveTelegramUpdates === 'function') {
      await fetchLiveTelegramUpdates();
      refreshMagazzinoUI();
    }
  }, 4000);
}

function openMagazzinoHub() {
  window._activeMagazzinoSection = 'hub';
  window._selectedMagPesateCropId = null;
  window._selectedMagFrigoSub = null;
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
    backBtn.title = 'Torna al Magazzino';
  }
  if (saveBtn) saveBtn.style.display = 'none';
  const frigoHdrBtn = document.getElementById('magFrigoHeaderEditBtn');
  if (frigoHdrBtn) frigoHdrBtn.style.display = 'none';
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
    backBtn.style.display = window._magEntryDirect ? 'none' : 'inline-flex';
    backBtn.title = 'Torna al Magazzino';
  }
  if (title) title.innerHTML = '<span style="display:inline-flex;align-items:center;gap:10px;"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="16" width="18" height="4" rx="1" fill="rgba(52,211,153,0.18)"/><line x1="6" y1="20" x2="6" y2="21.5"/><line x1="18" y1="20" x2="18" y2="21.5"/><line x1="17" y1="16" x2="17" y2="8"/><rect x="12" y="3" width="9" height="5" rx="1" fill="rgba(52,211,153,0.22)"/><line x1="14.5" y1="5.5" x2="18.5" y2="5.5" stroke="#A7F3D0" stroke-width="1.5"/><rect x="5" y="11" width="7" height="5" rx="0.8" fill="rgba(52,211,153,0.12)"/></svg><span>Bilancia - Pesate</span></span>';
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
    backBtn.title = 'Torna ai Prodotti da Pesare';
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
  } else if (window._activeMagazzinoSection === 'frigo' && window._selectedMagFrigoSub !== null) {
    openMagFrigoHub();
  } else if (window._activeMagazzinoSection === 'lavorazioni' && (window._selectedMagLavCropId !== null || window._selectedMagLavSub !== null)) {
    openMagLavorazioniHub();
  } else if (window._activeMagazzinoSection === 'setup' && window._magFromSetup) {
    window._magFromSetup = false;
    if (typeof openSectorById === 'function') openSectorById('setup-azienda');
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
    backBtn.title = 'Torna al Magazzino';
  }
  if (saveBtn) saveBtn.style.display = (key === 'setup') ? 'inline-flex' : 'none';

  ['pesate', 'frigo', 'lavorazioni', 'setup'].forEach(k => {
    const p = document.getElementById('magSub_' + k);
    if (p) p.style.display = (k === key) ? 'block' : 'none';
  });

  if (key === 'pesate') {
    openMagPesateProductsHub();
  } else if (key === 'frigo') {
    openMagFrigoHub();
  } else if (key === 'lavorazioni') {
    openMagLavorazioniHub();
  } else {
    if (title) title.textContent = '⚙️ Setup Tare Contenitori per il Trasporto';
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
  _updateMagFrigoBadge();
  _updateMagSetupBadges();
  _updateMagLavorazioniBadge();
  if (window._activeMagazzinoSection === 'frigo' && !window._magFrigoEditRow) {
    renderMagFrigoPanel();
  }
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
