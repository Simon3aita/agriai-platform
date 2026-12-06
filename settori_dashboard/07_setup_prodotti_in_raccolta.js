/**
 * AiGrario — Dashboard Titolare
 * Modulo: 07_setup_prodotti_in_raccolta.js
 * Settore: 🌱 Prodotti in Raccolta (Setup Azienda)
 * Descrizione: Anagrafica prodotti in raccolta e catalogo ortaggi/frutta.
 */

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
window.PRODOTTI_RACCOLTO_CATALOG = PRODOTTI_RACCOLTO_CATALOG;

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

  const msg = linkedFields.length > 0
    ? `Eliminare "${targetName}" dai Prodotti in Raccolta?\n\nAttenzione: verrà eliminata anche la destinazione del raccolto nei campi: ${linkedFields.map(f => f.name).join(', ')}.\n\nVuoi procedere?`
    : `Eliminare "${targetName}" dai Prodotti in Raccolta?`;

  if (!window.confirm(msg)) return false;

  // 1. Rimuovi dai Prodotti in Raccolta
  window.prodottiRaccoltoConfig = _getProdottiRaccoltoList().filter(
    c => String((c && c.name) || '').trim().toLowerCase() !== key
  );

  // 2. Rimuovi la destinazione del raccolto dai campi collegati (NON tocca Setup Pesi & Tare)
  linkedFields.forEach(ff => { ff.raccoltoDestinato = ''; });

  if (typeof saveHarvests === 'function') saveHarvests();
  renderProdottiRaccoltoSetupSection();
  updateProdottiRaccoltoSetupBadge();
  if (typeof renderFarmFieldsSection === 'function') renderFarmFieldsSection();
  if (typeof renderFieldSimulatorSection === 'function') renderFieldSimulatorSection();
  if (typeof renderPlantingSection === 'function') renderPlantingSection();
  if (typeof showToast === 'function') showToast(`"${targetName}" eliminato dai Prodotti in Raccolta.`);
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
