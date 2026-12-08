/**
 * AiGrario — Dashboard Titolare
 * Modulo: 10_setup_tipologie_confezionamento.js
 * Settore: 🧺 Tipologie di Confezionamento (Setup Azienda)
 * Descrizione: Configurazione tipologie di confezionamento e peso netto per prodotto.
 */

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
  const confezioniPerPedana = parseInt(g('pkgNewConfPerPedana'), 10) || 0;

  if (!nome || pesoNettoKg <= 0) {
    if (typeof showToast === 'function') showToast('Inserisci il nome della confezione e il peso netto (kg).');
    return;
  }

  const list = _getPackagingTypesList();
  const editId = String(window._editingPkgId || '').trim();
  if (editId) {
    const existing = list.find(x => x && x.id === editId);
    if (existing) {
      existing.prodotto = prodotto;
      existing.nome = nome;
      existing.pesoNettoKg = Number(pesoNettoKg.toFixed(2));
      existing.confezioniPerPedana = confezioniPerPedana > 0 ? confezioniPerPedana : 0;
    }
    window._editingPkgId = '';
  } else {
    list.push({
      id: 'pkg_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      prodotto,
      nome,
      pesoNettoKg: Number(pesoNettoKg.toFixed(2)),
      confezioniPerPedana: confezioniPerPedana > 0 ? confezioniPerPedana : 0,
      scartoPct: 0
    });
  }

  renderConfezionamentoSetupSection();
  updateConfezionamentoSetupBadge();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast(editId ? `Tipologia "${nome}" aggiornata!` : `Tipologia "${nome}" salvata!`);
}
window.addPackagingTypeConfig = addPackagingTypeConfig;

function editPackagingTypeConfig(pkgId) {
  const list = _getPackagingTypesList();
  const item = list.find(p => p && p.id === pkgId);
  if (!item) return;
  window._editingPkgId = pkgId;
  renderConfezionamentoSetupSection();
  const prodEl = document.getElementById('pkgNewProdotto');
  const nomeEl = document.getElementById('pkgNewNome');
  const pesoEl = document.getElementById('pkgNewPesoNetto');
  const cppEl = document.getElementById('pkgNewConfPerPedana');
  if (prodEl) prodEl.value = item.prodotto || 'Tutti i prodotti';
  if (nomeEl) nomeEl.value = item.nome || '';
  if (pesoEl) pesoEl.value = item.pesoNettoKg != null ? String(item.pesoNettoKg) : '';
  if (cppEl) cppEl.value = item.confezioniPerPedana > 0 ? String(item.confezioniPerPedana) : '';
  if (cppEl) cppEl.focus();
}
window.editPackagingTypeConfig = editPackagingTypeConfig;

function cancelEditPackagingTypeConfig() {
  window._editingPkgId = '';
  renderConfezionamentoSetupSection();
}
window.cancelEditPackagingTypeConfig = cancelEditPackagingTypeConfig;

function deletePackagingTypeConfig(pkgId) {
  window.packagingTypesConfig = _getPackagingTypesList().filter(p => p && p.id !== pkgId);
  renderConfezionamentoSetupSection();
  updateConfezionamentoSetupBadge();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast('Tipologia di confezionamento rimossa.');
}
window.deletePackagingTypeConfig = deletePackagingTypeConfig;

const PACKAGING_PRESET_OPTIONS_HTML = `
  <option value="PLF (Poliform)">PLF (Poliform)</option>
  <option value="V/PE (Vaschetta)">V/PE (Vaschetta)</option>
  <option value="CST (Cassa)">CST (Cassa)</option>
  <option value="CTN (Cartone)">CTN (Cartone)</option>
  <option value="BNZ (Cassone)">BNZ (Cassone)</option>
`;

function renderConfezionamentoSetupSection() {
  const cont = document.getElementById('confezionamentoSetupContainer');
  if (!cont) return;
  updateConfezionamentoSetupBadge();

  const list = _getPackagingTypesList();
  const ortaggi = [...(PRODOTTI_RACCOLTO_CATALOG.ortaggi || [])].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));
  const frutta = [...(PRODOTTI_RACCOLTO_CATALOG.frutta || [])].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }));

  const fLbl = 'display:block; font-size:11px; font-weight:800; color:#94A3B8; margin-bottom:4px; text-transform:uppercase; letter-spacing:0.4px;';
  const fIn = 'width:100%; background:#07130D; border:1px solid rgba(52,211,153,0.35); color:#F8FAFC; border-radius:8px; padding:8px 10px; font-size:12.5px; font-weight:600; box-sizing:border-box;';
  const thStyle = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:13px 16px; white-space:nowrap;';

  cont.innerHTML = `
    <div style="background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.35); border-radius:14px; padding:16px 18px; margin-bottom:16px; box-shadow:0 6px 20px rgba(0,0,0,0.3);">
      <div style="font-size:14px; font-weight:850; color:#F8FAFC; margin-bottom:12px;">${window._editingPkgId ? '✏️ Modifica Tipologia di Confezionamento' : '➕ Aggiungi Tipologia di Confezionamento'}</div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:10px; align-items:end;">
        <div>
          <label style="${fLbl}">Prodotto</label>
          <select id="pkgNewProdotto" style="${fIn}">
            <option value="Tutti i prodotti">🌱 Tutti i prodotti</option>
            <optgroup label="🥬 Ortaggi">
              ${ortaggi.map(c => `<option value="${_escSped(c.name)}">${_escSped((c.icon || '') + ' ' + c.name)}</option>`).join('')}
            </optgroup>
            <optgroup label="🍓 Frutta">
              ${frutta.map(c => `<option value="${_escSped(c.name)}">${_escSped((c.icon || '') + ' ' + c.name)}</option>`).join('')}
            </optgroup>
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
          <label style="${fLbl}">Conf. / Pedana</label>
          <input id="pkgNewConfPerPedana" type="number" min="1" step="1" placeholder="Es. 80" style="${fIn}" />
        </div>
        <div style="display:flex; gap:6px;">
          <button type="button" onclick="addPackagingTypeConfig()"
            style="flex:1; background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:9px 14px; border-radius:8px; font-size:12.5px; font-weight:900; cursor:pointer;">
            ${window._editingPkgId ? '💾 Salva Modifica' : '✓ Aggiungi Tipologia'}
          </button>
          ${window._editingPkgId ? `
            <button type="button" onclick="cancelEditPackagingTypeConfig()" title="Annulla modifica"
              style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#CBD5E1; padding:9px 12px; border-radius:8px; font-size:12.5px; font-weight:800; cursor:pointer;">✕</button>
          ` : ''}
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
            <th style="${thStyle} text-align:center;">Conf. / Pedana</th>
            <th style="${thStyle} text-align:center;">Raccolto Necessario / Conf.</th>
            <th style="${thStyle} text-align:right;">Azioni</th>
          </tr>
        </thead>
        <tbody>
          ${list.length === 0 ? `
            <tr>
              <td colspan="6" style="padding:32px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                Nessuna tipologia di confezionamento configurata. Aggiungi la prima tipologia qui sopra per attivare il calcolo automatico del raccolto necessario negli Ordini.
              </td>
            </tr>
          ` : list.map(p => {
            const raccPerConf = p.scartoPct > 0 ? (p.pesoNettoKg / (1 - p.scartoPct / 100)) : p.pesoNettoKg;
            const cpp = Number(p.confezioniPerPedana) || 0;
            return `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                <td style="padding:13px 16px; font-weight:800; color:#F8FAFC;">${_escSped(_getSpedCropIcon(p.prodotto))} ${_escSped(p.prodotto)}</td>
                <td style="padding:13px 16px; font-weight:800; color:#34D399;">${_escSped(p.nome)}</td>
                <td style="padding:13px 16px; text-align:center; font-weight:850; color:#E2E8F0;">${Number(p.pesoNettoKg).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} kg</td>
                <td style="padding:13px 16px; text-align:center; font-weight:850; color:#38BDF8;">${cpp > 0 ? `${cpp.toLocaleString('it-IT')} conf.` : '—'}</td>
                <td style="padding:13px 16px; text-align:center; font-weight:900; color:#FBBF24;">${raccPerConf.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg</td>
                <td style="padding:13px 16px; text-align:right; white-space:nowrap;">
                  <div style="display:inline-flex; align-items:center; gap:6px;">
                    <button type="button" onclick="editPackagingTypeConfig('${_escSped(p.id)}')" title="Modifica"
                      style="background:rgba(52,211,153,0.14); border:1px solid rgba(52,211,153,0.4); color:#34D399; border-radius:7px; padding:5px 9px; font-size:12px; font-weight:800; cursor:pointer;">✏️</button>
                    <button type="button" onclick="deletePackagingTypeConfig('${_escSped(p.id)}')" title="Elimina"
                      style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); color:#F87171; border-radius:7px; padding:5px 9px; font-size:12px; font-weight:800; cursor:pointer;">🗑</button>
                  </div>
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

