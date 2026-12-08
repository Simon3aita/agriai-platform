/**
 * AiGrario — Dashboard Titolare
 * Modulo: 13_campi_azienda.js
 * Settore: 🗺️ Campi Azienda (sector-campi)
 * Descrizione: Gestione dell'anagrafica campi aziendali, superfici in m² ed ettari,
 *              modale di censimento nuovo campo, modale di modifica parametri e render tabella.
 */

// ========================================================
// MODALE NUOVO CAMPO AZIENDALE
// ========================================================
function _populateFieldCropSelect(selectId, selectedVal) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const list = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
  const sorted = [...list].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' })
  );
  const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  sel.innerHTML = `<option value="">— Seleziona prodotto in coltivazione —</option>` +
    sorted.map(p => `<option value="${esc(p.name)}" ${String(p.name || '').toLowerCase() === String(selectedVal || '').toLowerCase() ? 'selected' : ''}>${esc((p.icon || '🌱') + ' ' + p.name)}</option>`).join('');
}

function openNewFieldModal() {
  const overlay = document.getElementById('newFieldModalOverlay');
  if (!overlay) return;
  _populateFieldCropSelect('newFieldCrop', '');
  overlay.classList.add('open');
  onModalFieldTypeChange();
  setTimeout(() => {
    const nameEl = document.getElementById('newFieldName');
    if (nameEl) nameEl.focus();
  }, 60);
}

function closeNewFieldModal() {
  const overlay = document.getElementById('newFieldModalOverlay');
  if (overlay) overlay.classList.remove('open');
}

function onModalFieldTypeChange() {
  const typeEl = document.getElementById('newFieldType');
  if (!typeEl) return;
  const type = typeEl.value;
  const sqmInput = document.getElementById('newFieldSqm');
  const widthInput = document.getElementById('newFieldWidth');
  const lengthInput = document.getElementById('newFieldLength');
  const badge = document.getElementById('newFieldTypeSpecBadge');
  const wTip = document.getElementById('newFieldWidthTip');

  updateModalHaPreview();
  if (!widthInput || !lengthInput || !badge || !wTip) return;

  let curSqm = Math.max(50, parseInt(sqmInput?.value) || 3000);

  if (type === 'Serra / Tunnel') {
    badge.innerHTML = '🏠 Modulo Tunnel (Campate standard 8m)';
    badge.style.color = '#93C5FD';
    badge.style.background = 'rgba(59,130,246,0.18)';
    wTip.textContent = 'Campate da 8m (es. 40m = 5 campate, 80m = 10 campate)';
    let w = (curSqm >= 10000) ? 80 : (curSqm >= 4000 ? 40 : 24);
    widthInput.value = w;
    lengthInput.value = Math.max(1, Math.round(curSqm / w));
  } else if (type === 'Irriguo') {
    badge.innerHTML = '💧 Settore Irriguo (Manichette / Goccia)';
    badge.style.color = '#7DD3FC';
    badge.style.background = 'rgba(14,165,233,0.18)';
    wTip.textContent = 'Larghezza settore con testata irrigua';
    let w = (curSqm >= 10000) ? 80 : (curSqm >= 4000 ? 50 : 40);
    widthInput.value = w;
    lengthInput.value = Math.max(1, Math.round(curSqm / w));
  } else if (type === 'Rete / Ombraio') {
    badge.innerHTML = '⛺ Struttura Protetta con Rete (Ombraio)';
    badge.style.color = '#FDE68A';
    badge.style.background = 'rgba(245,158,11,0.18)';
    wTip.textContent = 'Larghezza campata rete / struttura';
    let w = (curSqm >= 6000) ? 60 : 30;
    widthInput.value = w;
    lengthInput.value = Math.max(1, Math.round(curSqm / w));
  } else {
    // Pieno Campo
    badge.innerHTML = '🌤️ Appezzamento Aperto (Fronte × Profondità)';
    badge.style.color = '#6EE7B7';
    badge.style.background = 'rgba(16,185,129,0.18)';
    wTip.textContent = 'Fronte appezzamento (m)';
    let w = (curSqm >= 15000) ? 100 : (curSqm >= 5000 ? 50 : 40);
    widthInput.value = w;
    lengthInput.value = Math.max(1, Math.round(curSqm / w));
  }
  updateModalDimensionsCalc();
}

function onModalDimensionInput(which) {
  const widthEl = document.getElementById('newFieldWidth');
  const lengthEl = document.getElementById('newFieldLength');
  if (!widthEl || !lengthEl) {
    updateModalHaPreview();
    return;
  }
  const w = Math.max(1, parseFloat(widthEl.value) || 1);
  const l = Math.max(1, parseFloat(lengthEl.value) || 1);
  const sqm = Math.round(w * l);
  const sqmEl = document.getElementById('newFieldSqm');
  if (sqmEl) sqmEl.value = sqm;
  updateModalHaPreview();
  updateModalDimensionsCalc();
}

function onModalSqmInput() {
  const sqmEl = document.getElementById('newFieldSqm');
  const widthEl = document.getElementById('newFieldWidth');
  const lengthEl = document.getElementById('newFieldLength');
  const sqm = Math.max(50, parseInt(sqmEl?.value) || 1000);
  if (widthEl && lengthEl) {
    const w = Math.max(1, parseFloat(widthEl.value) || 50);
    lengthEl.value = Math.max(1, Math.round(sqm / w));
  }
  updateModalHaPreview();
  updateModalDimensionsCalc();
}

function updateModalHaPreview() {
  const sqm = Math.max(0, parseFloat(document.getElementById('newFieldSqm')?.value) || 0);
  const prev = document.getElementById('newFieldHaPreview');
  if (prev) prev.textContent = `(${(sqm / 10000).toFixed(2).replace('.', ',')} ha)`;
}

function updateModalDimensionsCalc() {
  const typeEl = document.getElementById('newFieldType');
  const widthEl = document.getElementById('newFieldWidth');
  const lengthEl = document.getElementById('newFieldLength');
  const lTip = document.getElementById('newFieldLengthTip');
  if (!lTip || !widthEl || !lengthEl || !typeEl) return;

  const type = typeEl.value;
  const w = Math.max(1, parseFloat(widthEl.value) || 1);
  const l = Math.max(1, parseFloat(lengthEl.value) || 1);
  const sqm = Math.round(w * l);

  if (type === 'Serra / Tunnel') {
    const campate8m = Math.max(1, Math.round(w / 8));
    lTip.innerHTML = `<strong>${w} m × ${l} m = ${sqm.toLocaleString('it-IT')} m²</strong> • ~${campate8m} campate (8m) × ${l}m`;
  } else {
    lTip.innerHTML = `<strong>${w} m × ${l} m = ${sqm.toLocaleString('it-IT')} m²</strong> (${(sqm / 10000).toFixed(2).replace('.', ',')} ha)`;
  }
}

function addNewFarmField() {
  const nameEl = document.getElementById('newFieldName');
  const typeEl = document.getElementById('newFieldType');
  const widthEl = document.getElementById('newFieldWidth');
  const lengthEl = document.getElementById('newFieldLength');
  const sqmEl = document.getElementById('newFieldSqm');
  const cropEl = document.getElementById('newFieldCrop');
  const notesEl = document.getElementById('newFieldNotes');

  const name = (nameEl.value || '').trim();
  if (!name) {
    showToast('Inserisci il nome del nuovo campo aziendale (es. Campo 19 — Nord).');
    nameEl.focus();
    return;
  }
  const sqm = Math.max(50, parseInt(sqmEl?.value) || 3000);
  const widthM = widthEl ? Math.max(1, parseFloat(widthEl.value) || 50) : 50;
  const lengthM = lengthEl ? Math.max(1, parseFloat(lengthEl.value) || 60) : Math.max(1, Math.round(sqm / widthM));
  const id = 'ff_' + Date.now();

  farmFields.push({
    id,
    name,
    type: typeEl.value,
    widthM,
    lengthM,
    sqm,
    raccoltoDestinato: cropEl ? String(cropEl.value || '').trim() : '',
    notes: notesEl ? (notesEl.value || '').trim() : ''
  });

  nameEl.value = '';
  if (notesEl) notesEl.value = '';
  closeNewFieldModal();
  saveHarvests();
  markUnsavedChanges();
  renderAll();
  showToast(`Campo "${name}" (${sqm.toLocaleString('it-IT')} m²) aggiunto! Clicca "Salva Modifiche" per memorizzare.`);
}

// ========================================================
// MODALE MODIFICA PARAMETRI CAMPO AZIENDALE
// ========================================================
function openEditFieldModal(fieldId) {
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;
  ensureFieldDimensions(ff);

  document.getElementById('editFieldId').value = ff.id;
  document.getElementById('editFieldName').value = ff.name;
  document.getElementById('editFieldType').value = ff.type || 'Pieno Campo';
  const editWEl = document.getElementById('editFieldWidth');
  const editLEl = document.getElementById('editFieldLength');
  if (editWEl) editWEl.value = ff.widthM;
  if (editLEl) editLEl.value = ff.lengthM;
  document.getElementById('editFieldSqm').value = ff.sqm;
  _populateFieldCropSelect('editFieldCrop', ff.raccoltoDestinato || '');
  const editNotesEl = document.getElementById('editFieldNotes');
  if (editNotesEl) editNotesEl.value = ff.notes || '';
  document.getElementById('editFieldModalTitle').innerHTML = `✏️ Modifica Parametri: <strong>${ff.name}</strong>`;

  updateEditModalDimensionsCalc();
  updateEditModalHaPreview();

  const overlay = document.getElementById('editFieldModalOverlay');
  overlay.classList.add('open');
  setTimeout(() => {
    const nameEl = document.getElementById('editFieldName');
    if (nameEl) nameEl.focus();
  }, 60);
}

function closeEditFieldModal() {
  const overlay = document.getElementById('editFieldModalOverlay');
  if (overlay) overlay.classList.remove('open');
}

function onEditModalFieldTypeChange() {
  const typeEl = document.getElementById('editFieldType');
  if (!typeEl) return;
  const type = typeEl.value;
  const sqmInput = document.getElementById('editFieldSqm');
  const widthInput = document.getElementById('editFieldWidth');
  const lengthInput = document.getElementById('editFieldLength');
  const badge = document.getElementById('editFieldTypeSpecBadge');
  const wTip = document.getElementById('editFieldWidthTip');

  updateEditModalHaPreview();
  if (!widthInput || !lengthInput || !badge || !wTip) return;

  let curSqm = Math.max(50, parseInt(sqmInput?.value) || 3000);

  if (type === 'Serra / Tunnel') {
    badge.innerHTML = '🏠 Modulo Tunnel (Campate standard 8m)';
    badge.style.color = '#93C5FD';
    badge.style.background = 'rgba(59,130,246,0.18)';
    wTip.textContent = 'Campate da 8m (es. 40m = 5 campate, 80m = 10 campate)';
    let w = (curSqm >= 10000) ? 80 : (curSqm >= 4000 ? 40 : 24);
    widthInput.value = w;
    lengthInput.value = Math.max(1, Math.round(curSqm / w));
  } else if (type === 'Irriguo') {
    badge.innerHTML = '💧 Settore Irriguo (Manichette / Goccia)';
    badge.style.color = '#7DD3FC';
    badge.style.background = 'rgba(14,165,233,0.18)';
    wTip.textContent = 'Larghezza settore con testata irrigua';
    let w = (curSqm >= 10000) ? 80 : (curSqm >= 4000 ? 50 : 40);
    widthInput.value = w;
    lengthInput.value = Math.max(1, Math.round(curSqm / w));
  } else if (type === 'Rete / Ombraio') {
    badge.innerHTML = '⛺ Struttura Protetta con Rete (Ombraio)';
    badge.style.color = '#FDE68A';
    badge.style.background = 'rgba(245,158,11,0.18)';
    wTip.textContent = 'Larghezza campata rete / struttura';
    let w = (curSqm >= 6000) ? 60 : 30;
    widthInput.value = w;
    lengthInput.value = Math.max(1, Math.round(curSqm / w));
  } else {
    badge.innerHTML = '🌤️ Appezzamento Aperto (Fronte × Profondità)';
    badge.style.color = '#6EE7B7';
    badge.style.background = 'rgba(16,185,129,0.18)';
    wTip.textContent = 'Fronte appezzamento (m)';
    let w = (curSqm >= 15000) ? 100 : (curSqm >= 5000 ? 50 : 40);
    widthInput.value = w;
    lengthInput.value = Math.max(1, Math.round(curSqm / w));
  }
  updateEditModalDimensionsCalc();
  updateEditModalHaPreview();
}

function onEditModalDimensionInput(which) {
  const widthEl = document.getElementById('editFieldWidth');
  const lengthEl = document.getElementById('editFieldLength');
  if (!widthEl || !lengthEl) {
    updateEditModalHaPreview();
    return;
  }
  const w = Math.max(1, parseFloat(widthEl.value) || 1);
  const l = Math.max(1, parseFloat(lengthEl.value) || 1);
  const sqm = Math.round(w * l);
  const sqmEl = document.getElementById('editFieldSqm');
  if (sqmEl) sqmEl.value = sqm;
  updateEditModalHaPreview();
  updateEditModalDimensionsCalc();
}

function onEditModalSqmInput() {
  const sqmEl = document.getElementById('editFieldSqm');
  const widthEl = document.getElementById('editFieldWidth');
  const lengthEl = document.getElementById('editFieldLength');
  const sqm = Math.max(50, parseInt(sqmEl?.value) || 1000);
  if (widthEl && lengthEl) {
    const w = Math.max(1, parseFloat(widthEl.value) || 50);
    lengthEl.value = Math.max(1, Math.round(sqm / w));
  }
  updateEditModalHaPreview();
  updateEditModalDimensionsCalc();
}

function updateEditModalHaPreview() {
  const sqm = Math.max(0, parseFloat(document.getElementById('editFieldSqm')?.value) || 0);
  const prev = document.getElementById('editFieldHaPreview');
  if (prev) prev.textContent = `(${(sqm / 10000).toFixed(2).replace('.', ',')} ha)`;
}

function updateEditModalDimensionsCalc() {
  const typeEl = document.getElementById('editFieldType');
  const widthEl = document.getElementById('editFieldWidth');
  const lengthEl = document.getElementById('editFieldLength');
  const lTip = document.getElementById('editFieldLengthTip');
  if (!lTip || !widthEl || !lengthEl || !typeEl) return;

  const type = typeEl.value;
  const w = Math.max(1, parseFloat(widthEl.value) || 1);
  const l = Math.max(1, parseFloat(lengthEl.value) || 1);
  const sqm = Math.round(w * l);

  if (type === 'Serra / Tunnel') {
    const campate8m = Math.max(1, Math.round(w / 8));
    lTip.innerHTML = `<strong>${w} m × ${l} m = ${sqm.toLocaleString('it-IT')} m²</strong> • ~${campate8m} campate (8m) × ${l}m`;
  } else {
    lTip.innerHTML = `<strong>${w} m × ${l} m = ${sqm.toLocaleString('it-IT')} m²</strong> (${(sqm / 10000).toFixed(2).replace('.', ',')} ha)`;
  }
}

function saveEditedFarmField() {
  const fieldId = document.getElementById('editFieldId').value;
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;

  const name = (document.getElementById('editFieldName').value || '').trim();
  if (!name) {
    showToast('Inserisci il nome del campo.');
    document.getElementById('editFieldName').focus();
    return;
  }
  const type = document.getElementById('editFieldType').value;
  const wEl = document.getElementById('editFieldWidth');
  const lEl = document.getElementById('editFieldLength');
  const sqm = Math.max(50, parseInt(document.getElementById('editFieldSqm')?.value) || ff.sqm || 3000);
  const widthM = wEl ? Math.max(1, parseFloat(wEl.value) || 50) : (ff.widthM || 50);
  const lengthM = lEl ? Math.max(1, parseFloat(lEl.value) || 60) : Math.max(1, Math.round(sqm / widthM));
  const cropEl = document.getElementById('editFieldCrop');
  const editNotesEl = document.getElementById('editFieldNotes');
  const notes = editNotesEl ? (editNotesEl.value || '').trim() : (ff.notes || '');

  ff.name = name;
  ff.type = type;
  ff.widthM = widthM;
  ff.lengthM = lengthM;
  ff.sqm = sqm;
  ff.raccoltoDestinato = cropEl ? String(cropEl.value || '').trim() : (ff.raccoltoDestinato || '');
  ff.notes = notes;

  // Sincronizza anche nei raccolti che usano questo campo
  harvests.forEach(c => {
    c.fields.forEach(f => {
      if (f.fieldId === fieldId) {
        f.name = name;
        f.type = type;
        f.sqm = sqm;
      }
    });
  });

  closeEditFieldModal();
  syncAssignedFieldsWithRegistry();
  saveHarvests();
  markUnsavedChanges();
  renderAll();
  showToast(`Parametri del campo "${name}" aggiornati! Clicca "Salva Modifiche" per confermare.`);
}

// Gestione tasto Esc per chiusura rapida modali
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeNewFieldModal();
    closeEditFieldModal();
  }
});

function updateFarmField(fieldId, prop, val) {
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;
  ensureFieldDimensions(ff);

  if (prop === 'sqm') {
    ff.sqm = Math.max(50, parseInt(val) || 500);
    ff.lengthM = Math.max(1, Math.round(ff.sqm / (ff.widthM || 50)));
  } else if (prop === 'widthM') {
    ff.widthM = Math.max(1, parseFloat(val) || 10);
    ff.sqm = Math.round(ff.widthM * (ff.lengthM || 50));
  } else if (prop === 'lengthM') {
    ff.lengthM = Math.max(1, parseFloat(val) || 10);
    ff.sqm = Math.round((ff.widthM || 50) * ff.lengthM);
  } else if (prop === 'type') {
    ff.type = val;
    const s = ff.sqm;
    if (val === 'Serra / Tunnel') {
      ff.widthM = (s >= 10000) ? 80 : (s >= 4000 ? 40 : 24);
      ff.lengthM = Math.max(1, Math.round(s / ff.widthM));
    } else if (val === 'Irriguo') {
      ff.widthM = (s >= 10000) ? 80 : (s >= 4000 ? 50 : 40);
      ff.lengthM = Math.max(1, Math.round(s / ff.widthM));
    } else if (val === 'Rete / Ombraio') {
      ff.widthM = (s >= 6000) ? 60 : 30;
      ff.lengthM = Math.max(1, Math.round(s / ff.widthM));
    } else {
      ff.widthM = (s >= 15000) ? 100 : (s >= 5000 ? 50 : 40);
      ff.lengthM = Math.max(1, Math.round(s / ff.widthM));
    }
  } else if (prop === 'name') {
    if (!val.trim()) return;
    ff.name = val.trim();
  } else {
    ff[prop] = val;
  }
  syncAssignedFieldsWithRegistry();
  saveHarvests();
  markUnsavedChanges();
  renderAll();
  showToast(`Campo "${ff.name}" aggiornato. Clicca "Salva Modifiche" per memorizzare.`);
}

function deleteFarmField(fieldId) {
  const idx = farmFields.findIndex(x => x.id === fieldId);
  if (idx === -1) return;
  const removed = farmFields.splice(idx, 1)[0];
  // Rimuove eventuali assegnazioni di questo campo nei prodotti
  harvests.forEach(c => {
    c.fields = c.fields.filter(f => f.fieldId !== fieldId);
  });
  saveHarvests();
  markUnsavedChanges();
  renderAll();
  showToast(`Campo "${removed.name}" rimosso. Clicca "Salva Modifiche" per memorizzare.`);
}

// ========================================================
// RENDERING TABELLA CAMPI AZIENDALI
// ========================================================
function renderFarmFieldsSection() {
  const navBadge = document.getElementById('navBadgeFarmFields');
  if (navBadge) navBadge.textContent = `${farmFields.length} campi`;

  // Mappa quali prodotti usano ciascun campo aziendale per i calcoli KPI
  const usageMap = new Map();
  harvests.forEach(c => {
    c.fields.forEach(f => {
      if (f.fieldId) {
        if (!usageMap.has(f.fieldId)) usageMap.set(f.fieldId, []);
        usageMap.get(f.fieldId).push(`${c.icon} ${c.name}`);
      }
    });
  });

  let totalSqm = 0;
  let usedCount = 0;
  let usedSqm = 0;

  farmFields.forEach(ff => {
    ensureFieldDimensions(ff);
    const s = Number(ff.sqm) || 0;
    totalSqm += s;
    if (usageMap.has(ff.id)) {
      usedCount++;
      usedSqm += s;
    }
  });

  const freeCount = farmFields.length - usedCount;
  const freeSqm = Math.max(0, totalSqm - usedSqm);

  const kCount = document.getElementById('kpiFarmFieldsCount');
  if (kCount) kCount.textContent = farmFields.length;
  const kTotSqm = document.getElementById('kpiFarmTotalSqm');
  if (kTotSqm) kTotSqm.textContent = `${totalSqm.toLocaleString('it-IT')} m²`;
  const kTotHa = document.getElementById('kpiFarmTotalHa');
  if (kTotHa) kTotHa.textContent = `${(totalSqm / 10000).toFixed(2).replace('.', ',')} ettari complessivi`;

  const tbody = document.getElementById('farmFieldsTableBody');
  if (!tbody) return;

  if (farmFields.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="padding: 32px 16px; text-align: center; color: #94A3B8; font-size: 13px;">Nessun campo registrato in azienda.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = farmFields.map((ff) => {
    ensureFieldDimensions(ff);
    const safeName = String(ff.name).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    let typeBadgeHtml = '';
    if (ff.type === 'Serra / Tunnel') {
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:750; background:rgba(96,165,250,0.14); color:#93C5FD; border:1px solid rgba(96,165,250,0.32);">🏠 Serra / Tunnel</span>`;
    } else if (ff.type === 'Irriguo') {
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:750; background:rgba(56,189,248,0.14); color:#7DD3FC; border:1px solid rgba(56,189,248,0.32);">💧 Irriguo</span>`;
    } else if (ff.type === 'Rete / Ombraio') {
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:750; background:rgba(251,191,36,0.14); color:#FCD34D; border:1px solid rgba(251,191,36,0.32);">⛺ Rete / Ombraio</span>`;
    } else {
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:750; background:rgba(52,211,153,0.14); color:#6EE7B7; border:1px solid rgba(52,211,153,0.32);">🌤️ Pieno Campo</span>`;
    }

    return `
      <tr
        onclick="openEditFieldModal('${ff.id}')"
        style="cursor: pointer; border-bottom: 1px solid rgba(255,255,255,0.06); transition: background 0.18s ease;"
        onmouseenter="this.style.background='rgba(52,211,153,0.08)';"
        onmouseleave="this.style.background='transparent';"
      >
        <td style="padding: 13px 16px; white-space: nowrap;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <div style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px; overflow: hidden; background: rgba(52,211,153,0.12); border: 1.5px solid rgba(52,211,153,0.35); display: flex; align-items: center; justify-content: center; box-shadow: 0 3px 8px rgba(0,0,0,0.28);">
              <img src="/bot_avatars/icon_campo.jpg" alt="Campo" style="width: 100%; height: 100%; object-fit: cover; display: block;"
                onerror="this.style.display='none'; this.parentElement.textContent='🌾';">
            </div>
            <span style="font-size: 15px; font-weight: 850; color: #F8FAFC;">${safeName}</span>
          </div>
        </td>
        <td style="padding: 13px 16px; white-space: nowrap;">${typeBadgeHtml}</td>
        <td style="padding: 13px 16px; white-space: nowrap;">
          ${(() => {
            const cropName = String(ff.raccoltoDestinato || '').trim();
            if (!cropName) return `<span style="font-size: 13px; color: #64748B; font-weight: 700;">—</span>`;
            const list = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
            const found = list.find(p => String(p.name || '').toLowerCase() === cropName.toLowerCase());
            const ic = (found && found.icon) ? found.icon : '🌱';
            const safeCrop = cropName.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            return `<span style="display:inline-flex; align-items:center; gap:6px; padding:4px 10px; border-radius:8px; font-size:12.5px; font-weight:800; background:rgba(16,185,129,0.14); color:#34D399; border:1px solid rgba(52,211,153,0.35);">${ic} ${safeCrop}</span>`;
          })()}
        </td>
        <td style="padding: 13px 16px; white-space: nowrap;">
          <span style="font-size: 15px; font-weight: 850; color: #34D399;">${ff.sqm.toLocaleString('it-IT')} m²</span>
        </td>
        <td style="padding: 13px 16px; text-align: right; white-space: nowrap;">
          <button type="button" onclick="event.stopPropagation(); openEditFieldModal('${ff.id}')" style="padding: 6px 12px; font-size: 12px; font-weight: 750; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15); color: #F8FAFC; border-radius: 8px; cursor: pointer;" title="Modifica parametri di ${safeName}">✏️ Modifica</button>
          <button type="button" onclick="event.stopPropagation(); deleteFarmField('${ff.id}')" style="margin-left: 6px; padding: 6px 9px; font-size: 12px; background: rgba(239,68,68,0.10); border: 1px solid rgba(239,68,68,0.28); color: #FB7185; border-radius: 8px; cursor: pointer;" title="Elimina campo dall'azienda">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
}

// ========================================================
// POP-UP MODALE: CAMPI IN COLTIVAZIONE (DESTINA RACCOLTO AL CAMPO)
// ========================================================
function openCampiColtivazioneModal() {
  let overlay = document.getElementById('campiColtivazioneModalOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'campiColtivazioneModalOverlay';
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.72); backdrop-filter:blur(4px); z-index:9998; display:flex; align-items:center; justify-content:center; padding:16px;';
    overlay.onclick = (e) => { if (e.target === overlay) closeCampiColtivazioneModal(); };
    document.body.appendChild(overlay);
  }
  overlay.style.display = 'flex';
  _renderCampiColtivazioneModalContent();
}
window.openCampiColtivazioneModal = openCampiColtivazioneModal;

function closeCampiColtivazioneModal() {
  const overlay = document.getElementById('campiColtivazioneModalOverlay');
  if (overlay) overlay.style.display = 'none';
}
window.closeCampiColtivazioneModal = closeCampiColtivazioneModal;

function _getFieldContainersForProduct(productName) {
  const target = String(productName || '').trim().toLowerCase();
  if (!target || !Array.isArray(harvests)) return [];
  const seen = new Set();
  return harvests.filter(h => {
    if (!h || String(h.name || '').trim().toLowerCase() !== target) return false;
    const cont = String(h.harvestContainer || '').trim();
    if (!cont) return false;
    const key = cont.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function setFieldCropQuick(fieldId, cropName) {
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;
  ff.raccoltoDestinato = String(cropName || '').trim();
  const validConts = _getFieldContainersForProduct(ff.raccoltoDestinato);
  const curCont = String(ff.contenitoreRaccolta || '').trim().toLowerCase();
  const stillValid = curCont && validConts.some(c => String(c.harvestContainer || '').trim().toLowerCase() === curCont);
  if (!stillValid) {
    ff.contenitoreRaccolta = validConts.length === 1 ? String(validConts[0].harvestContainer || '').trim() : '';
  }
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof renderFarmFieldsSection === 'function') renderFarmFieldsSection();
  if (typeof renderFieldSimulatorSection === 'function') renderFieldSimulatorSection();
  _renderCampiColtivazioneModalContent();
  if (typeof showToast === 'function') {
    showToast(ff.raccoltoDestinato
      ? `${ff.name} destinato a ${ff.raccoltoDestinato}!`
      : `Destinazione rimossa da ${ff.name}.`);
  }
}
window.setFieldCropQuick = setFieldCropQuick;

function closeFieldCropPickerModal() {
  const el = document.getElementById('fieldCropPickerOverlay');
  if (el) el.remove();
  window._fieldCropPickerState = null;
}
window.closeFieldCropPickerModal = closeFieldCropPickerModal;

function _selectFieldCropPickerOption(cropName) {
  if (!window._fieldCropPickerState) return;
  window._fieldCropPickerState.selected = String(cropName || '').trim();
  _renderFieldCropPickerOptions();
}
window._selectFieldCropPickerOption = _selectFieldCropPickerOption;

function _confirmFieldCropPickerModal() {
  const st = window._fieldCropPickerState;
  if (!st) return;
  const fieldId = st.fieldId;
  const selected = st.selected;
  closeFieldCropPickerModal();
  setFieldCropQuick(fieldId, selected);
}
window._confirmFieldCropPickerModal = _confirmFieldCropPickerModal;

function _renderFieldCropPickerOptions() {
  const box = document.getElementById('fieldCropPickerList');
  const st = window._fieldCropPickerState;
  if (!box || !st) return;

  const prodList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
  const sortedProds = [...prodList].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' })
  );
  const selectedLower = String(st.selected || '').trim().toLowerCase();

  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const escJs = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  const itemsHtml = sortedProds.length === 0
    ? `<div style="text-align:center; padding:18px 12px; color:#94A3B8; font-size:13px;">
         Nessun prodotto inserito in <strong>Prodotti in Raccolta</strong>.
       </div>`
    : sortedProds.map(p => {
        const pName = String(p.name || '').trim();
        const pIcon = p.icon || '🌱';
        const isSelected = selectedLower && pName.toLowerCase() === selectedLower;
        return `
          <button type="button"
            onclick="_selectFieldCropPickerOption('${escJs(pName)}')"
            style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:12px 14px; border-radius:10px; cursor:pointer; text-align:left; transition:background 0.15s ease;
              background:${isSelected ? 'rgba(16,185,129,0.20)' : 'rgba(255,255,255,0.04)'};
              border:1.5px solid ${isSelected ? 'rgba(52,211,153,0.75)' : 'rgba(255,255,255,0.10)'};
              color:${isSelected ? '#34D399' : '#F8FAFC'};">
            <span style="display:inline-flex; align-items:center; gap:10px; font-size:14.5px; font-weight:800;">
              <span style="font-size:20px; line-height:1;">${esc(pIcon)}</span>
              <span>${esc(pName)}</span>
            </span>
            ${isSelected ? `<span style="font-size:12px; font-weight:800; color:#34D399;">✓ Selezionato</span>` : ''}
          </button>
        `;
      }).join('');

  const isNoneSelected = !selectedLower;
  const noneBtnHtml = `
    <button type="button"
      onclick="_selectFieldCropPickerOption('')"
      style="margin-top:6px; width:100%; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:11px 14px; border-radius:10px; cursor:pointer; text-align:left; transition:background 0.15s ease;
        background:${isNoneSelected ? 'rgba(239,68,68,0.18)' : 'rgba(239,68,68,0.08)'};
        border:1.5px solid ${isNoneSelected ? 'rgba(248,113,113,0.75)' : 'rgba(239,68,68,0.28)'};
        color:#FCA5A5; font-size:13px; font-weight:800;">
      <span>Campo non in raccolta</span>
      ${isNoneSelected ? `<span style="font-size:12px; font-weight:800; color:#FCA5A5;">✓ Selezionato</span>` : ''}
    </button>
  `;

  box.innerHTML = itemsHtml + noneBtnHtml;
}

function openFieldCropPickerModal(fieldId) {
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;
  closeFieldCropPickerModal();

  window._fieldCropPickerState = {
    fieldId: ff.id,
    selected: String(ff.raccoltoDestinato || '').trim()
  };

  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const overlay = document.createElement('div');
  overlay.id = 'fieldCropPickerOverlay';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:10000; background:rgba(2,10,6,0.72); backdrop-filter:blur(4px); display:flex; align-items:center; justify-content:center; padding:16px;';
  overlay.onclick = (e) => { if (e.target === overlay) closeFieldCropPickerModal(); };

  overlay.innerHTML = `
    <div style="width:100%; max-width:420px; background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.35); border-radius:16px; box-shadow:0 20px 50px rgba(0,0,0,0.6); overflow:hidden;">
      <div style="display:flex; align-items:center; justify-content:space-between; padding:16px 18px; border-bottom:1px solid rgba(52,211,153,0.18);">
        <div>
          <div style="font-size:15.5px; font-weight:900; color:#F8FAFC;">🌱 Prodotto in Raccolta</div>
          <div style="font-size:12px; color:#94A3B8; margin-top:2px;">Seleziona il prodotto destinato a <strong style="color:#E2E8F0;">${esc(ff.name)}</strong></div>
        </div>
        <button type="button" onclick="closeFieldCropPickerModal()"
          style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:#CBD5E1; width:30px; height:30px; border-radius:8px; cursor:pointer; font-size:15px; font-weight:800; display:flex; align-items:center; justify-content:center;">✕</button>
      </div>
      <div id="fieldCropPickerList" style="padding:14px 18px; display:flex; flex-direction:column; gap:8px; max-height:56vh; overflow-y:auto;"></div>
      <div style="display:flex; align-items:center; justify-content:flex-end; gap:10px; padding:12px 18px; border-top:1px solid rgba(52,211,153,0.16); background:rgba(0,0,0,0.22);">
        <button type="button" onclick="closeFieldCropPickerModal()"
          style="background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.16); color:#CBD5E1; border-radius:10px; padding:9px 16px; font-size:13px; font-weight:800; cursor:pointer;">
          Annulla
        </button>
        <button type="button" onclick="_confirmFieldCropPickerModal()"
          style="background:linear-gradient(135deg, #10B981 0%, #059669 100%); border:none; color:#042014; border-radius:10px; padding:9px 20px; font-size:13.5px; font-weight:900; cursor:pointer;">
          ✓ Conferma
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  _renderFieldCropPickerOptions();
}
window.openFieldCropPickerModal = openFieldCropPickerModal;

function closeFieldCaposquadraModal() {
  const el = document.getElementById('fieldCaposquadraOverlay');
  if (el) el.remove();
}
window.closeFieldCaposquadraModal = closeFieldCaposquadraModal;

function _getAllContactsForCaposquadraPicker() {
  let rawList = [];
  if (typeof _getImportedContactsForPersonale === 'function') {
    rawList = _getImportedContactsForPersonale();
  } else if (window.telegramBots && Array.isArray(window.telegramBots.extraContacts)) {
    rawList = window.telegramBots.extraContacts;
  } else {
    try {
      const saved = localStorage.getItem('agri_telegram_bots');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.extraContacts)) rawList = parsed.extraContacts;
      }
    } catch (e) {}
  }
  return Array.isArray(rawList) ? rawList : [];
}

async function _assignContactAsCaposquadra(fieldId, nome, telefono, username, existingPersonId, sendWaInvite) {
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;
  const cleanName = String(nome || '').trim();
  const cleanTel = String(telefono || '').trim();
  const cleanUser = String(username || '').replace(/^@+/, '').trim();
  if (!cleanName && !existingPersonId) {
    alert('Inserisci almeno il nome del caposquadra.');
    return;
  }

  let pers = (typeof getPersonaleList === 'function')
    ? getPersonaleList()
    : (Array.isArray(window.personale) ? window.personale : []);

  let target = existingPersonId ? pers.find(p => p && String(p.id) === String(existingPersonId)) : null;
  if (!target && cleanName) {
    const lowName = cleanName.toLowerCase();
    target = pers.find(p => p && (
      String(p.nome || '').trim().toLowerCase() === lowName ||
      (cleanTel && String(p.telefono || '').replace(/\D/g, '') === cleanTel.replace(/\D/g, ''))
    ));
  }

  if (!target) {
    target = {
      id: 'pers_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      nome: cleanName,
      ruolo: 'Caposquadra',
      reparto: 'campo',
      telefono: cleanTel,
      telegramUsername: cleanUser,
      campoAssegnato: ff.name,
      assegnazione: ff.name
    };
    pers.push(target);
  } else {
    if (cleanTel && !target.telefono) target.telefono = cleanTel;
    if (cleanUser && !target.telegramUsername) target.telegramUsername = cleanUser;
    target.reparto = 'campo';
    if (!target.ruolo) target.ruolo = 'Caposquadra';
  }

  if (typeof savePersonaleList === 'function') {
    savePersonaleList(pers);
  } else {
    window.personale = pers;
  }

  await setFieldCaposquadraQuick(fieldId, target.id);

  if (sendWaInvite) {
    if (typeof window.invitaOperatoreWhatsApp === 'function') {
      await window.invitaOperatoreWhatsApp(target);
    } else if (typeof showToast === 'function') {
      showToast('Caposquadra assegnato! Apri Configurazione Canali per inviare l\'invito WhatsApp.');
    }
  }

  openFieldCaposquadraModal(fieldId);
}
window._assignContactAsCaposquadra = _assignContactAsCaposquadra;

async function _removeCaposquadraFromFieldModal(fieldId) {
  await setFieldCaposquadraQuick(fieldId, '');
  openFieldCaposquadraModal(fieldId);
}
window._removeCaposquadraFromFieldModal = _removeCaposquadraFromFieldModal;

function _renderCaposquadraSearchResults(fieldId, query) {
  const box = document.getElementById('capoPickerResultsBox');
  if (!box) return;
  const q = String(query || '').trim().toLowerCase();
  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const escJs = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  const pers = (typeof getPersonaleList === 'function')
    ? getPersonaleList()
    : (Array.isArray(window.personale) ? window.personale : []);
  const persCampo = pers.filter(p => {
    if (!p) return false;
    const rep = (typeof _resolvePersonaleReparto === 'function')
      ? _resolvePersonaleReparto(p)
      : String(p.reparto || '').trim().toLowerCase();
    return rep === 'campo';
  });

  const contacts = _getAllContactsForCaposquadraPicker();

  const combined = [];
  const seenKeys = new Set();

  persCampo.forEach(p => {
    const key = `${String(p.nome || '').trim().toLowerCase()}|${String(p.telefono || '').replace(/\D/g, '')}`;
    seenKeys.add(key);
    combined.push({
      id: p.id || '',
      nome: p.nome || '',
      shortNome: (typeof _formatShortPersonName === 'function') ? _formatShortPersonName(p.nome) : (p.nome || ''),
      telefono: p.telefono || '',
      username: p.telegramUsername || p.username || '',
      source: 'Personale'
    });
  });

  contacts.forEach(c => {
    const nome = String(c.nome || '').trim();
    const tel = String(c.telefono || c.phone || '').trim();
    const user = String(c.username || c.telegramUsername || '').replace(/^@+/, '').trim();
    const key = `${nome.toLowerCase()}|${tel.replace(/\D/g, '')}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    combined.push({
      id: '',
      nome,
      shortNome: (typeof _formatShortPersonName === 'function') ? _formatShortPersonName(nome) : nome,
      telefono: tel,
      username: user,
      source: 'Rubrica'
    });
  });

  const filtered = q
    ? combined.filter(c =>
        c.nome.toLowerCase().includes(q) ||
        c.telefono.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q)
      )
    : combined.slice(0, 12);

  if (filtered.length === 0) {
    box.innerHTML = `<div style="text-align:center; padding:16px 10px; color:#94A3B8; font-size:12.5px;">
      Nessun contatto trovato${q ? ` per "<strong>${esc(query)}</strong>"` : ''}. Usa il modulo qui sotto per aggiungerlo manualmente.
    </div>`;
    return;
  }

  box.innerHTML = filtered.slice(0, 25).map(c => `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-radius:10px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.09);">
      <div style="min-width:0;">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span style="font-size:13.5px; font-weight:800; color:#F8FAFC;">👤 ${esc(c.shortNome)}</span>
          <span style="font-size:10px; font-weight:800; padding:2px 6px; border-radius:99px; background:${c.source === 'Personale' ? 'rgba(56,189,248,0.16)' : 'rgba(52,211,153,0.14)'}; color:${c.source === 'Personale' ? '#7DD3FC' : '#34D399'};">${c.source}</span>
        </div>
        <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">
          ${c.telefono ? `📞 ${esc(c.telefono)}` : 'Nessun numero'}${c.username ? ` • @${esc(c.username)}` : ''}
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
        <button type="button"
          onclick="_assignContactAsCaposquadra('${escJs(fieldId)}', '${escJs(c.nome)}', '${escJs(c.telefono)}', '${escJs(c.username)}', '${escJs(c.id)}', false)"
          style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#E2E8F0; border-radius:8px; padding:6px 10px; font-size:11.5px; font-weight:800; cursor:pointer;"
          title="Assegna a questo campo">Assegna</button>
        <button type="button"
          onclick="_assignContactAsCaposquadra('${escJs(fieldId)}', '${escJs(c.nome)}', '${escJs(c.telefono)}', '${escJs(c.username)}', '${escJs(c.id)}', true)"
          style="background:rgba(37,211,102,0.18); border:1px solid rgba(37,211,102,0.52); color:#4ADE80; border-radius:8px; padding:6px 10px; font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap;"
          title="Assegna e invia invito su WhatsApp">📲 Invita WA</button>
      </div>
    </div>
  `).join('');
}
window._renderCaposquadraSearchResults = _renderCaposquadraSearchResults;

function openFieldCaposquadraModal(fieldId) {
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;
  if (!String(ff.raccoltoDestinato || '').trim()) {
    if (typeof showToast === 'function') showToast('Assegna prima un prodotto di raccolta a questo campo.');
    return;
  }
  closeFieldCaposquadraModal();

  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const escJs = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  const capis = (typeof getCapisquadraForField === 'function') ? getCapisquadraForField(ff) : [];
  const currentCapo = capis.length > 0 ? capis[0] : null;
  const currentCapoShort = currentCapo
    ? ((typeof _formatShortPersonName === 'function') ? _formatShortPersonName(currentCapo.nome) : currentCapo.nome)
    : '';
  const isConnected = currentCapo && !!(currentCapo.chatId || currentCapo.telegramChatId);

  const currentSectionHtml = currentCapo ? `
    <div style="background:rgba(16,185,129,0.10); border:1.5px solid rgba(52,211,153,0.35); border-radius:12px; padding:12px 14px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
      <div>
        <div style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#94A3B8;">Caposquadra Attuale</div>
        <div style="font-size:15px; font-weight:900; color:#F8FAFC; margin-top:2px;">👤 ${esc(currentCapoShort)}</div>
        <div style="font-size:11.5px; color:${isConnected ? '#7DD3FC' : '#FDE047'}; margin-top:2px;">
          ${isConnected ? '✅ Attivo su Telegram' : '⏳ In attesa di attivazione'}${currentCapo.telefono ? ` • 📞 ${esc(currentCapo.telefono)}` : ''}
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <button type="button"
          onclick="if(typeof invitaPersonaleSuWhatsApp==='function') invitaPersonaleSuWhatsApp('${escJs(currentCapo.id)}')"
          style="background:rgba(37,211,102,0.18); border:1px solid rgba(37,211,102,0.52); color:#4ADE80; border-radius:8px; padding:7px 11px; font-size:12px; font-weight:800; cursor:pointer;">
          📲 Invita WA
        </button>
        <button type="button"
          onclick="_removeCaposquadraFromFieldModal('${escJs(ff.id)}')"
          style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.40); color:#FCA5A5; border-radius:8px; padding:7px 11px; font-size:12px; font-weight:800; cursor:pointer;">
          🗑️ Elimina
        </button>
      </div>
    </div>
  ` : `
    <div style="background:rgba(255,255,255,0.03); border:1px dashed rgba(255,255,255,0.16); border-radius:10px; padding:10px 14px; font-size:12.5px; color:#94A3B8;">
      Nessun caposquadra assegnato a <strong style="color:#E2E8F0;">${esc(ff.name)}</strong>.
    </div>
  `;

  const persAll = (typeof getPersonaleList === 'function')
    ? getPersonaleList()
    : (Array.isArray(window.personale) ? window.personale : []);
  const capisSetup = persAll.filter(p => {
    if (!p) return false;
    const rep = (typeof _resolvePersonaleReparto === 'function')
      ? _resolvePersonaleReparto(p)
      : String(p.reparto || '').trim().toLowerCase();
    return rep === 'campo';
  }).sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'it', { sensitivity: 'base' }));

  const capisSetupHtml = capisSetup.length > 0 ? `
    <div>
      <div style="font-size:11.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#94A3B8; margin-bottom:7px;">
        🌾 Capisquadra (Personale di Campo)
      </div>
      <div style="display:flex; flex-direction:column; gap:7px; max-height:200px; overflow-y:auto;">
        ${capisSetup.map(p => {
          const pShort = (typeof _formatShortPersonName === 'function') ? _formatShortPersonName(p.nome) : (p.nome || '');
          const assignedList = String(p.campoAssegnato || p.assegnazione || '').split(',').map(s => s.trim()).filter(Boolean);
          const isHere = assignedList.some(f => f.toLowerCase() === String(ff.name || '').trim().toLowerCase());
          const pConnected = !!(p.chatId || p.telegramChatId);
          return `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-radius:10px;
              background:${isHere ? 'rgba(16,185,129,0.16)' : 'rgba(255,255,255,0.04)'};
              border:1.5px solid ${isHere ? 'rgba(52,211,153,0.65)' : 'rgba(255,255,255,0.10)'};">
              <div style="min-width:0;">
                <div style="font-size:13.5px; font-weight:850; color:${isHere ? '#34D399' : '#F8FAFC'};">
                  👤 ${esc(pShort)} ${pConnected ? '<span style="font-size:10.5px; color:#7DD3FC;">• TG attivo</span>' : ''}
                </div>
                <div style="font-size:11px; color:#94A3B8; margin-top:2px;">
                  ${assignedList.length > 0 ? `Campi: ${esc(assignedList.join(', '))}` : 'Nessun campo assegnato'}
                </div>
              </div>
              <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                ${isHere ? `
                  <span style="font-size:11.5px; font-weight:800; color:#34D399; padding:4px 8px;">✓ Assegnato</span>
                ` : `
                  <button type="button"
                    onclick="setFieldCaposquadraQuick('${escJs(ff.id)}', '${escJs(p.id)}').then(() => closeFieldCaposquadraModal())"
                    style="background:linear-gradient(135deg, #10B981 0%, #059669 100%); border:none; color:#042014; border-radius:8px; padding:6px 12px; font-size:12px; font-weight:900; cursor:pointer;">
                    Assegna
                  </button>
                `}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  ` : `
    <div style="background:rgba(255,255,255,0.03); border:1px dashed rgba(255,255,255,0.14); border-radius:10px; padding:10px 12px; font-size:12px; color:#94A3B8;">
      Nessun caposquadra ancora inserito in <strong>Setup Aziendale → Personale (Campo)</strong>. Puoi cercarlo nei contatti o aggiungerlo qui sotto.
    </div>
  `;

  const overlay = document.createElement('div');
  overlay.id = 'fieldCaposquadraOverlay';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:10000; background:rgba(2,10,6,0.72); backdrop-filter:blur(4px); display:flex; align-items:center; justify-content:center; padding:16px;';
  overlay.onclick = (e) => { if (e.target === overlay) closeFieldCaposquadraModal(); };

  overlay.innerHTML = `
    <div style="width:100%; max-width:520px; background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.35); border-radius:16px; box-shadow:0 20px 50px rgba(0,0,0,0.6); overflow:hidden;">
      <div style="display:flex; align-items:center; justify-content:space-between; padding:16px 18px; border-bottom:1px solid rgba(52,211,153,0.18);">
        <div>
          <div style="font-size:15.5px; font-weight:900; color:#F8FAFC;">👤 Gestisci Caposquadra — ${esc(ff.name)}</div>
          <div style="font-size:12px; color:#94A3B8; margin-top:2px;">Scegli tra i capisquadra di campo (anche su più campi) o cerca nei contatti.</div>
        </div>
        <button type="button" onclick="closeFieldCaposquadraModal()"
          style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:#CBD5E1; width:30px; height:30px; border-radius:8px; cursor:pointer; font-size:15px; font-weight:800; display:flex; align-items:center; justify-content:center;">✕</button>
      </div>
      <div style="padding:16px 18px; display:flex; flex-direction:column; gap:14px; max-height:76vh; overflow-y:auto;">
        ${currentSectionHtml}
        ${capisSetupHtml}

        <div>
          <label style="display:block; font-size:11.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#94A3B8; margin-bottom:6px;">
            📇 Cerca nei Contatti
          </label>
          <input type="text" id="capoPickerSearchInput" placeholder="Scrivi nome o numero di telefono..."
            oninput="_renderCaposquadraSearchResults('${escJs(ff.id)}', this.value)"
            style="width:100%; box-sizing:border-box; background:#07130D; border:1.5px solid rgba(52,211,153,0.35); color:#F8FAFC; border-radius:10px; padding:10px 12px; font-size:13.5px; font-weight:700; outline:none;">
          <div id="capoPickerResultsBox" style="margin-top:8px; display:flex; flex-direction:column; gap:7px; max-height:220px; overflow-y:auto;"></div>
        </div>

        <div style="border-top:1px solid rgba(255,255,255,0.09); padding-top:12px;">
          <div style="font-size:11.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#94A3B8; margin-bottom:8px;">
            ➕ Oppure aggiungi nuovo caposquadra
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <input type="text" id="capoPickerNewName" placeholder="Nome e Cognome"
              style="background:#07130D; border:1px solid rgba(255,255,255,0.16); color:#F8FAFC; border-radius:8px; padding:8px 10px; font-size:13px; font-weight:700;">
            <input type="tel" id="capoPickerNewTel" placeholder="Telefono WhatsApp (es. 333...)"
              style="background:#07130D; border:1px solid rgba(255,255,255,0.16); color:#F8FAFC; border-radius:8px; padding:8px 10px; font-size:13px; font-weight:700;">
          </div>
          <button type="button"
            onclick="_assignContactAsCaposquadra('${escJs(ff.id)}', document.getElementById('capoPickerNewName').value, document.getElementById('capoPickerNewTel').value, '', '', true)"
            style="margin-top:8px; width:100%; background:linear-gradient(135deg, #16A34A 0%, #15803D 100%); border:none; color:#FFFFFF; border-radius:10px; padding:10px 14px; font-size:13px; font-weight:850; cursor:pointer;">
            📲 Aggiungi Caposquadra & Invia Invito WhatsApp
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  _renderCaposquadraSearchResults(ff.id, '');
}
window.openFieldCaposquadraModal = openFieldCaposquadraModal;

function setFieldContainerQuick(fieldId, containerName) {
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;
  ff.contenitoreRaccolta = String(containerName || '').trim();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof renderFarmFieldsSection === 'function') renderFarmFieldsSection();
  if (typeof renderFieldSimulatorSection === 'function') renderFieldSimulatorSection();
  if (typeof showToast === 'function') {
    showToast(ff.contenitoreRaccolta
      ? `Contenitore di ${ff.name} impostato su ${ff.contenitoreRaccolta}!`
      : `Contenitore rimosso da ${ff.name}.`);
  }
}
window.setFieldContainerQuick = setFieldContainerQuick;

async function setFieldCaposquadraQuick(fieldId, personId) {
  const ff = farmFields.find(x => x.id === fieldId);
  if (!ff) return;
  const list = (typeof getPersonaleList === 'function')
    ? getPersonaleList()
    : (Array.isArray(window.personale) ? window.personale : []);
  const fieldName = String(ff.name || '').trim();
  const fieldLow = fieldName.toLowerCase();
  const targetPid = String(personId || '').trim();

  const _splitFields = (str) => String(str || '').split(',').map(s => s.trim()).filter(Boolean);

  const toSync = [];
  list.forEach(p => {
    if (!p) return;
    const rep = (typeof _resolvePersonaleReparto === 'function')
      ? _resolvePersonaleReparto(p)
      : String(p.reparto || '').trim().toLowerCase();
    if (rep !== 'campo') return;
    const pid = String(p.id || '').trim();
    const curFields = _splitFields(p.campoAssegnato || p.assegnazione || '');
    const hasField = curFields.some(f => f.toLowerCase() === fieldLow);

    if (targetPid && pid === targetPid) {
      const nextFields = hasField ? curFields : [...curFields, fieldName];
      const nextStr = nextFields.join(', ');
      p.campoAssegnato = nextStr;
      p.assegnazione = nextStr;
      p.ruolo = 'Caposquadra';
      toSync.push({ id: p.id, assegnazione: nextStr });
    } else if (hasField) {
      const nextFields = curFields.filter(f => f.toLowerCase() !== fieldLow);
      const nextStr = nextFields.join(', ');
      p.campoAssegnato = nextStr;
      p.assegnazione = nextStr;
      p.ruolo = 'Caposquadra';
      toSync.push({ id: p.id, assegnazione: nextStr });
    }
  });

  window._tgLastLocalMutationAt = Date.now();
  try { localStorage.setItem('agri_personale', JSON.stringify(list)); } catch (e) {}

  if (typeof callPersonaleApi === 'function') {
    for (const item of toSync) {
      try {
        await callPersonaleApi('/api/personale/assegna', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item)
        });
      } catch (err) {
        console.warn('[CAMPI] Errore sincronizzazione caposquadra:', err);
      }
    }
  }

  _renderCampiColtivazioneModalContent();
  if (typeof renderFieldSimulatorSection === 'function') renderFieldSimulatorSection();
  if (typeof renderPersonaleSetupSection === 'function') renderPersonaleSetupSection();

  if (typeof showToast === 'function') {
    const sel = targetPid ? list.find(p => String(p?.id || '') === targetPid) : null;
    const shortName = sel
      ? (typeof _formatShortPersonName === 'function' ? _formatShortPersonName(sel.nome) : sel.nome)
      : '';
    showToast(shortName
      ? `👤 ${shortName} assegnato a ${fieldName}!`
      : `Caposquadra rimosso da ${fieldName}.`);
  }
}
window.setFieldCaposquadraQuick = setFieldCaposquadraQuick;

function _renderCampiColtivazioneModalContent() {
  const overlay = document.getElementById('campiColtivazioneModalOverlay');
  if (!overlay) return;

  const prodList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
  const sortedProds = [...prodList].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' })
  );
  const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const thS = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:11px 14px; white-space:nowrap;';

  overlay.innerHTML = `
    <div style="width:100%; max-width:1120px; max-height:86vh; display:flex; flex-direction:column; background:linear-gradient(145deg, #091B12 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.45); border-radius:16px; box-shadow:0 20px 50px rgba(0,0,0,0.6); overflow:hidden;">
      <div style="display:flex; justify-content:space-between; align-items:center; padding:16px 20px; border-bottom:1px solid rgba(52,211,153,0.22); gap:12px; flex-wrap:wrap;">
        <div>
          <div style="font-size:17px; font-weight:900; color:#F8FAFC;">🗺️ Campi in Raccolta</div>
          <div style="font-size:12px; color:#94A3B8; margin-top:2px;">Assegna a ogni campo il prodotto destinato, il contenitore di raccolta e il caposquadra.</div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" onclick="closeCampiColtivazioneModal(); openNewFieldModal();"
            style="background:linear-gradient(135deg, #10B981, #059669); color:#042F2E; border:none; border-radius:9px; padding:8px 14px; font-size:12.5px; font-weight:900; cursor:pointer;">
            ➕ Nuovo Campo
          </button>
          <button type="button" onclick="closeCampiColtivazioneModal()"
            style="width:34px; height:34px; border-radius:9px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); color:#E2E8F0; font-size:16px; font-weight:800; cursor:pointer;">✕</button>
        </div>
      </div>

      <div style="padding:16px 20px; overflow-y:auto;">
        ${sortedProds.length === 0 ? `
          <div style="margin-bottom:12px; padding:10px 14px; border-radius:10px; background:rgba(251,191,36,0.12); border:1px solid rgba(251,191,36,0.35); color:#FCD34D; font-size:12.5px; font-weight:700;">
            ⚠️ Nessun prodotto configurato in <strong>Setup Azienda → Prodotti in Raccolta</strong>. Aggiungi prima i prodotti lì per poterli assegnare ai campi.
          </div>
        ` : ''}
        <div style="border-radius:12px; border:1px solid rgba(52,211,153,0.25); overflow-x:auto;">
          <table style="width:100%; border-collapse:collapse; min-width:620px; text-align:left;">
            <thead>
              <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
                <th style="${thS}">Campo</th>
                <th style="${thS}">Tipologia &amp; Metratura</th>
                <th style="${thS}">Raccolto Destinato</th>
                <th style="${thS}">Contenitore Raccolta</th>
                <th style="${thS}">Caposquadra</th>
                <th style="${thS} text-align:right;">Azioni</th>
              </tr>
            </thead>
            <tbody>
              ${farmFields.length === 0 ? `
                <tr><td colspan="6" style="padding:28px 16px; text-align:center; color:#94A3B8; font-size:13px;">Nessun campo configurato.</td></tr>
              ` : farmFields.map(ff => {
                ensureFieldDimensions(ff);
                const cur = String(ff.raccoltoDestinato || '').trim();
                const opts = `<option value="">— Da assegnare —</option>` +
                  sortedProds.map(p => `<option value="${esc(p.name)}" ${String(p.name || '').toLowerCase() === cur.toLowerCase() ? 'selected' : ''}>${esc((p.icon || '🌱') + ' ' + p.name)}</option>`).join('');
                const contList = _getFieldContainersForProduct(cur);
                const curCont = String(ff.contenitoreRaccolta || '').trim();
                const contIcon = (name) => name === 'Platoncino' ? '🧺' : (name === 'Cassa' || name === 'Cassetta') ? '🗃️' : (name === 'Bins/Cassone' || name === 'Cassone (Bins)') ? '📥' : '📦';
                const contOpts = !cur
                  ? `<option value="">— Seleziona prodotto —</option>`
                  : contList.length === 0
                    ? `<option value="">— Nessuno in setup —</option>`
                    : `<option value="">— Da assegnare —</option>` + contList.map(c => {
                        const cName = String(c.harvestContainer || '').trim();
                        const w = Number(c.harvestContainerWeight || c.unitWeight) || 0;
                        const wLabel = w > 0 ? ` (${w} kg)` : '';
                        const sel = cName.toLowerCase() === curCont.toLowerCase() ? 'selected' : '';
                        return `<option value="${esc(cName)}" ${sel}>${contIcon(cName)} ${esc(cName + wLabel)}</option>`;
                      }).join('');
                const contDisabled = !cur || contList.length === 0;
                const allPers = (typeof getPersonaleList === 'function')
                  ? getPersonaleList()
                  : (Array.isArray(window.personale) ? window.personale : []);
                const capisList = allPers.filter(p => {
                  if (!p) return false;
                  const rep = (typeof _resolvePersonaleReparto === 'function')
                    ? _resolvePersonaleReparto(p)
                    : String(p.reparto || '').trim().toLowerCase();
                  return rep === 'campo';
                });
                const fieldLow = String(ff.name || '').trim().toLowerCase();
                const assignedCapo = capisList.find(p => String(p.campoAssegnato || p.assegnazione || '').trim().toLowerCase() === fieldLow);
                const assignedCapoId = assignedCapo ? String(assignedCapo.id || '') : '';
                const capoOpts = capisList.length === 0
                  ? `<option value="">— Nessun caposquadra —</option>`
                  : `<option value="">— Da assegnare —</option>` + capisList.map(p => {
                      const pShort = (typeof _formatShortPersonName === 'function') ? _formatShortPersonName(p.nome) : p.nome;
                      const sel = String(p.id || '') === assignedCapoId ? 'selected' : '';
                      return `<option value="${esc(p.id)}" ${sel}>👤 ${esc(pShort)}</option>`;
                    }).join('');
                const capoDisabled = capisList.length === 0;
                return `
                  <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                    <td style="padding:11px 14px; font-size:14.5px; font-weight:850; color:#F8FAFC; white-space:nowrap;">${esc(ff.name)}</td>
                    <td style="padding:11px 14px; font-size:12.5px; color:#94A3B8; white-space:nowrap;">
                      ${esc(ff.type || 'Pieno Campo')} • <strong style="color:#34D399;">${ff.sqm.toLocaleString('it-IT')} m²</strong>
                    </td>
                    <td style="padding:11px 14px;">
                      <select onchange="setFieldCropQuick('${esc(ff.id)}', this.value)"
                        style="width:100%; min-width:170px; background:#07130D; border:1px solid rgba(52,211,153,0.4); color:#F8FAFC; border-radius:8px; padding:7px 10px; font-size:13px; font-weight:750;">
                        ${opts}
                      </select>
                    </td>
                    <td style="padding:11px 14px;">
                      <select onchange="setFieldContainerQuick('${esc(ff.id)}', this.value)" ${contDisabled ? 'disabled' : ''}
                        style="width:100%; min-width:170px; background:#07130D; border:1px solid ${contDisabled ? 'rgba(255,255,255,0.12)' : 'rgba(52,211,153,0.4)'}; color:${contDisabled ? '#64748B' : '#F8FAFC'}; border-radius:8px; padding:7px 10px; font-size:13px; font-weight:750; ${contDisabled ? 'opacity:0.7; cursor:not-allowed;' : ''}">
                        ${contOpts}
                      </select>
                    </td>
                    <td style="padding:11px 14px;">
                      <select onchange="setFieldCaposquadraQuick('${esc(ff.id)}', this.value)" ${capoDisabled ? 'disabled' : ''}
                        style="width:100%; min-width:165px; background:#07130D; border:1px solid ${capoDisabled ? 'rgba(255,255,255,0.12)' : 'rgba(52,211,153,0.4)'}; color:${capoDisabled ? '#64748B' : '#F8FAFC'}; border-radius:8px; padding:7px 10px; font-size:13px; font-weight:750; ${capoDisabled ? 'opacity:0.7; cursor:not-allowed;' : ''}">
                        ${capoOpts}
                      </select>
                    </td>
                    <td style="padding:11px 14px; text-align:right; white-space:nowrap;">
                      <button type="button" onclick="closeCampiColtivazioneModal(); openEditFieldModal('${esc(ff.id)}');"
                        style="padding:6px 10px; font-size:12px; font-weight:750; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.15); color:#F8FAFC; border-radius:8px; cursor:pointer;">✏️ Modifica</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div style="padding:12px 20px; border-top:1px solid rgba(52,211,153,0.22); display:flex; justify-content:flex-end;">
        <button type="button" onclick="closeCampiColtivazioneModal()"
          style="background:linear-gradient(135deg, #10B981, #059669); border:none; color:#041E14; padding:9px 20px; border-radius:9px; font-size:13px; font-weight:900; cursor:pointer;">
          ✓ Chiudi
        </button>
      </div>
    </div>
  `;
}
