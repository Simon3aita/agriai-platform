/**
 * AiGrario — Dashboard Titolare
 * Modulo: 12_setup_bot_telegram.js
 * Descrizione: Gestione e configurazione dell'unico Bot Telegram Centrale dell'Azienda
 *              con identificazione automatica del mittente, ruoli autorizzati e inviti WhatsApp:
 *              1. 🌾 Ruolo Campo & Raccolta (Capisquadra / Operai)
 *              2. 📦 Ruolo Magazzino & Celle Frigorifere (Bilancia & Stoccaggio)
 *              3. 💼 Ruolo Commerciale & Ordini (Vendite & Picking)
 *              4. 👑 Ruolo Titolare & Direzione (Accesso Completo Multi-Ruolo, Report & Supervisione)
 */

if (!window.telegramBots) {
  window.telegramBots = {
    ownerTelegram: '',
    extraContacts: [],
    revokedContacts: [],
    botCentrale: { name: '', token: '', chatId: '', active: false, webhookActive: false },
    botCampo: { name: '', token: '', chatId: '', active: false },
    botMagazzino: { name: '', token: '', chatId: '', active: false },
    botCommerciale: { name: '', token: '', chatId: '', active: false },
    botTitolare: { name: '', token: '', chatId: '', active: false }
  };
}

function _getCentralBotConfig() {
  const tb = window.telegramBots || {};
  const central = tb.botCentrale || {};
  if ((central.token || '').trim() || (central.name || '').trim()) {
    return central;
  }
  for (const k of ['botCampo', 'botTitolare', 'botMagazzino', 'botCommerciale']) {
    const leg = tb[k];
    if (leg && ((leg.token || '').trim() || (leg.name || '').trim())) {
      return leg;
    }
  }
  return central;
}

function _getCentralBotHandle() {
  const nameInput = document.getElementById('tg_name_botCentrale');
  const raw = nameInput ? nameInput.value : (_getCentralBotConfig().name || '');
  return _cleanTgHandle(raw);
}

const BOT_ROLE_META = {
  botCentrale: {
    label: 'Bot Telegram Centrale Aziendale',
    shortLabel: 'Bot Centrale Aziendale',
    icon: '🤖',
    reparto: 'all',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il Bot Telegram Centrale "${botHandle}" di ${azienda}. Il bot riconoscerà automaticamente il tuo ruolo autorizzato. Apri il link qui sotto e premi AVVIA:`
  },
  botCampo: {
    label: '1. Ruolo Campo & Raccolta',
    shortLabel: 'Ruolo Campo & Raccolta',
    icon: '🌾',
    reparto: 'campo',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il Bot Telegram Centrale "${botHandle}" di ${azienda} per il tuo ruolo Campo & Raccolta (invio carichi e note vocali). Apri il link qui sotto e premi AVVIA:`
  },
  botMagazzino: {
    label: '2. Ruolo Magazzino & Celle Frigo',
    shortLabel: 'Ruolo Magazzino & Celle Frigo',
    icon: '📦',
    reparto: 'magazzino',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il Bot Telegram Centrale "${botHandle}" di ${azienda} per il tuo ruolo Magazzino (bilancia, pesate e celle frigorifere). Apri il link qui sotto e premi AVVIA:`
  },
  botCommerciale: {
    label: '3. Ruolo Commerciale & Ordini',
    shortLabel: 'Ruolo Commerciale & Ordini',
    icon: '💼',
    reparto: 'commerciale',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il Bot Telegram Centrale "${botHandle}" di ${azienda} per il tuo ruolo Commerciale & Spedizioni (ordini B2B e partenze). Apri il link qui sotto e premi AVVIA:`
  },
  botTitolare: {
    label: '4. Ruolo Titolare & Direzione',
    shortLabel: 'Ruolo Titolare & Direzione',
    icon: '👑',
    reparto: 'direzione',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il Bot Telegram Centrale "${botHandle}" di ${azienda} con accesso completo Direzione & Supervisione. Apri il link qui sotto e premi AVVIA:`
  }
};

function _escapeAttrTg(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function _cleanTgHandle(raw) {
  return String(raw || '').trim().replace(/^https?:\/\/(www\.)?t\.me\//i, '').replace(/^@+/, '').split('?')[0].replace(/\/.*$/, '').trim();
}

function _getCompanyDisplayName() {
  const subtitleEl = document.getElementById('sidebarCompanySubtitle');
  if (subtitleEl && subtitleEl.textContent.trim()) {
    return subtitleEl.textContent.trim();
  }
  return 'AiGrario';
}

function _getBotHandleForRole(roleKey) {
  const central = _getCentralBotHandle();
  if (central) return central;
  const inputEl = document.getElementById('tg_name_' + roleKey);
  const raw = inputEl ? inputEl.value : (window.telegramBots?.[roleKey]?.name || '');
  return _cleanTgHandle(raw);
}

function _getBotInviteUrl(roleKey, startPayload = 'attiva') {
  const handle = _getBotHandleForRole(roleKey);
  if (!handle) return '';
  return `https://t.me/${handle}?start=${encodeURIComponent(startPayload)}`;
}

function _copyTextToClipboard(text, successMsg) {
  const finish = () => {
    if (typeof showToast === 'function') {
      showToast(successMsg || 'Copiato negli appunti!');
    } else {
      alert(successMsg || 'Copiato negli appunti!');
    }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(finish).catch(() => {
      _fallbackCopy(text);
      finish();
    });
  } else {
    _fallbackCopy(text);
    finish();
  }
}

function _fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}

function updateTelegramBadge() {
  const badge = document.getElementById('setupBadge_telegram');
  if (!badge) return;
  const centralCfg = _getCentralBotConfig();
  const hasToken = (centralCfg?.token || '').trim().length > 10;
  if (hasToken && centralCfg?.webhookActive) {
    badge.textContent = 'Bot Centrale Attivo';
    badge.style.background = 'rgba(16, 185, 129, 0.2)';
    badge.style.color = '#34D399';
  } else if (hasToken) {
    badge.textContent = 'Bot Centrale Configurato';
    badge.style.background = 'rgba(245, 158, 11, 0.2)';
    badge.style.color = '#FBBF24';
  } else {
    badge.textContent = 'Bot da Configurare';
    badge.style.background = 'rgba(56, 189, 248, 0.18)';
    badge.style.color = '#38BDF8';
  }
}

function _getPersonaleForInvites() {
  if (Array.isArray(window.personale) && window.personale.length > 0) {
    return window.personale;
  }
  try {
    const saved = localStorage.getItem('agri_personale');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
}

function _getRoleKeyByReparto(reparto) {
  const rep = String(reparto || '').trim().toLowerCase();
  if (rep === 'magazzino') return 'botMagazzino';
  if (rep === 'commerciale' || rep === 'spedizioni' || rep === 'ordini') return 'botCommerciale';
  if (rep === 'direzione' || rep === 'titolare' || rep === 'supervisore') return 'botTitolare';
  return 'botCampo';
}

function _renderBotInviteBar(roleKey) {
  return `
    <div style="display:grid; grid-template-columns: 1fr auto; gap:8px; margin-top:8px;">
      <button type="button" onclick="inviaInvitoTelegramBot('${roleKey}')"
        title="Apre il tuo Telegram con la lista dei tuoi contatti per inviare l'invito di attivazione"
        style="background:linear-gradient(135deg, rgba(14,165,233,0.22) 0%, rgba(2,132,199,0.34) 100%); border:1px solid rgba(56,189,248,0.5); color:#E0F2FE; font-weight:800; font-size:12px; padding:8px 12px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px; transition:all 0.2s ease;"
        onmouseenter="this.style.background='rgba(14,165,233,0.4)'; this.style.borderColor='#38BDF8';"
        onmouseleave="this.style.background='linear-gradient(135deg, rgba(14,165,233,0.22) 0%, rgba(2,132,199,0.34) 100%)'; this.style.borderColor='rgba(56,189,248,0.5)';"
      >
        <span>✈️</span>
        <span>Invita Contatti Telegram</span>
      </button>
      <button type="button" onclick="copiaLinkInvitoBot('${roleKey}')"
        title="Copia il link diretto di attivazione del Bot"
        style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.16); color:#CBD5E1; font-weight:700; font-size:12px; padding:8px 11px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; transition:all 0.2s ease;"
        onmouseenter="this.style.background='rgba(255,255,255,0.14)'; this.style.color='white';"
        onmouseleave="this.style.background='rgba(255,255,255,0.06)'; this.style.color='#CBD5E1';"
      >
        <span>📋</span>
        <span>Copia Link</span>
      </button>
    </div>
  `;
}

const UNIFIED_BOT_STYLE = {
  border: 'rgba(16,185,129,0.38)',
  borderHover: 'rgba(52,211,153,0.8)',
  bgIcon: 'rgba(16,185,129,0.16)',
  accent: '#34D399',
  btnBg: 'rgba(16,185,129,0.15)',
  btnBorder: 'rgba(16,185,129,0.45)'
};

const BOT_CARD_CONFIG = {
  botCentrale: {
    icon: '🤖',
    avatarUrl: '/bot_avatars/bot_centrale.jpg?v=2',
    brandSuffix: 'AiGrario',
    title: 'Bot Telegram Centrale Aziendale',
    subtitle: 'Unico bot per tutti i reparti con riconoscimento automatico mittente e filtro per ruolo',
    placeholder: '@NomeAzienda_AiGrario_bot',
    webhookLabel: 'Ascolto Centrale',
    ...UNIFIED_BOT_STYLE
  },
  botCampo: {
    icon: '🌾',
    avatarUrl: '/bot_avatars/bot_campo.jpg',
    brandSuffix: 'Campo',
    title: '1. Ruolo Campo & Raccolta',
    subtitle: 'Capisquadra e braccianti nei filari • Invii carichi, correzioni e segnalazioni campo',
    placeholder: '@NomeAzienda_AiGrario_bot',
    webhookLabel: 'Ascolto Vocale',
    ...UNIFIED_BOT_STYLE
  },
  botMagazzino: {
    icon: '📦',
    avatarUrl: '/bot_avatars/bot_magazzino.jpg',
    brandSuffix: 'Magazzino',
    title: '2. Ruolo Magazzino & Celle Frigo',
    subtitle: 'Magazziniere, bilancia pesatura e carrellisti • Pesate, tare e lavorazioni',
    placeholder: '@NomeAzienda_AiGrario_bot',
    webhookLabel: 'Ascolto Magazzino',
    ...UNIFIED_BOT_STYLE
  },
  botCommerciale: {
    icon: '💼',
    avatarUrl: '/bot_avatars/bot_commerciale.jpg',
    brandSuffix: 'Commerciale',
    title: '3. Ruolo Commerciale & Ordini',
    subtitle: 'Ufficio vendite, commerciali e spedizioni • Ordini B2B e partenze',
    placeholder: '@NomeAzienda_AiGrario_bot',
    webhookLabel: 'Ascolto Commerciale',
    ...UNIFIED_BOT_STYLE
  },
  botTitolare: {
    icon: '👑',
    avatarUrl: '/bot_avatars/bot_titolare.jpg',
    brandSuffix: 'Direzione',
    title: '4. Ruolo Titolare & Direzione',
    subtitle: 'Accesso completo (Campo, Magazzino, Commerciale) • Alert e riepiloghi live',
    placeholder: '@NomeAzienda_AiGrario_bot',
    webhookLabel: 'Ascolto Direzione',
    ...UNIFIED_BOT_STYLE
  }
};

function _renderBotAvatarBadgeHtml(cfg, size = 46, radius = 11) {
  if (cfg?.avatarUrl) {
    return `
      <div style="width:${size}px; height:${size}px; flex-shrink:0; border-radius:${radius}px; overflow:hidden; background:${cfg.bgIcon}; border:1px solid rgba(52,211,153,0.42); display:flex; align-items:center; justify-content:center; box-shadow:0 4px 12px rgba(0,0,0,0.28);">
        <img src="${cfg.avatarUrl}" alt="${_escapeAttrTg(cfg.title)}" style="width:100%; height:100%; object-fit:cover; display:block;"
          onerror="this.style.display='none'; this.parentElement.textContent='${cfg.icon}';">
      </div>
    `;
  }
  return `<div style="font-size:${Math.round(size * 0.56)}px; width:${size}px; height:${size}px; flex-shrink:0; background:${cfg.bgIcon}; border-radius:${radius}px; display:flex; align-items:center; justify-content:center;">${cfg.icon}</div>`;
}

function _getBotStatusBadgeHtml(botCfg) {
  const token = (botCfg?.token || '').trim();
  if (botCfg?.webhookActive && token.length > 10) {
    return `<span style="font-size:11px; padding:3px 9px; border-radius:6px; background:rgba(16,185,129,0.22); color:#34D399; font-weight:800; border:1px solid rgba(16,185,129,0.5); white-space:nowrap;">🟢 WEBHOOK ATTIVO</span>`;
  }
  if (token.length > 10) {
    return `<span style="font-size:11px; padding:3px 9px; border-radius:6px; background:rgba(16,185,129,0.2); color:#34D399; font-weight:700; border:1px solid rgba(16,185,129,0.4); white-space:nowrap;">🟢 ATTIVO</span>`;
  }
  return `<span style="font-size:11px; padding:3px 9px; border-radius:6px; background:rgba(148,163,184,0.15); color:#94A3B8; font-weight:600; border:1px solid rgba(148,163,184,0.3); white-space:nowrap;">⚪ IN ATTESA DI TOKEN</span>`;
}

function _countAuthorizedForRole(roleKey) {
  const tb = _ensureTelegramContactsStore();
  if (roleKey === 'botTitolare') {
    const sups = Array.isArray(tb.supervisori) ? tb.supervisori : [];
    const activeSups = sups.filter(s => s && s.attivo !== false);
    const connected = activeSups.filter(s => String(s.telegramChatId || s.chatId || '').trim()).length;
    return { total: activeSups.length, connected };
  }
  const pers = _getPersonaleForInvites();
  const list = pers.filter(p => {
    if (!p) return false;
    const rep = String(p.reparto || '').trim().toLowerCase();
    if (roleKey === 'botCampo') return rep === 'campo';
    if (roleKey === 'botMagazzino') return rep === 'magazzino';
    if (roleKey === 'botCommerciale') return rep === 'ordini' || rep === 'commerciale' || rep === 'spedizioni';
    return false;
  });
  const active = list.filter(p => !_isContactRevoked(p, roleKey));
  const connected = active.filter(p => String(p.telegramChatId || p.chatId || '').trim()).length;
  return { total: active.length, connected };
}

function _markTelegramLocalMutation() {
  window._tgLastLocalMutationAt = Date.now();
}

function _refreshTelegramRoleCardBadges() {
  ['botCampo', 'botMagazzino', 'botCommerciale', 'botTitolare'].forEach(roleKey => {
    const badgeEl = document.getElementById(`roleCardCountBadge_${roleKey}`);
    if (!badgeEl) return;
    const counts = _countAuthorizedForRole(roleKey);
    badgeEl.textContent = counts.total > 0 ? `${counts.connected}/${counts.total} Attivi` : 'Nessun addetto';
    if (counts.connected > 0) {
      badgeEl.style.background = 'rgba(16,185,129,0.2)';
      badgeEl.style.color = '#34D399';
      badgeEl.style.border = '1px solid rgba(16,185,129,0.4)';
    } else {
      badgeEl.style.background = 'rgba(148,163,184,0.14)';
      badgeEl.style.color = '#94A3B8';
      badgeEl.style.border = '1px solid rgba(148,163,184,0.28)';
    }
  });
}

function _buildTelegramActivationSignature(personale, supervisori, ownerTelegram, revokedContacts) {
  const persSig = (Array.isArray(personale) ? personale : [])
    .map(p => [
      String(p?.id || ''),
      String(p?.reparto || '').toLowerCase(),
      String(p?.campoAssegnato || p?.assegnazione || '').trim(),
      String(p?.telegramChatId || p?.chatId || '').trim(),
      String(p?.telegramUsername || p?.username || '').trim().toLowerCase(),
      p?.canaleRevocato === true ? '1' : '0',
      p?.attivo === false ? '0' : '1'
    ].join('|'))
    .sort()
    .join(';');
  const supSig = (Array.isArray(supervisori) ? supervisori : [])
    .map(s => [
      String(s?.id || ''),
      String(s?.telegramChatId || s?.chatId || '').trim(),
      String(s?.telegramUsername || s?.username || '').trim().toLowerCase(),
      s?.attivo === false ? '0' : '1'
    ].join('|'))
    .sort()
    .join(';');
  const revSig = (Array.isArray(revokedContacts) ? revokedContacts : [])
    .map(r => [
      String(r?.roleKey || ''),
      String(r?.contactId || ''),
      String(r?.telefono || '')
    ].join('|'))
    .sort()
    .join(';');
  return `${persSig}#${supSig}#${String(ownerTelegram || '').trim().toLowerCase()}#${revSig}`;
}

function _hasFocusedInputInside(containerId) {
  const container = document.getElementById(containerId);
  const active = document.activeElement;
  if (!container || !active) return false;
  if (!container.contains(active)) return false;
  const tag = String(active.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function _stopTelegramActivationPolling() {
  if (window._tgActivationPollTimer) {
    clearInterval(window._tgActivationPollTimer);
    window._tgActivationPollTimer = null;
  }
  window._tgActivationPollIntervalMs = 0;
}

function _isElementVisibleInDom(el) {
  return Boolean(el && (el.offsetParent !== null || (el.getClientRects && el.getClientRects().length > 0)));
}

async function syncTelegramActivationsLive(options = {}) {
  const force = Boolean(options && options.force);
  const isInitial = Boolean(options && options.isInitial);
  if (window._tgActivationSyncInFlight) return;
  if (document.hidden && !force) return;

  const popupOpen = Boolean(document.getElementById('telegramInvitesPopupModal'));
  const tgSecVisible = _isElementVisibleInDom(document.getElementById('telegramSetupContainer'));
  const persSecVisible = _isElementVisibleInDom(document.getElementById('personaleSetupContainer'));
  if (!force && !popupOpen && !tgSecVisible && !persSecVisible) {
    return;
  }

  window._tgActivationSyncInFlight = true;
  const startedAt = Date.now();
  try {
    const tb = _ensureTelegramContactsStore();
    const prevPers = _getPersonaleForInvites();
    const prevSups = Array.isArray(tb.supervisori) ? tb.supervisori : [];
    const prevConnectedIds = new Set();
    prevPers.forEach(p => {
      if (p && p.id && String(p.telegramChatId || p.chatId || '').trim()) {
        prevConnectedIds.add('p:' + String(p.id));
      }
    });
    prevSups.forEach(s => {
      if (s && s.id && String(s.telegramChatId || s.chatId || '').trim()) {
        prevConnectedIds.add('s:' + String(s.id));
      }
    });

    const prevSig = _buildTelegramActivationSignature(prevPers, prevSups, tb.ownerTelegram || '', tb.revokedContacts || []);

    const res = await fetch('/api/personale', { cache: 'no-store', credentials: 'same-origin' });
    if (!res || !res.ok) return;
    const data = await res.json();
    if (!data || !data.ok || !Array.isArray(data.personale)) return;

    if ((window._tgLastLocalMutationAt || 0) >= startedAt - 500) {
      return;
    }

    const serverPers = data.personale;
    const serverSups = Array.isArray(data.supervisori) ? data.supervisori : prevSups;
    const serverOwner = typeof data.ownerTelegram === 'string' ? data.ownerTelegram : (tb.ownerTelegram || '');
    const serverRevoked = Array.isArray(data.revokedContacts) ? data.revokedContacts : (tb.revokedContacts || []);

    const newSig = _buildTelegramActivationSignature(serverPers, serverSups, serverOwner, serverRevoked);
    if (newSig === prevSig) return;

    if (
      _hasFocusedInputInside('campoBadgesGridContainer') ||
      _hasFocusedInputInside('magazzinoBadgesGridContainer') ||
      _hasFocusedInputInside('commercialeBadgesGridContainer')
    ) {
      return;
    }

    window.personale = serverPers;
    try {
      localStorage.setItem('agri_personale', JSON.stringify(serverPers));
    } catch (e) {}

    tb.supervisori = serverSups;
    tb.ownerTelegram = serverOwner;
    tb.revokedContacts = serverRevoked;
    if (!window.telegramBots || typeof window.telegramBots !== 'object') {
      window.telegramBots = {};
    }
    Object.assign(window.telegramBots, tb);
    try {
      localStorage.setItem('agri_telegram_bots', JSON.stringify(window.telegramBots));
    } catch (e) {}

    if (!isInitial && typeof showToast === 'function') {
      const newlyActivated = [];
      serverPers.forEach(p => {
        if (p && p.id && String(p.telegramChatId || p.chatId || '').trim() && !prevConnectedIds.has('p:' + String(p.id))) {
          newlyActivated.push(p.nome || 'Operatore');
        }
      });
      serverSups.forEach(s => {
        if (s && s.id && String(s.telegramChatId || s.chatId || '').trim() && !prevConnectedIds.has('s:' + String(s.id))) {
          newlyActivated.push(s.nome || 'Supervisore');
        }
      });
      if (newlyActivated.length > 0) {
        showToast(`🟢 ${newlyActivated.join(', ')} ha attivato Telegram!`);
      }
    }

    _refreshTelegramRoleCardBadges();

    if (document.getElementById('campoBadgesGridContainer')) {
      _refreshCampoBadgesGrid();
    }
    if (document.getElementById('magazzinoBadgesGridContainer')) {
      _refreshMagazzinoBadgesGrid();
    }
    if (document.getElementById('commercialeBadgesGridContainer')) {
      _refreshCommercialeBadgesGrid();
    }
    const supCont = document.getElementById('tgSupervisoriListContainer');
    if (supCont) {
      supCont.innerHTML = _renderSupervisoriRows();
    }
    if (document.getElementById('tgPopupContactsListContainer')) {
      _refreshPopupContactsList();
    }

    const pModal = document.getElementById('personaleModal');
    const isPModalOpen = Boolean(pModal && pModal.style.display && pModal.style.display !== 'none');
    if (typeof updatePersonaleBadge === 'function') {
      updatePersonaleBadge();
    }
    if (persSecVisible && !isPModalOpen && typeof renderPersonaleSetupSection === 'function') {
      renderPersonaleSetupSection();
    }
    const simPage = document.getElementById('sector-simulatore-campo');
    if (simPage && simPage.classList.contains('active') && typeof renderFieldSimulatorSection === 'function') {
      renderFieldSimulatorSection();
    }
  } catch (e) {
    // Ignora errori temporanei di rete in background
  } finally {
    window._tgActivationSyncInFlight = false;
  }
}

function _startTelegramActivationPolling(intervalMs = 3000) {
  const targetMs = Math.max(1500, Number(intervalMs) || 3000);
  if (window._tgActivationPollTimer && window._tgActivationPollIntervalMs === targetMs) {
    return;
  }
  _stopTelegramActivationPolling();
  window._tgActivationPollIntervalMs = targetMs;
  window._tgActivationPollTimer = setInterval(() => {
    const popupOpen = Boolean(document.getElementById('telegramInvitesPopupModal'));
    const tgSecVisible = _isElementVisibleInDom(document.getElementById('telegramSetupContainer'));
    const persSecVisible = _isElementVisibleInDom(document.getElementById('personaleSetupContainer'));
    if (!popupOpen && !tgSecVisible && !persSecVisible) {
      _stopTelegramActivationPolling();
      return;
    }
    syncTelegramActivationsLive();
  }, targetMs);
}

if (!window._tgActivationVisibilityBound) {
  window._tgActivationVisibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      syncTelegramActivationsLive();
    }
  });
  window.addEventListener('focus', () => {
    syncTelegramActivationsLive();
  });
}

function renderTelegramSetupSection() {
  const container = document.getElementById('telegramSetupContainer');
  if (!container) return;

  const tb = _ensureTelegramContactsStore();
  const centralCfg = _getCentralBotConfig();
  const centralHandle = _cleanTgHandle(centralCfg.name || '');
  const centralCardCfg = BOT_CARD_CONFIG.botCentrale;

  const renderRoleInviteCard = (roleKey) => {
    const cfg = BOT_CARD_CONFIG[roleKey];
    const counts = _countAuthorizedForRole(roleKey);
    const badgeLabel = counts.total > 0
      ? `${counts.connected}/${counts.total} Attivi`
      : 'Nessun addetto';
    const badgeStyle = counts.connected > 0
      ? 'background:rgba(16,185,129,0.2); color:#34D399; border:1px solid rgba(16,185,129,0.4);'
      : 'background:rgba(148,163,184,0.14); color:#94A3B8; border:1px solid rgba(148,163,184,0.28);';

    return `
      <div class="card" role="button" tabindex="0" onclick="apriPopupInvitiTelegram('${roleKey}', true)"
        onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();apriPopupInvitiTelegram('${roleKey}', true);}"
        style="border:1.5px solid ${cfg.border}; background:#0E261B; border-radius:14px; padding:20px 22px; cursor:pointer; transition:all 0.2s ease; display:flex; flex-direction:column; gap:14px;"
        onmouseenter="this.style.borderColor='${cfg.borderHover}'; this.style.transform='translateY(-2px)'; this.style.boxShadow='0 10px 28px rgba(0,0,0,0.35)';"
        onmouseleave="this.style.borderColor='${cfg.border}'; this.style.transform='translateY(0)'; this.style.boxShadow='none';"
      >
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px;">
          <div style="display:flex; align-items:center; gap:12px; min-width:0;">
            ${_renderBotAvatarBadgeHtml(cfg, 46, 11)}
            <div style="min-width:0;">
              <h4 style="font-size:15.5px; color:#F8FAFC; margin:0 0 3px 0; font-weight:800;">${cfg.title}</h4>
              <span style="font-size:11.5px; color:#94A3B8; display:block;">${cfg.subtitle}</span>
            </div>
          </div>
          <span id="roleCardCountBadge_${roleKey}" style="font-size:11px; padding:3px 9px; border-radius:6px; font-weight:750; white-space:nowrap; ${badgeStyle}">${badgeLabel}</span>
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    <!-- Header informativo e pulsanti principali -->
    <div class="card" style="margin-bottom:20px; background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1px solid var(--border);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
        <div style="flex:1; min-width:260px; display:flex; align-items:flex-start; gap:14px;">
          ${_renderBotAvatarBadgeHtml(centralCardCfg, 52, 12)}
          <div style="min-width:0;">
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:6px;">
              <h3 style="color:#38BDF8; margin:0; font-size:18px;">
                Bot Telegram Centrale &amp; Controllo Ruoli Autorizzati
              </h3>
              <div id="status_botCentrale">${_getBotStatusBadgeHtml(centralCfg)}</div>
            </div>
            <p style="font-size:13px; color:#94A3B8; line-height:1.5; max-width:660px; margin:0 0 6px 0;">
              L'azienda utilizza <strong>un unico Bot Telegram centrale</strong>: identifica automaticamente il mittente, verifica il suo ruolo autorizzato e filtra i messaggi non pertinenti. Il <strong>Titolare</strong> ha accesso completo su tutti i reparti.
            </p>
            <div style="font-size:12.5px; font-weight:800; color:${centralHandle ? '#38BDF8' : '#64748B'}; font-family:monospace;">
              ${centralHandle ? '🤖 @' + _escapeAttrTg(centralHandle) : 'Nessun bot configurato — clicca su Configura Telegram'}
            </div>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; gap:8px; align-items:stretch; flex-shrink:0; margin-left:auto; min-width:230px;">
          <button type="button" id="btnOpenWaConnectPopup" onclick="apriPopupCollegaWhatsApp()"
            style="padding:9px 16px; font-size:13px; font-weight:800; color:#042014; background:linear-gradient(135deg, #22C55E 0%, #16A34A 100%); border:1px solid #4ADE80; border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:8px; box-shadow:0 4px 14px rgba(34,197,94,0.32); transition:all 0.2s ease; white-space:nowrap;"
            onmouseenter="this.style.filter='brightness(1.08)'; this.style.transform='translateY(-1px)';"
            onmouseleave="this.style.filter='none'; this.style.transform='translateY(0)';"
          >
            <span>📲</span>
            <span id="btnOpenWaConnectLabel">Collega WhatsApp</span>
          </button>
          <button type="button" id="btnTopConfigTelegram" onclick="apriPopupConfigBot('botCentrale', false)"
            title="Configura Username, Token @BotFather e Webhook del Bot Telegram Centrale"
            style="padding:9px 16px; font-size:13px; font-weight:850; color:#042014; background:linear-gradient(135deg, #38BDF8 0%, #0EA5E9 100%); border:1px solid #7DD3FC; border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:8px; box-shadow:0 4px 14px rgba(56,189,248,0.28); transition:all 0.2s ease; white-space:nowrap;"
            onmouseenter="this.style.filter='brightness(1.08)'; this.style.transform='translateY(-1px)';"
            onmouseleave="this.style.filter='none'; this.style.transform='translateY(0)';"
          >
            <span>⚙️</span>
            <span>Configura Telegram</span>
          </button>
          <button type="button" id="btnTopImportContacts" onclick="document.getElementById('tgTopImportContactsInput').click()"
            title="Importa contatti dalla rubrica (.vcf, .csv o Telegram .json)"
            style="padding:9px 16px; font-size:13px; font-weight:800; color:#E0F2FE; background:rgba(14,165,233,0.18); border:1px solid rgba(56,189,248,0.5); border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:8px; transition:all 0.2s ease; white-space:nowrap;"
            onmouseenter="this.style.background='rgba(14,165,233,0.3)'; this.style.transform='translateY(-1px)';"
            onmouseleave="this.style.background='rgba(14,165,233,0.18)'; this.style.transform='translateY(0)';"
          >
            <span>📥</span>
            <span>Importa Rubrica Contatti</span>
          </button>
          <input type="file" id="tgTopImportContactsInput" accept=".json,.vcf,.csv" style="display:none;" onchange="importaContattiDaFileTelegram(event)">
        </div>
      </div>
    </div>

    <!-- Titolo Griglia Ruoli -->
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
      <div>
        <h4 style="font-size:14.5px; color:#F8FAFC; margin:0; font-weight:800;">👥 Abilitazioni &amp; Inviti WhatsApp per Ruolo Autorizzato</h4>
        <span style="font-size:12px; color:#94A3B8;">Seleziona un reparto per gestire il personale abilitato e inviare i link di accesso personali al Bot Centrale.</span>
      </div>
    </div>

    <!-- Griglia 2x2 dei 4 Ruoli Autorizzati -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(430px, 1fr)); gap:18px; margin-bottom:24px;">
      ${renderRoleInviteCard('botCampo')}
      ${renderRoleInviteCard('botMagazzino')}
      ${renderRoleInviteCard('botCommerciale')}
      ${renderRoleInviteCard('botTitolare')}
    </div>

    <!-- Mini-Guida per BotFather -->
    <div class="card" style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); padding:20px; border-radius:12px;">
      <h4 style="color:#F8FAFC; font-size:14px; margin-bottom:8px; display:flex; align-items:center; gap:8px;">
        💡 Come configurare l'unico Bot Centrale su Telegram in 1 minuto:
      </h4>
      <ol style="margin-left:20px; font-size:12.5px; color:#94A3B8; line-height:1.6;">
        <li>Apri Telegram e cerca l'utente ufficiale <code>@BotFather</code>.</li>
        <li>Invia <code>/newbot</code> una sola volta scegliendo il nome aziendale (es. <em>Azienda Rossi Bot</em>) e uno username che termina con <em>_bot</em>.</li>
        <li>Clicca su <strong>⚙️ Configura Telegram</strong> in alto a destra per inserire Username, Token e attivare il webhook centrale.</li>
        <li>Collega <strong>📲 Collega WhatsApp</strong> e usa i 4 riquadri ruolo qui sotto per abilitare e invitare Capisquadra, Magazzinieri, Commerciali e Supervisori: il bot filtrerà automaticamente i messaggi in base al ruolo di ciascuno!</li>
      </ol>
    </div>
  `;

  updateTelegramBadge();
  aggiornaStatoWhatsAppBridge(true);
  _startTelegramActivationPolling(6000);
  syncTelegramActivationsLive({ isInitial: true });
}

function apriPopupCollegaWhatsApp() {
  chiudiPopupCollegaWhatsApp();

  const overlay = document.createElement('div');
  overlay.id = 'waConnectQrModal';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2, 12, 8, 0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; animation:fadeIn 0.16s ease;';
  overlay.onclick = (e) => {
    if (e.target === overlay) chiudiPopupCollegaWhatsApp();
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:520px; background:linear-gradient(145deg, #071923 0%, #0A2229 55%, #0B251B 100%); border:1.5px solid rgba(37,211,102,0.5); border-radius:16px; padding:22px; box-shadow:0 24px 64px rgba(0,0,0,0.65); position:relative;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:16px; padding-bottom:14px; border-bottom:1px solid rgba(37,211,102,0.2);">
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="width:44px; height:44px; flex-shrink:0; border-radius:12px; background:linear-gradient(135deg, #22C55E 0%, #16A34A 100%); display:flex; align-items:center; justify-content:center; font-size:22px; box-shadow:0 4px 12px rgba(34,197,94,0.32);">
            📲
          </div>
          <div>
            <h3 style="color:#F8FAFC; font-size:16.5px; font-weight:850; margin:0 0 3px 0;">Collega WhatsApp (QR Code)</h3>
            <p style="font-size:12px; color:#94A3B8; margin:0; line-height:1.4;">
              Collega il tuo WhatsApp per inviare gli inviti direttamente dalla dashboard senza passare da WhatsApp Web.
            </p>
          </div>
        </div>
        <button type="button" onclick="chiudiPopupCollegaWhatsApp()" title="Chiudi"
          style="flex-shrink:0; width:32px; height:32px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); color:#E2E8F0; font-size:15px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">
          ✕
        </button>
      </div>

      <div id="waQrBridgeCard" style="background:rgba(16,185,129,0.08); border:1px solid rgba(37,211,102,0.35); border-radius:12px; padding:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:7px; min-width:0;">
            <span id="waBridgeStatusBadge" style="font-size:12.5px; font-weight:800; color:#7DD3FC;">🔄 Verifica stato WhatsApp...</span>
          </div>
          <div id="waBridgeActionBtns" style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;"></div>
        </div>
        <div id="waQrImagePanel" style="display:block; margin-top:12px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.08);">
          <div style="font-size:12px; color:#94A3B8;">⏳ Connessione al servizio WhatsApp in corso...</div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  window._waQrModalEscHandler = (e) => {
    if (e.key === 'Escape') chiudiPopupCollegaWhatsApp();
  };
  document.addEventListener('keydown', window._waQrModalEscHandler);

  // Verifica stato: se non connesso, genera subito il QR Code automaticamente!
  (async () => {
    try {
      const res = await fetch('/api/whatsapp/status');
      const data = await res.json();
      if (data && (data.connected || data.status === 'connected' || (data.status === 'qr' && data.qrDataUrl))) {
        _renderWaBridgeState(data);
      } else {
        await avviaCollegamentoWhatsAppQR(false);
      }
    } catch (err) {
      _renderWaBridgeState({ status: 'unavailable', connected: false, error: 'Servizio WhatsApp non raggiungibile.' });
    }
  })();
}

function chiudiPopupCollegaWhatsApp() {
  _stopWaStatusPolling();
  const modal = document.getElementById('waConnectQrModal');
  if (modal) modal.remove();
  if (window._waQrModalEscHandler) {
    document.removeEventListener('keydown', window._waQrModalEscHandler);
    window._waQrModalEscHandler = null;
  }
}

window.apriPopupCollegaWhatsApp = apriPopupCollegaWhatsApp;
window.chiudiPopupCollegaWhatsApp = chiudiPopupCollegaWhatsApp;

function apriHubCanaleBot(roleKey) {
  const cfg = BOT_CARD_CONFIG[roleKey];
  if (!cfg) return;
  chiudiHubCanaleBot();

  const tb = _ensureTelegramContactsStore();
  const botData = tb[roleKey] || {};
  const handle = _cleanTgHandle(botData.name || '');

  const overlay = document.createElement('div');
  overlay.id = 'botChannelHubModal';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2, 12, 8, 0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; animation:fadeIn 0.16s ease;';
  overlay.onclick = (e) => {
    if (e.target === overlay) chiudiHubCanaleBot();
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:620px; background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid ${cfg.borderHover}; border-radius:16px; padding:22px; box-shadow:0 24px 64px rgba(0,0,0,0.65); position:relative;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:18px; padding-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08);">
        <div style="display:flex; align-items:center; gap:12px;">
          ${_renderBotAvatarBadgeHtml(cfg, 48, 12)}
          <div>
            <h3 style="font-size:17px; color:#F8FAFC; margin:0 0 3px 0; font-weight:850; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>${cfg.title}</span>
              ${_getBotStatusBadgeHtml(botData)}
            </h3>
            <span style="font-size:12px; color:#94A3B8; display:block;">
              ${cfg.subtitle}${handle ? ` • <strong style="color:${cfg.accent}; font-family:monospace;">@${_escapeAttrTg(handle)}</strong>` : ''}
            </span>
          </div>
        </div>
        <button type="button" onclick="chiudiHubCanaleBot()" title="Chiudi"
          style="flex-shrink:0; width:32px; height:32px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); color:#E2E8F0; font-size:15px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">
          ✕
        </button>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(235px, 1fr)); gap:14px;">
        <!-- Badge 1: Configurazione Canale -->
        <div role="button" tabindex="0" onclick="chiudiHubCanaleBot(); apriPopupConfigBot('${roleKey}', true);"
          onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();chiudiHubCanaleBot();apriPopupConfigBot('${roleKey}', true);}"
          style="background:rgba(255,255,255,0.03); border:1.5px solid ${cfg.border}; border-radius:13px; padding:18px; cursor:pointer; transition:all 0.2s ease; display:flex; flex-direction:column; justify-content:space-between; gap:12px;"
          onmouseenter="this.style.borderColor='${cfg.borderHover}'; this.style.background='rgba(255,255,255,0.06)'; this.style.transform='translateY(-2px)';"
          onmouseleave="this.style.borderColor='${cfg.border}'; this.style.background='rgba(255,255,255,0.03)'; this.style.transform='translateY(0)';"
        >
          <div>
            <div style="width:42px; height:42px; border-radius:10px; background:${cfg.bgIcon}; display:flex; align-items:center; justify-content:center; font-size:21px; margin-bottom:12px;">
              ⚙️
            </div>
            <h4 style="font-size:15px; font-weight:850; color:#F8FAFC; margin:0 0 5px 0;">Configurazione Canale</h4>
            <p style="font-size:12px; color:#94A3B8; margin:0; line-height:1.45;">
              Modifica nome bot, inserisci il Token HTTP API da @BotFather e attiva il webhook Telegram.
            </p>
          </div>
          <div style="font-size:12px; font-weight:800; color:${cfg.accent};">
            Apri Configurazione →
          </div>
        </div>

        <!-- Badge 2: Inviti WhatsApp dedicati a questa sezione -->
        <div role="button" tabindex="0" onclick="chiudiHubCanaleBot(); apriPopupInvitiTelegram('${roleKey}', true);"
          onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();chiudiHubCanaleBot();apriPopupInvitiTelegram('${roleKey}', true);}"
          style="background:rgba(37,211,102,0.06); border:1.5px solid rgba(37,211,102,0.42); border-radius:13px; padding:18px; cursor:pointer; transition:all 0.2s ease; display:flex; flex-direction:column; justify-content:space-between; gap:12px;"
          onmouseenter="this.style.borderColor='#4ADE80'; this.style.background='rgba(37,211,102,0.12)'; this.style.transform='translateY(-2px)';"
          onmouseleave="this.style.borderColor='rgba(37,211,102,0.42)'; this.style.background='rgba(37,211,102,0.06)'; this.style.transform='translateY(0)';"
        >
          <div>
            <div style="width:42px; height:42px; border-radius:10px; background:rgba(37,211,102,0.2); display:flex; align-items:center; justify-content:center; font-size:21px; margin-bottom:12px;">
              📲
            </div>
            <h4 style="font-size:15px; font-weight:850; color:#F8FAFC; margin:0 0 5px 0;">Inviti WhatsApp</h4>
            <p style="font-size:12px; color:#94A3B8; margin:0; line-height:1.45;">
              Sezione dedicata agli inviti WhatsApp e agli accessi esclusivamente per <strong>${cfg.title}</strong>.
            </p>
          </div>
          <div style="font-size:12px; font-weight:800; color:#4ADE80;">
            Apri Inviti WhatsApp →
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  window._botHubEscHandler = (e) => {
    if (e.key === 'Escape') chiudiHubCanaleBot();
  };
  document.addEventListener('keydown', window._botHubEscHandler);
}

function chiudiHubCanaleBot() {
  const modal = document.getElementById('botChannelHubModal');
  if (modal) modal.remove();
  if (window._botHubEscHandler) {
    document.removeEventListener('keydown', window._botHubEscHandler);
    window._botHubEscHandler = null;
  }
}

window.apriHubCanaleBot = apriHubCanaleBot;
window.chiudiHubCanaleBot = chiudiHubCanaleBot;

function apriPopupConfigBot(roleKey = 'botCentrale', fromHub = false) {
  const targetKey = roleKey || 'botCentrale';
  const cfg = BOT_CARD_CONFIG[targetKey] || BOT_CARD_CONFIG.botCentrale;
  chiudiPopupConfigBot();

  const tb = _ensureTelegramContactsStore();
  const botData = (targetKey === 'botCentrale') ? _getCentralBotConfig() : (tb[targetKey] || {});

  const overlay = document.createElement('div');
  overlay.id = 'botConfigPopupModal';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2, 12, 8, 0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; animation:fadeIn 0.16s ease;';
  overlay.onclick = (e) => {
    if (e.target === overlay) chiudiPopupConfigBot();
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:520px; background:linear-gradient(145deg, #091E15 0%, #0E261B 100%); border:1.5px solid ${cfg.borderHover}; border-radius:16px; padding:22px; box-shadow:0 24px 64px rgba(0,0,0,0.65); position:relative;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:18px; padding-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08);">
        <div style="display:flex; align-items:center; gap:12px;">
          ${fromHub ? `<button type="button" class="btn-back-setup" onclick="chiudiPopupConfigBot(); apriHubCanaleBot('${roleKey}');" title="Torna indietro" aria-label="Torna indietro">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>
          </button>` : ''}
          ${_renderBotAvatarBadgeHtml(cfg, 46, 11)}
          <div>
            <h3 style="font-size:16.5px; color:#F8FAFC; margin:0 0 3px 0; font-weight:850;">${cfg.title}</h3>
            <span style="font-size:12px; color:#94A3B8; display:block;">${cfg.subtitle}</span>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
          <button type="button" onclick="chiudiPopupConfigBot()" title="Chiudi"
            style="width:32px; height:32px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); color:#E2E8F0; font-size:15px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">
            ✕
          </button>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <span style="font-size:11.5px; color:#94A3B8; font-weight:700; text-transform:uppercase; letter-spacing:0.4px;">Stato Canale</span>
        <div id="modal_status_${roleKey}">${_getBotStatusBadgeHtml(botData)}</div>
      </div>

      <!-- Anteprima Identità Automatica Telegram -->
      <div style="display:flex; align-items:center; gap:11px; background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.28); border-radius:10px; padding:10px 12px; margin-bottom:14px;">
        ${_renderBotAvatarBadgeHtml(cfg, 40, 20)}
        <div style="min-width:0; flex:1;">
          <div style="font-size:12.5px; font-weight:800; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${_escapeAttrTg(_getCompanyDisplayName())} • ${cfg.brandSuffix}
          </div>
          <div style="font-size:11px; color:#94A3B8; line-height:1.35;">
            Icona profilo, nome visualizzato e descrizione vengono impostati automaticamente su Telegram.
          </div>
        </div>
      </div>

      <div class="form-group" style="margin-bottom:14px;">
        <label for="tg_modal_name" style="font-size:12px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:600;">Nome o Username Canale (es. ${cfg.placeholder})</label>
        <input type="text" id="tg_modal_name" value="${_escapeAttrTg(botData.name || '')}" placeholder="${cfg.placeholder}"
          style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13.5px; box-sizing:border-box;">
      </div>

      <div class="form-group" style="margin-bottom:18px;">
        <label for="tg_modal_token" style="font-size:12px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:600;">Token HTTP API (da @BotFather)</label>
        <div style="display:flex; gap:6px; align-items:center;">
          <input type="password" id="tg_modal_token" value="${_escapeAttrTg(botData.token || '')}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..."
            style="flex:1; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13.5px; box-sizing:border-box;">
          <button type="button" onclick="toggleTokenVisibilityModal()" title="Mostra / Nascondi Token"
            style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); color:#E2E8F0; border-radius:8px; padding:10px 12px; cursor:pointer; font-size:13px;">
            👁️
          </button>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px;">
        <button type="button" onclick="salvaSingoloBotDaPopup('${roleKey}')"
          style="width:100%; background:linear-gradient(135deg, #10B981 0%, #059669 100%); border:1px solid #34D399; color:#042014; font-weight:900; font-size:13.5px; padding:11px 16px; border-radius:9px; cursor:pointer;">
          💾 Salva Configurazione Bot
        </button>
        <button type="button" onclick="attivaWebhookBot('${roleKey}', this)"
          style="width:100%; background:${cfg.btnBg}; border:1px solid ${cfg.btnBorder}; color:${cfg.accent}; font-weight:800; font-size:13px; padding:10px 14px; border-radius:9px; cursor:pointer;">
          🔗 Attiva Webhook &amp; Aggiorna Icona/Identità Bot
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  window._botConfigEscHandler = (e) => {
    if (e.key === 'Escape') chiudiPopupConfigBot();
  };
  document.addEventListener('keydown', window._botConfigEscHandler);
  setTimeout(() => document.getElementById('tg_modal_name')?.focus(), 40);
}

function chiudiPopupConfigBot() {
  const modal = document.getElementById('botConfigPopupModal');
  if (modal) modal.remove();
  if (window._botConfigEscHandler) {
    document.removeEventListener('keydown', window._botConfigEscHandler);
    window._botConfigEscHandler = null;
  }
}

function toggleTokenVisibilityModal() {
  const inp = document.getElementById('tg_modal_token');
  if (!inp) return;
  inp.type = (inp.type === 'password') ? 'text' : 'password';
}

function salvaSingoloBotDaPopup(roleKey = 'botCentrale', keepOpen = false) {
  const nameEl = document.getElementById('tg_modal_name');
  const tokenEl = document.getElementById('tg_modal_token');
  if (!nameEl || !tokenEl) return false;

  const targetKey = roleKey || 'botCentrale';
  const existingStore = _ensureTelegramContactsStore();
  const prevBot = (targetKey === 'botCentrale') ? _getCentralBotConfig() : (existingStore[targetKey] || {});
  const newName = (nameEl.value || '').trim();
  const newToken = (tokenEl.value || '').trim();

  existingStore[targetKey] = {
    ...prevBot,
    name: newName,
    token: newToken,
    chatId: (prevBot.chatId || '').trim(),
    active: newToken.length > 10,
    webhookActive: (newToken === (prevBot.token || '').trim()) ? Boolean(prevBot.webhookActive) : false
  };

  window.telegramBots = existingStore;
  if (typeof saveHarvests === 'function') {
    saveHarvests();
  }
  renderTelegramSetupSection();
  aggiornaAnteprimaInvitoTelegram();

  const modalSt = document.getElementById('modal_status_' + targetKey);
  if (modalSt) {
    modalSt.innerHTML = _getBotStatusBadgeHtml(existingStore[targetKey]);
  }

  if (!keepOpen) {
    chiudiPopupConfigBot();
    if (typeof showToast === 'function') {
      showToast(`✅ ${BOT_CARD_CONFIG[targetKey]?.title || targetKey} salvato!`);
    }
  }
  return true;
}

window.apriPopupConfigBot = apriPopupConfigBot;
window.chiudiPopupConfigBot = chiudiPopupConfigBot;
window.toggleTokenVisibilityModal = toggleTokenVisibilityModal;
window.salvaSingoloBotDaPopup = salvaSingoloBotDaPopup;

function _ensureTelegramContactsStore() {
  if (!window.telegramBots || typeof window.telegramBots !== 'object') {
    window.telegramBots = {};
  }
  if (!Array.isArray(window.telegramBots.extraContacts)) {
    window.telegramBots.extraContacts = [];
  }
  if (!Array.isArray(window.telegramBots.revokedContacts)) {
    window.telegramBots.revokedContacts = [];
  }
  return window.telegramBots;
}

function _digitsOnlyTg(tel) {
  return String(tel || '').replace(/\D/g, '');
}

function _phonesMatchTg(a, b) {
  const da = _digitsOnlyTg(a);
  const db = _digitsOnlyTg(b);
  if (!da || !db) return false;
  if (da === db) return true;
  if (da.length >= 9 && db.length >= 9 && da.slice(-10) === db.slice(-10)) return true;
  return false;
}

function _samePersonTg(a, b) {
  if (!a || !b) return false;
  if (a.id && b.id && String(a.id) === String(b.id)) return true;
  if (_phonesMatchTg(a.telefono, b.telefono)) return true;
  const ua = _cleanTgHandle(a.telegramUsername || a.username || '').toLowerCase();
  const ub = _cleanTgHandle(b.telegramUsername || b.username || '').toLowerCase();
  if (ua && ub && ua === ub) return true;
  const ca = String(a.telegramChatId || a.chatId || '').trim();
  const cb = String(b.telegramChatId || b.chatId || '').trim();
  if (ca && cb && ca === cb) return true;
  const na = String(a.nome || '').trim().toLowerCase();
  const nb = String(b.nome || '').trim().toLowerCase();
  if (na && nb && na === nb) return true;
  return false;
}

function _recordChannelRevocation(tb, roleKey, personObj) {
  if (!tb || !personObj) return;
  if (!Array.isArray(tb.revokedContacts)) tb.revokedContacts = [];
  const cId = String(personObj.id || '').trim();
  const cUser = _cleanTgHandle(personObj.telegramUsername || personObj.username || '');
  const cTel = String(personObj.telefono || '').trim();
  const cChat = String(personObj.telegramChatId || personObj.chatId || '').trim();
  const cNome = String(personObj.nome || '').trim();

  const already = tb.revokedContacts.some(r =>
    r.roleKey === roleKey && (
      (cId && String(r.contactId || '') === cId) ||
      (cChat && String(r.chatId || '') === cChat) ||
      (cTel && _phonesMatchTg(r.telefono, cTel)) ||
      (cUser && _cleanTgHandle(r.username || '').toLowerCase() === cUser.toLowerCase())
    )
  );
  if (!already) {
    tb.revokedContacts.push({
      contactId: cId,
      nome: cNome,
      username: cUser,
      telefono: cTel,
      chatId: cChat,
      roleKey,
      revokedAt: new Date().toISOString()
    });
  }
}

function _clearChannelRevocation(tb, roleKey, contactObj) {
  if (!tb || !Array.isArray(tb.revokedContacts) || !contactObj) return;
  const cId = String(contactObj.id || '').trim();
  const cUser = _cleanTgHandle(contactObj.telegramUsername || contactObj.username || '').toLowerCase();
  const cTel = String(contactObj.telefono || '').trim();
  const cChat = String(contactObj.telegramChatId || contactObj.chatId || '').trim();
  const cNome = String(contactObj.nome || '').trim().toLowerCase();

  tb.revokedContacts = tb.revokedContacts.filter(r => {
    if (!r || (r.roleKey && roleKey && r.roleKey !== roleKey)) return true;
    if (cId && String(r.contactId || '').trim() === cId) return false;
    if (cTel && _phonesMatchTg(r.telefono, cTel)) return false;
    if (cUser && _cleanTgHandle(r.username || '').toLowerCase() === cUser) return false;
    if (cChat && String(r.chatId || '').trim() === cChat) return false;
    if (cNome && String(r.nome || '').trim().toLowerCase() === cNome) return false;
    return true;
  });
}

function _searchRubricaContactsByName(query, limit = 7) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const all = _getAllUnifiedTelegramContacts();
  const filtered = all.filter(c => (c.nome || '').toLowerCase().includes(q));

  // Deduplica per numero di telefono normalizzato (o nome se senza tel), dando priorità ai contatti con telefono valido
  const deduped = [];
  const seenKeys = new Map();
  filtered.forEach(c => {
    const digits = _digitsOnlyTg(c.telefono);
    const key = digits.length >= 7
      ? 'p:' + digits.slice(-10)
      : 'n:' + String(c.nome || '').trim().toLowerCase();
    if (!seenKeys.has(key)) {
      seenKeys.set(key, deduped.length);
      deduped.push(c);
    } else {
      const idx = seenKeys.get(key);
      const prev = deduped[idx];
      const prevHasPhone = _digitsOnlyTg(prev.telefono).length >= 7;
      const curHasPhone = digits.length >= 7;
      if (!prevHasPhone && curHasPhone) {
        deduped[idx] = c;
      }
    }
  });
  return deduped.slice(0, limit);
}

function _normalizeDirectPhoneInput(raw) {
  const trimmed = String(raw || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (trimmed.startsWith('+')) {
    return '+' + digits;
  }
  if (digits.startsWith('00')) {
    return '+' + digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('3')) {
    return '+39 ' + digits;
  }
  if (digits.startsWith('39') && digits.length >= 11) {
    return '+39 ' + digits.slice(2);
  }
  return '+' + digits;
}

function _buildDirectPhoneContact(rawPhone) {
  const formatted = _normalizeDirectPhoneInput(rawPhone);
  if (!formatted) return null;
  const all = _getAllUnifiedTelegramContacts();
  const existing = all.find(c => _phonesMatchTg(c.telefono, formatted));
  if (existing) {
    return {
      nome: existing.nome || formatted,
      telefono: existing.telefono || formatted,
      username: existing.username || ''
    };
  }
  return {
    nome: formatted,
    telefono: formatted,
    username: ''
  };
}

function _looksLikePhoneQuery(raw) {
  const t = String(raw || '').trim();
  if (!t || /[a-zA-Z]/.test(t)) return false;
  return _digitsOnlyTg(t).length >= 7;
}

async function _syncPersonaleListToServer(list) {
  _markTelegramLocalMutation();
  window.personale = Array.isArray(list) ? list : [];
  let resData = null;
  try {
    const res = await fetch('/api/personale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ personale: window.personale })
    });
    if (res && res.ok) {
      resData = await res.json();
    }
  } catch (e) {}
  _persistPersonaleAfterChannelChange();
  return resData;
}

function _isContactRevoked(contact, roleKey) {
  if (contact.canaleRevocato === true) return true;
  const tb = _ensureTelegramContactsStore();
  const cId = String(contact.id || '');
  const cUser = _cleanTgHandle(contact.telegramUsername || contact.username || '').toLowerCase();
  const cTel = String(contact.telefono || '').trim();
  const cChat = String(contact.telegramChatId || contact.chatId || '').trim();
  return tb.revokedContacts.some(r => {
    const sameRole = !r.roleKey || !roleKey || r.roleKey === roleKey;
    if (!sameRole) return false;
    if (cId && r.contactId && String(r.contactId) === cId) return true;
    if (cTel && r.telefono && _phonesMatchTg(r.telefono, cTel)) return true;
    if (cUser && r.username && _cleanTgHandle(r.username).toLowerCase() === cUser) return true;
    if (cChat && r.chatId && String(r.chatId).trim() === cChat) return true;
    return false;
  });
}

function _getAllUnifiedTelegramContacts() {
  const tb = _ensureTelegramContactsStore();
  const personaleList = _getPersonaleForInvites();
  const unified = [];

  personaleList.forEach(p => {
    const roleKey = _getRoleKeyByReparto(p.reparto);
    const username = _cleanTgHandle(p.telegramUsername || p.username || '');
    const chatId = String(p.telegramChatId || p.chatId || '').trim();
    const isRevoked = _isContactRevoked(p, roleKey);
    unified.push({
      source: 'personale',
      id: p.id || ('pers_' + (username || p.nome)),
      nome: p.nome || 'Collaboratore',
      username,
      telefono: p.telefono || '',
      subtitle: p.assegnazione || p.campoAssegnato || p.reparto || 'Personale Aziendale',
      roleKey,
      chatId,
      isConnected: !!chatId && !isRevoked,
      isRevoked
    });
  });

  tb.extraContacts.forEach(c => {
    const roleKey = (c.roleKey && BOT_ROLE_META[c.roleKey]) ? c.roleKey : 'botCampo';
    const username = _cleanTgHandle(c.username || c.telegramUsername || '');
    const chatId = String(c.chatId || c.telegramChatId || '').trim();
    const isRevoked = _isContactRevoked(c, roleKey);
    unified.push({
      source: 'extra',
      id: c.id,
      nome: c.nome || 'Contatto Telegram',
      username,
      telefono: c.telefono || '',
      subtitle: c.note || 'Contatto Telegram',
      roleKey,
      chatId,
      isConnected: !!chatId && !isRevoked,
      isRevoked
    });
  });

  return unified;
}

function _renderPopupContactsRows(searchQuery = '') {
  const allContacts = _getAllUnifiedTelegramContacts();
  const q = String(searchQuery || '').trim().toLowerCase();
  const filtered = q
    ? allContacts.filter(c => (c.nome || '').toLowerCase().includes(q))
    : allContacts;

  if (filtered.length === 0) {
    return `
      <div style="text-align:center; padding:20px 12px; color:#94A3B8; font-size:12px;">
        ${q ? 'Nessun contatto trovato per questa ricerca.' : 'Nessun contatto presente. Usa <strong>➕ Aggiungi</strong> o <strong>📥 Importa</strong> per caricare i tuoi contatti Telegram.'}
      </div>
    `;
  }

  return filtered.map(c => {
    const roleMeta = BOT_ROLE_META[c.roleKey] || BOT_ROLE_META.botCampo;
    const safeId = _escapeAttrTg(c.id);
    const safeName = _escapeAttrTg(c.nome);
    const safeUser = _escapeAttrTg(c.username);
    const safeRole = _escapeAttrTg(c.roleKey);
    const safeSource = _escapeAttrTg(c.source);
    const subInfo = [c.subtitle, roleMeta.shortLabel].filter(Boolean).join(' • ');

    const safeTel = _escapeAttrTg(c.telefono || '');
    const safeCampo = _escapeAttrTg(c.subtitle || '');

    let actionsHtml = '';
    if (c.isRevoked) {
      actionsHtml = `
        <span style="font-size:10px; font-weight:800; color:#FCA5A5; background:rgba(239,68,68,0.16); border:1px solid rgba(239,68,68,0.38); padding:3px 7px; border-radius:6px; white-space:nowrap;">
          🚫 Rimosso
        </span>
        <button type="button" onclick="riabilitaContattoNelCanale('${safeSource}', '${safeId}', '${safeRole}')"
          title="Riabilita l'accesso al canale per ${safeName}"
          style="background:rgba(52,211,153,0.18); border:1px solid rgba(52,211,153,0.45); color:#34D399; font-size:10.5px; font-weight:800; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap;">
          ✅ Riabilita
        </button>
      `;
    } else if (c.isConnected) {
      actionsHtml = `
        <span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(52,211,153,0.15); border:1px solid rgba(52,211,153,0.3); padding:3px 7px; border-radius:6px; white-space:nowrap;">
          🟢 Attivo
        </span>
        <button type="button" onclick="invitaContattoViaWhatsApp('${safeId}', '${safeSource}', '${safeName}', '${safeTel}', '${safeRole}', '${safeCampo}')"
          title="Seleziona ${safeName} per inviare l'invito su WhatsApp"
          style="background:rgba(37,211,102,0.18); border:1px solid rgba(37,211,102,0.5); color:#4ADE80; font-size:10.5px; font-weight:800; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap;">
          📲 WhatsApp
        </button>
        <button type="button" onclick="rimuoviContattoDalCanale('${safeSource}', '${safeId}', '${safeRole}')"
          title="Rimuovi ${safeName} dal ${roleMeta.shortLabel}: non potrà più usare questo canale"
          style="background:rgba(239,68,68,0.16); border:1px solid rgba(239,68,68,0.45); color:#FDA4AF; font-size:10.5px; font-weight:800; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap;">
          🚫 Rimuovi
        </button>
      `;
    } else {
      actionsHtml = `
        <button type="button" onclick="invitaContattoViaWhatsApp('${safeId}', '${safeSource}', '${safeName}', '${safeTel}', '${safeRole}', '${safeCampo}')"
          title="Seleziona ${safeName} per inviare l'invito su WhatsApp"
          style="background:rgba(37,211,102,0.22); border:1px solid rgba(37,211,102,0.55); color:#4ADE80; font-size:10.5px; font-weight:850; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap;">
          📲 WhatsApp
        </button>
        <button type="button" onclick="rimuoviContattoDalCanale('${safeSource}', '${safeId}', '${safeRole}')"
          title="Rimuovi / Blocca ${safeName} dal ${roleMeta.shortLabel}"
          style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.38); color:#FDA4AF; font-size:10.5px; font-weight:800; padding:4px 8px; border-radius:6px; cursor:pointer; white-space:nowrap;">
          🚫
        </button>
      `;
    }

    const deleteExtraBtn = c.source === 'extra'
      ? `<button type="button" onclick="eliminaContattoExtraRubrica('${safeId}')" title="Elimina contatto dalla rubrica" style="background:transparent; border:none; color:#64748B; font-size:12px; font-weight:800; cursor:pointer; padding:2px 4px;">✕</button>`
      : '';

    const isSelected = window._selectedWaContactId && String(window._selectedWaContactId) === String(c.id);

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; background:${isSelected ? 'rgba(37,211,102,0.14)' : (c.isRevoked ? 'rgba(239,68,68,0.06)' : 'rgba(255,255,255,0.03)')}; border:1px solid ${isSelected ? 'rgba(74,222,128,0.6)' : (c.isRevoked ? 'rgba(239,68,68,0.22)' : 'rgba(255,255,255,0.07)')}; border-radius:8px; padding:7px 9px;">
        <div onclick="${c.isRevoked ? '' : `invitaContattoViaWhatsApp('${safeId}', '${safeSource}', '${safeName}', '${safeTel}', '${safeRole}', '${safeCampo}')`}"
          title="${c.isRevoked ? '' : `Clicca per selezionare ${safeName}`}"
          style="min-width:0; flex:1; ${c.isRevoked ? '' : 'cursor:pointer;'}">
          <div style="font-size:12px; font-weight:800; color:${c.isRevoked ? '#94A3B8' : '#F8FAFC'}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; ${c.isRevoked ? 'text-decoration:line-through;' : ''}">
            ${safeName}
            ${safeUser ? `<span style="color:#38BDF8; font-weight:600; text-decoration:none;">@${safeUser}</span>` : (c.telefono ? `<span style="color:#94A3B8; font-weight:600; font-size:11px;">${_escapeAttrTg(c.telefono)}</span>` : '')}
          </div>
          <div style="font-size:10.5px; color:#94A3B8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${_escapeAttrTg(subInfo)}
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
          ${actionsHtml}
          ${deleteExtraBtn}
        </div>
      </div>
    `;
  }).join('');
}

function _refreshPopupContactsList() {
  const listEl = document.getElementById('tgPopupContactsListContainer');
  const countEl = document.getElementById('tgPopupContactsCounter');
  const searchEl = document.getElementById('tgPopupContactSearch');
  const allContacts = _getAllUnifiedTelegramContacts();
  const activeCount = allContacts.filter(c => c.isConnected).length;
  const revokedCount = allContacts.filter(c => c.isRevoked).length;

  if (countEl) {
    countEl.textContent = `I tuoi Contatti & Accesso Canali (${activeCount}/${allContacts.length} attivi${revokedCount > 0 ? ` • ${revokedCount} rimossi` : ''})`;
  }
  if (listEl) {
    listEl.innerHTML = _renderPopupContactsRows(searchEl ? searchEl.value : '');
  }
  if (document.getElementById('campoBadgesGridContainer')) {
    _refreshCampoBadgesGrid();
  }
  if (document.getElementById('magazzinoBadgesGridContainer')) {
    _refreshMagazzinoBadgesGrid();
  }
  if (document.getElementById('commercialeBadgesGridContainer')) {
    _refreshCommercialeBadgesGrid();
  }
}

function _getCampoListForBadges() {
  const rawFields = (typeof farmFields !== 'undefined' && Array.isArray(farmFields))
    ? farmFields
    : (Array.isArray(window.farmFields) ? window.farmFields : []);
  const fields = [];
  const seen = new Set();

  rawFields.forEach((f, idx) => {
    const name = String(f?.name || f?.nome || `Campo ${idx + 1}`).trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    let cropName = String(f?.crop || f?.coltura || f?.type || '').trim();
    let cropIcon = '🌱';
    if (typeof getColturaInfoPerCampo === 'function') {
      const info = getColturaInfoPerCampo(name);
      if (info) {
        cropName = info.nome || cropName;
        cropIcon = info.icon || cropIcon;
      }
    }
    fields.push({ id: f?.id || `field_${idx}`, name, cropName: cropName || 'Campo agricolo', cropIcon });
  });

  // Includi anche eventuali nomi campo presenti sui capisquadra ma non in farmFields
  const pers = _getPersonaleForInvites();
  pers.forEach((p, idx) => {
    if (String(p?.reparto || '').toLowerCase() !== 'campo') return;
    const assigned = String(p?.campoAssegnato || p?.assegnazione || '').trim();
    if (!assigned || assigned.toLowerCase().includes('generale')) return;
    const key = assigned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    let cropName = 'Raccolta campo';
    let cropIcon = '🌱';
    if (typeof getColturaInfoPerCampo === 'function') {
      const info = getColturaInfoPerCampo(assigned);
      if (info) {
        cropName = info.nome || cropName;
        cropIcon = info.icon || cropIcon;
      }
    }
    fields.push({ id: `extra_field_${idx}`, name: assigned, cropName, cropIcon });
  });

  return fields;
}

function _getCapisquadraForField(fieldName) {
  const target = String(fieldName || '').trim().toLowerCase();
  const pers = _getPersonaleForInvites();
  const out = [];
  pers.forEach(p => {
    if (String(p?.reparto || '').toLowerCase() !== 'campo') return;
    if (p?.canaleRevocato === true) return;
    const assigned = String(p?.campoAssegnato || p?.assegnazione || '').trim().toLowerCase();
    if (assigned !== target) return;
    const isRevoked = _isContactRevoked(p, 'botCampo');
    const chatId = String(p.telegramChatId || p.chatId || '').trim();
    const telDigits = String(p.telefono || '').replace(/\D/g, '');
    out.push({
      id: String(p.id || ''),
      nome: p.nome || 'Caposquadra',
      telefono: p.telefono || '',
      hasValidPhone: telDigits.length >= 7,
      username: _cleanTgHandle(p.telegramUsername || p.username || ''),
      isConnected: !!chatId && !isRevoked,
      isRevoked
    });
  });
  return out;
}

window._campoSearchMatches = {};

function _renderCampoBadgesGridHtml() {
  const fields = _getCampoListForBadges();
  if (fields.length === 0) {
    return `
      <div style="grid-column:1 / -1; text-align:center; padding:28px 16px; background:rgba(255,255,255,0.03); border:1px dashed rgba(255,255,255,0.16); border-radius:12px; color:#94A3B8; font-size:13px;">
        Nessun campo configurato al momento. Aggiungi i tuoi campi nella sezione <strong>Setup Azienda → Campi</strong> per inviare gli inviti ai capisquadra.
      </div>
    `;
  }

  return fields.map((f, fIdx) => {
    const safeField = _escapeAttrTg(f.name);
    const caps = _getCapisquadraForField(f.name);
    const activeCaps = caps.filter(c => c.isConnected).length;
    const invitableCaps = caps.filter(c => c.hasValidPhone);

    const capsHtml = caps.length === 0
      ? `<div style="font-size:11.5px; color:#64748B; padding:8px 10px; background:rgba(0,0,0,0.22); border-radius:8px; text-align:center;">Nessun caposquadra assegnato a questo campo.</div>`
      : caps.map(c => {
          const safeId = _escapeAttrTg(c.id);
          const safeName = _escapeAttrTg(c.nome);
          const safeTel = _escapeAttrTg(c.telefono);
          const statusPill = c.isConnected
            ? `<span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.38); padding:2px 6px; border-radius:5px;">🟢 Attivo</span>`
            : `<span style="font-size:10px; font-weight:700; color:#FDE68A; background:rgba(251,191,36,0.12); border:1px solid rgba(251,191,36,0.32); padding:2px 6px; border-radius:5px;">⏳ Da attivare</span>`;

          const sendDisabledAttr = c.hasValidPhone ? '' : 'disabled';
          const sendStyle = c.hasValidPhone
            ? 'background:linear-gradient(135deg, #16A34A 0%, #22C55E 100%); border:1px solid #4ADE80; color:#042014; cursor:pointer; opacity:1;'
            : 'background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:#64748B; cursor:not-allowed; opacity:0.55;';
          const actionBtns = `
            <button type="button" ${sendDisabledAttr}
              onclick="inviaInvitoCaposquadraCampo(this, '${safeId}', '${safeName}', '${safeTel}', '${safeField}')"
              title="${c.hasValidPhone ? `Invia invito WhatsApp a ${safeName} per ${safeField}` : `${safeName} non ha un numero di telefono salvato in rubrica`}"
              style="${sendStyle} font-size:10.5px; font-weight:850; padding:4px 8px; border-radius:6px; white-space:nowrap;">
              📲 Invia WA
            </button>
            <button type="button" onclick="rimuoviCaposquadraDaCampo('${safeId}', '${safeField}')"
              title="Rimuovi ${safeName} da ${safeField}"
              style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.38); color:#FDA4AF; font-size:10.5px; font-weight:800; padding:4px 7px; border-radius:6px; cursor:pointer;">
              ✕
            </button>
          `;

          return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; background:rgba(255,255,255,0.035); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:6px 8px;">
              <div style="min-width:0; flex:1;">
                <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                  <span style="font-size:12px; font-weight:800; color:#F8FAFC;">${safeName}</span>
                  ${statusPill}
                </div>
                ${!c.hasValidPhone ? `<div style="font-size:9.5px; color:#FCA5A5; margin-top:2px;">⚠️ Numero mancante in rubrica</div>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
                ${actionBtns}
              </div>
            </div>
          `;
        }).join('');

    return `
      <div style="background:#0B2117; border:1.5px solid rgba(16,185,129,0.35); border-radius:12px; padding:12px 13px; display:flex; flex-direction:column; gap:9px;">
        <!-- Header Badge Campo -->
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.08);">
          <div style="display:flex; align-items:center; gap:8px; min-width:0;">
            <div style="width:34px; height:34px; flex-shrink:0; border-radius:9px; background:rgba(16,185,129,0.16); display:flex; align-items:center; justify-content:center; font-size:18px;">
              ${f.cropIcon}
            </div>
            <div style="min-width:0;">
              <h4 style="margin:0 0 1px 0; font-size:14px; font-weight:850; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${safeField}</h4>
              <span style="font-size:11px; color:#94A3B8; display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${_escapeAttrTg(f.cropName)}</span>
            </div>
          </div>
          <span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.15); border:1px solid rgba(52,211,153,0.35); padding:2px 7px; border-radius:6px; white-space:nowrap; flex-shrink:0;">
            ${activeCaps}/${caps.length} attivi
          </span>
        </div>

        <!-- Lista Capisquadra del Campo -->
        <div style="display:flex; flex-direction:column; gap:5px;">
          ${capsHtml}
        </div>

        <!-- Azioni del Campo: Aggiungi Caposquadra dalla rubrica + Invia a tutti (se >=2) -->
        <div style="padding-top:6px; border-top:1px solid rgba(255,255,255,0.06); display:flex; flex-direction:column; gap:6px; margin-top:auto;">
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button type="button" onclick="togglePickerCaposquadraCampo(${fIdx})"
              style="flex:1; background:rgba(56,189,248,0.14); border:1px solid rgba(56,189,248,0.4); color:#7DD3FC; font-size:11px; font-weight:800; padding:6px 8px; border-radius:7px; cursor:pointer; white-space:nowrap;">
              ➕ Aggiungi Caposquadra
            </button>
            ${invitableCaps.length >= 2 ? `
              <button type="button" onclick="inviaInvitoTuttiCapisquadraCampo(this, '${safeField}')"
                style="background:rgba(37,211,102,0.2); border:1px solid rgba(74,222,128,0.5); color:#86EFAC; font-size:11px; font-weight:850; padding:6px 8px; border-radius:7px; cursor:pointer; white-space:nowrap;">
                📲 Tutti (${invitableCaps.length})
              </button>
            ` : ''}
          </div>
          <div id="campoPickerBox_${fIdx}" style="display:none; background:rgba(0,0,0,0.3); border:1px solid rgba(56,189,248,0.35); border-radius:7px; padding:7px;">
            <input type="text" id="campoPickerInput_${fIdx}" oninput="filtraRubricaPerCampo(${fIdx}, '${safeField}')"
              placeholder="🔍 Cerca nome in rubrica..."
              style="width:100%; background:#06140D; border:1px solid rgba(255,255,255,0.16); border-radius:6px; padding:5px 8px; color:#F8FAFC; font-size:11.5px; box-sizing:border-box;">
            <div id="campoPickerResults_${fIdx}" style="display:none; margin-top:5px; max-height:140px; overflow-y:auto; flex-direction:column; gap:3px;"></div>
            <div style="margin-top:6px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.08); display:flex; gap:5px; align-items:center;">
              <input type="tel" id="campoPhoneInput_${fIdx}"
                onkeydown="if(event.key==='Enter'){event.preventDefault(); aggiungiNumeroACampo(${fIdx}, '${safeField}');}"
                placeholder="📞 Oppure solo numero (+39...)"
                style="flex:1; min-width:0; background:#06140D; border:1px solid rgba(255,255,255,0.16); border-radius:6px; padding:5px 8px; color:#F8FAFC; font-size:11.5px; box-sizing:border-box;">
              <button type="button" onclick="aggiungiNumeroACampo(${fIdx}, '${safeField}')"
                style="background:rgba(16,185,129,0.2); border:1px solid rgba(52,211,153,0.48); color:#6EE7B7; font-size:11px; font-weight:800; padding:5px 8px; border-radius:6px; cursor:pointer; white-space:nowrap; flex-shrink:0;">
                + Aggiungi
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function _refreshCampoBadgesGrid() {
  const grid = document.getElementById('campoBadgesGridContainer');
  if (grid) grid.innerHTML = _renderCampoBadgesGridHtml();
}

function _closeFloatingContactDropdown() {
  const dd = document.getElementById('tgFloatingContactDropdown');
  if (dd) dd.remove();
  window._tgFloatingAnchorInput = null;
}

function _positionFloatingContactDropdown(anchorInput, dd) {
  if (!anchorInput || !dd || !document.body.contains(anchorInput)) {
    _closeFloatingContactDropdown();
    return;
  }
  const rect = anchorInput.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    _closeFloatingContactDropdown();
    return;
  }
  const margin = 8;
  const maxH = 230;
  const width = Math.min(Math.max(240, Math.round(rect.width)), window.innerWidth - margin * 2);
  let left = Math.round(rect.left);
  if (left + width > window.innerWidth - margin) {
    left = Math.max(margin, window.innerWidth - margin - width);
  }
  if (left < margin) left = margin;

  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;

  dd.style.width = `${width}px`;
  dd.style.left = `${left}px`;
  if (spaceBelow >= 150 || spaceBelow >= spaceAbove) {
    dd.style.top = `${Math.round(rect.bottom + 4)}px`;
    dd.style.bottom = 'auto';
    dd.style.maxHeight = `${Math.max(100, Math.min(maxH, Math.floor(spaceBelow)))}px`;
  } else {
    dd.style.top = 'auto';
    dd.style.bottom = `${Math.round(window.innerHeight - rect.top + 4)}px`;
    dd.style.maxHeight = `${Math.max(100, Math.min(maxH, Math.floor(spaceAbove)))}px`;
  }
}

function _ensureFloatingDropdownListeners() {
  if (window._tgFloatingDropdownListenersBound) return;
  window._tgFloatingDropdownListenersBound = true;
  document.addEventListener('mousedown', (e) => {
    const dd = document.getElementById('tgFloatingContactDropdown');
    if (!dd) return;
    const anchor = window._tgFloatingAnchorInput;
    if (dd.contains(e.target) || (anchor && anchor.contains(e.target))) return;
    _closeFloatingContactDropdown();
  });
  window.addEventListener('resize', () => {
    const dd = document.getElementById('tgFloatingContactDropdown');
    if (dd && window._tgFloatingAnchorInput) {
      _positionFloatingContactDropdown(window._tgFloatingAnchorInput, dd);
    }
  });
  document.addEventListener('scroll', (e) => {
    const dd = document.getElementById('tgFloatingContactDropdown');
    if (!dd) return;
    if (e.target && (e.target === dd || (dd.contains && dd.contains(e.target)))) return;
    if (window._tgFloatingAnchorInput) {
      _positionFloatingContactDropdown(window._tgFloatingAnchorInput, dd);
    }
  }, true);
}

function _openFloatingContactDropdown(anchorInput, htmlContent) {
  if (!anchorInput) return;
  _ensureFloatingDropdownListeners();
  let dd = document.getElementById('tgFloatingContactDropdown');
  if (!dd) {
    dd = document.createElement('div');
    dd.id = 'tgFloatingContactDropdown';
    dd.style.cssText = 'position:fixed; z-index:10080; background:#071A12; border:1.5px solid rgba(52,211,153,0.55); border-radius:10px; padding:6px; box-shadow:0 14px 36px rgba(0,0,0,0.72); display:flex; flex-direction:column; gap:4px; overflow-y:auto; box-sizing:border-box;';
    document.body.appendChild(dd);
  }
  dd.innerHTML = htmlContent;
  window._tgFloatingAnchorInput = anchorInput;
  _positionFloatingContactDropdown(anchorInput, dd);
}

function _buildFloatingPickerRowsHtml(rawVal, matches, directPhone, directOnClickExpr, buildAssignOnClick) {
  if (matches.length === 0 && !directPhone) {
    return `<div style="font-size:11.5px; color:#94A3B8; padding:6px 8px;">Nessun contatto trovato in rubrica per "${_escapeAttrTg(rawVal)}".</div>`;
  }
  const directRow = directPhone ? `
    <div onclick="${directOnClickExpr}"
      style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 8px; border-radius:6px; cursor:pointer; background:rgba(16,185,129,0.14); border:1px solid rgba(52,211,153,0.4); font-size:12px; color:#A7F3D0;">
      <div style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
        📞 <strong>${_escapeAttrTg(directPhone)}</strong>
      </div>
      <span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.22); border:1px solid rgba(52,211,153,0.5); padding:2px 7px; border-radius:5px; flex-shrink:0;">+ Aggiungi numero</span>
    </div>
  ` : '';
  const rows = matches.map((c, mIdx) => {
    const tel = String(c.telefono || '').trim();
    const hasPhone = tel.replace(/\D/g, '').length >= 7;
    return `
      <div onclick="${buildAssignOnClick(mIdx)}"
        style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 8px; border-radius:6px; cursor:pointer; background:rgba(255,255,255,0.03); font-size:12px; color:#F8FAFC;"
        onmouseenter="this.style.background='rgba(16,185,129,0.18)';"
        onmouseleave="this.style.background='rgba(255,255,255,0.03)';">
        <div style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
          <strong>${_escapeAttrTg(c.nome)}</strong>
          ${hasPhone
            ? `<span style="color:#94A3B8; font-size:10.5px; margin-left:6px;">${_escapeAttrTg(tel)}</span>`
            : `<span style="color:#FCA5A5; font-size:10px; margin-left:6px;">(senza tel.)</span>`}
        </div>
        <span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.18); border:1px solid rgba(52,211,153,0.45); padding:2px 7px; border-radius:5px; flex-shrink:0;">+ Assegna</span>
      </div>
    `;
  }).join('');
  return directRow + rows;
}

function togglePickerCaposquadraCampo(fIdx) {
  _closeFloatingContactDropdown();
  const box = document.getElementById('campoPickerBox_' + fIdx);
  if (!box) return;
  const show = box.style.display === 'none';
  box.style.display = show ? 'block' : 'none';
  if (show) {
    const inp = document.getElementById('campoPickerInput_' + fIdx);
    if (inp) { inp.value = ''; inp.focus(); }
    const phoneInp = document.getElementById('campoPhoneInput_' + fIdx);
    if (phoneInp) phoneInp.value = '';
    const res = document.getElementById('campoPickerResults_' + fIdx);
    if (res) { res.innerHTML = ''; res.style.display = 'none'; }
  }
}

function filtraRubricaPerCampo(fIdx, fieldName) {
  const inp = document.getElementById('campoPickerInput_' + fIdx);
  const res = document.getElementById('campoPickerResults_' + fIdx);
  if (res) { res.style.display = 'none'; res.innerHTML = ''; }
  if (!inp) return;
  const rawVal = (inp.value || '').trim();
  const q = rawVal.toLowerCase();
  if (!q) {
    window._campoSearchMatches[fIdx] = [];
    _closeFloatingContactDropdown();
    return;
  }
  const matches = _searchRubricaContactsByName(q, 7);
  window._campoSearchMatches[fIdx] = { fieldName, matches };
  const isPhone = _looksLikePhoneQuery(rawVal);
  const directPhone = isPhone ? _normalizeDirectPhoneInput(rawVal) : null;
  const html = _buildFloatingPickerRowsHtml(
    rawVal,
    matches,
    directPhone,
    `aggiungiNumeroDirettoACampo('${_escapeAttrTg(directPhone || '')}', '${_escapeAttrTg(fieldName)}')`,
    (mIdx) => `assegnaContattoACampo(${fIdx}, ${mIdx})`
  );
  _openFloatingContactDropdown(inp, html);
}

async function _assegnaOggettoContattoACampo(c, fieldName) {
  if (!c || !fieldName) return;

  const tb = _ensureTelegramContactsStore();
  _clearChannelRevocation(tb, 'botCampo', c);

  const list = (typeof getPersonaleList === 'function') ? getPersonaleList() : _getPersonaleForInvites();
  const telDigits = String(c.telefono || '').replace(/\D/g, '');
  const existing = list.find(p =>
    String(p.reparto || '').toLowerCase() === 'campo' &&
    String(p.campoAssegnato || p.assegnazione || '').trim().toLowerCase() === fieldName.toLowerCase() &&
    ((telDigits && _phonesMatchTg(p.telefono, telDigits)) || String(p.nome || '').trim().toLowerCase() === String(c.nome || '').trim().toLowerCase())
  );

  if (existing) {
    existing.attivo = true;
    existing.canaleRevocato = false;
    existing.telegramChatId = '';
    existing.chatId = '';
    if (c.telefono && !existing.telefono) existing.telefono = c.telefono;
  } else {
    list.push({
      id: 'pers_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      reparto: 'campo',
      nome: c.nome || c.telefono || 'Caposquadra',
      ruolo: `Caposquadra ${fieldName}`,
      telegramUsername: c.username || '',
      telegramChatId: '',
      chatId: '',
      assegnazione: fieldName,
      campoAssegnato: fieldName,
      telefono: c.telefono || '',
      attivo: true,
      canaleRevocato: false,
      note: `Assegnato a ${fieldName}`
    });
  }

  await _syncPersonaleListToServer(list);
  _refreshCampoBadgesGrid();
  if (typeof showToast === 'function') {
    showToast(`✅ ${c.nome || c.telefono} aggiunto a ${fieldName} (⏳ Da attivare via WhatsApp).`);
  }
}

async function assegnaContattoACampo(fIdx, mIdx) {
  _closeFloatingContactDropdown();
  const pack = window._campoSearchMatches[fIdx];
  if (!pack || !pack.matches || !pack.matches[mIdx]) return;
  await _assegnaOggettoContattoACampo(pack.matches[mIdx], pack.fieldName);
}

async function aggiungiNumeroDirettoACampo(rawPhone, fieldName) {
  _closeFloatingContactDropdown();
  const contact = _buildDirectPhoneContact(rawPhone);
  if (!contact) {
    alert('Inserisci un numero di telefono valido (almeno 7 cifre, es. +39 340 1234567).');
    return;
  }
  await _assegnaOggettoContattoACampo(contact, fieldName);
}

async function aggiungiNumeroACampo(fIdx, fieldName) {
  const inp = document.getElementById('campoPhoneInput_' + fIdx);
  if (!inp) return;
  const raw = (inp.value || '').trim();
  const contact = _buildDirectPhoneContact(raw);
  if (!contact) {
    alert('Inserisci un numero di telefono valido (almeno 7 cifre, es. +39 340 1234567).');
    inp.focus();
    return;
  }
  inp.value = '';
  await _assegnaOggettoContattoACampo(contact, fieldName);
}

async function rimuoviCaposquadraDaCampo(personId, fieldName) {
  const list = (typeof getPersonaleList === 'function') ? getPersonaleList() : _getPersonaleForInvites();
  const target = list.find(p => String(p.id) === String(personId));
  if (!target) return;
  if (!confirm(`Rimuovere "${target.nome}" dai capisquadra di ${fieldName}?\n\nVerrà eliminato subito dalla lista e non potrà più usare il bot Campo finché non verrà riaggiunto e riattivato.`)) return;

  const remaining = list.filter(p => String(p.id) !== String(personId));
  const stillInCampo = remaining.some(p =>
    String(p?.reparto || '').toLowerCase() === 'campo' &&
    p?.canaleRevocato !== true &&
    _samePersonTg(p, target)
  );
  if (!stillInCampo) {
    const tb = _ensureTelegramContactsStore();
    _recordChannelRevocation(tb, 'botCampo', target);
  }

  const resData = await _syncPersonaleListToServer(remaining);
  _refreshCampoBadgesGrid();
  _refreshTelegramRoleCardBadges();
  const notifiedCount = Array.isArray(resData?.notifiedRemoved) ? resData.notifiedRemoved.length : 0;
  if (typeof showToast === 'function') {
    showToast(`🗑️ ${target.nome} rimosso da ${fieldName}.${notifiedCount > 0 ? ' (avviso inviato su Telegram)' : ''}`);
  }
}

async function inviaInvitoCaposquadraCampo(btnEl, contactId, nome, telefono, fieldName) {
  const customText = (document.getElementById('tg_invite_message_text')?.value || '').trim();
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.prevHtml = btnEl.innerHTML;
    btnEl.textContent = '⏳...';
  }
  try {
    await _eseguiInvitoWhatsApp({
      contactId,
      contactSource: 'personale',
      nome,
      telefono,
      roleKey: 'botCampo',
      campoAssegnato: fieldName,
      customText
    });
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.prevHtml || '📲 Invia WA';
    }
  }
}

async function inviaInvitoTuttiCapisquadraCampo(btnEl, fieldName) {
  const caps = _getCapisquadraForField(fieldName).filter(c => !c.isRevoked && c.hasValidPhone);
  if (caps.length === 0) return;
  if (!confirm(`Inviare l'invito WhatsApp a tutti i ${caps.length} capisquadra di ${fieldName}?`)) return;
  const customText = (document.getElementById('tg_invite_message_text')?.value || '').trim();
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.prevHtml = btnEl.innerHTML;
    btnEl.textContent = '⏳ Invio in corso...';
  }
  let okCount = 0;
  try {
    for (const c of caps) {
      const res = await fetch('/api/telegram/genera-invito-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactId: c.id,
          contactSource: 'personale',
          nome: c.nome,
          telefono: c.telefono,
          roleKey: 'botCampo',
          campoAssegnato: fieldName,
          customText,
          sendDirect: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.sentDirectly) {
        okCount += 1;
      }
    }
    _setWaDirectFeedback(
      okCount > 0
        ? `✅ <strong>Invito inviato su WhatsApp a ${okCount}/${caps.length} capisquadra di ${_escapeAttrTg(fieldName)}!</strong>`
        : `⚠️ Collega prima WhatsApp (bottone in alto) per inviare direttamente a tutti i capisquadra.`,
      okCount > 0 ? 'success' : 'error'
    );
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.prevHtml || `📲 Invia a tutti (${caps.length})`;
    }
  }
}

function apriPopupInvitiCampoPerCampi() {
  const existing = document.getElementById('telegramInvitesPopupModal');
  if (existing) existing.remove();
  window._lockedInviteRoleKey = 'botCampo';

  const handle = _getBotHandleForRole('botCampo');
  const defaultMsg = _getInviteTextForRole('botCampo');

  const overlay = document.createElement('div');
  overlay.id = 'telegramInvitesPopupModal';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2, 12, 8, 0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; overflow-y:auto; animation:fadeIn 0.18s ease;';
  overlay.onclick = (e) => {
    if (e.target === overlay) chiudiPopupInvitiTelegram();
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:1120px; max-height:90vh; display:flex; flex-direction:column; overflow:hidden; background:linear-gradient(145deg, #071923 0%, #0A2229 55%, #0B251B 100%); border:1.5px solid rgba(52,211,153,0.55); border-radius:16px; box-shadow:0 24px 64px rgba(0,0,0,0.65); position:relative;">
      <!-- Header bloccato -->
      <div style="flex-shrink:0; display:flex; justify-content:space-between; align-items:center; gap:12px; padding:16px 20px; border-bottom:1px solid rgba(52,211,153,0.2); background:rgba(7,25,35,0.92);">
        <div style="display:flex; align-items:center; gap:12px; min-width:0;">
          <div style="width:42px; height:42px; flex-shrink:0; border-radius:11px; background:rgba(16,185,129,0.18); display:flex; align-items:center; justify-content:center; font-size:21px;">
            🌾
          </div>
          <div style="min-width:0;">
            <h3 style="color:#F8FAFC; font-size:16.5px; font-weight:850; margin:0 0 2px 0;">
              Inviti WhatsApp — Capisquadra per Campo
            </h3>
            <p style="font-size:12px; color:#94A3B8; margin:0; line-height:1.35;">
              Assegna i capisquadra a ciascun campo e invia l'invito su WhatsApp${handle ? ` per <strong style="color:#34D399; font-family:monospace;">@${_escapeAttrTg(handle)}</strong>` : ''}.
            </p>
          </div>
        </div>
        <button type="button" onclick="chiudiPopupInvitiTelegram();" title="Torna alla configurazione Bot Centrale"
          style="flex-shrink:0; height:34px; padding:0 14px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); color:#E2E8F0; font-size:12.5px; font-weight:800; cursor:pointer;">
          ← Chiudi
        </button>
      </div>

      <!-- Feedback invio diretto (fisso sotto l'header) -->
      <div style="flex-shrink:0; padding:0 20px;">
        <div id="waDirectFeedbackBanner" style="display:none; margin-top:10px; padding:8px 12px; border-radius:9px; font-size:12px; font-weight:700; line-height:1.4;"></div>
      </div>

      <!-- Area scorrevole: SOLO i badge dei campi su 3 colonne -->
      <div style="flex:1; min-height:0; overflow-y:auto; padding:14px 20px;">
        <div id="campoBadgesGridContainer" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(295px, 1fr)); gap:11px;">
          ${_renderCampoBadgesGridHtml()}
        </div>
      </div>

      <!-- Footer fisso: Testo invito salvato in memoria per il Canale Campo -->
      <div style="flex-shrink:0; background:rgba(4,16,12,0.75); border-top:1px solid rgba(255,255,255,0.08); padding:12px 20px 15px;">
        <input type="hidden" id="tg_invite_role_select" value="botCampo">
        <label for="tg_invite_message_text" style="font-size:11.5px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:700;">
          Testo che accompagna il link di invito WhatsApp (valido 24 ore, allegato in automatico)
        </label>
        <div style="display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap;">
          <textarea id="tg_invite_message_text" rows="2"
            style="flex:1; min-width:260px; background:#0E261B; border:1px solid #1E4E38; border-radius:8px; padding:7px 10px; color:#E2E8F0; font-size:12px; line-height:1.4; resize:none; box-sizing:border-box;">${_escapeAttrTg(defaultMsg)}</textarea>
          <button type="button" onclick="salvaTestoInvitoInMemoria()"
            style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.45); color:#7DD3FC; font-weight:800; font-size:12px; padding:10px 14px; border-radius:8px; cursor:pointer; white-space:nowrap;">
            💾 Salva Testo in Memoria
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  window._tgPopupEscHandler = (e) => {
    if (e.key === 'Escape') {
      if (document.getElementById('tgFloatingContactDropdown')) {
        _closeFloatingContactDropdown();
      } else {
        chiudiPopupInvitiTelegram();
      }
    }
  };
  document.addEventListener('keydown', window._tgPopupEscHandler);
  aggiornaStatoWhatsAppBridge(true);
  _startTelegramActivationPolling(3000);
  syncTelegramActivationsLive({ isInitial: true, force: true });
}

window.apriPopupInvitiCampoPerCampi = apriPopupInvitiCampoPerCampi;
window.togglePickerCaposquadraCampo = togglePickerCaposquadraCampo;
window.filtraRubricaPerCampo = filtraRubricaPerCampo;
window.assegnaContattoACampo = assegnaContattoACampo;
window.aggiungiNumeroACampo = aggiungiNumeroACampo;
window.aggiungiNumeroDirettoACampo = aggiungiNumeroDirettoACampo;
window.rimuoviCaposquadraDaCampo = rimuoviCaposquadraDaCampo;
window.inviaInvitoCaposquadraCampo = inviaInvitoCaposquadraCampo;
window.inviaInvitoTuttiCapisquadraCampo = inviaInvitoTuttiCapisquadraCampo;

// --- SEZIONE DEDICATA INVITI WHATSAPP: 2. CANALE MAGAZZINO & CELLE FRIGO (BADGE PER RUOLO MAGAZZINO) ---
const MAGAZZINO_BADGE_GROUPS = [
  {
    key: 'bilancia',
    icon: '⚖️',
    title: 'Magazzinieri — Bilancia & Pesatura',
    subtitle: 'Pesatura e registrazione merce arrivata dai campi con il camion',
    defaultRuolo: 'Magazziniere Pesatura',
    defaultAssegnazione: 'Bilancia Pesa Ricevimento',
    addBtnLabel: '➕ Aggiungi Magazziniere'
  },
  {
    key: 'mulettisti',
    icon: '🚜',
    title: 'Mulettisti / Carrellisti & Celle Frigo',
    subtitle: 'Scarico camion dai campi, movimentazione pedane e stoccaggio in cella',
    defaultRuolo: 'Mulettista / Carrellista',
    defaultAssegnazione: 'Scarico Camion & Celle Frigo',
    addBtnLabel: '➕ Aggiungi Mulettista'
  }
];

window._magazzinoSearchMatches = {};

function _classifyMagazzinoGroup(p) {
  const txt = `${p?.ruolo || ''} ${p?.assegnazione || ''} ${p?.note || ''}`.toLowerCase();
  if (txt.includes('mulett') || txt.includes('carrell') || txt.includes('cella') || txt.includes('frigo') || txt.includes('scarico')) {
    return 'mulettisti';
  }
  return 'bilancia';
}

function _getOperatoriForMagazzinoGroup(groupKey) {
  const pers = _getPersonaleForInvites();
  const out = [];
  pers.forEach(p => {
    if (String(p?.reparto || '').toLowerCase() !== 'magazzino') return;
    if (p?.canaleRevocato === true) return;
    if (_classifyMagazzinoGroup(p) !== groupKey) return;
    const isRevoked = _isContactRevoked(p, 'botMagazzino');
    const chatId = String(p.telegramChatId || p.chatId || '').trim();
    const telDigits = String(p.telefono || '').replace(/\D/g, '');
    out.push({
      id: String(p.id || ''),
      nome: p.nome || 'Addetto Magazzino',
      ruolo: p.ruolo || 'Addetto Magazzino',
      assegnazione: p.assegnazione || 'Magazzino',
      telefono: p.telefono || '',
      hasValidPhone: telDigits.length >= 7,
      isConnected: !!chatId && !isRevoked,
      isRevoked
    });
  });
  return out;
}

function _renderMagazzinoBadgesGridHtml() {
  return MAGAZZINO_BADGE_GROUPS.map((g, gIdx) => {
    const ops = _getOperatoriForMagazzinoGroup(g.key);
    const activeOps = ops.filter(o => o.isConnected).length;
    const invitableOps = ops.filter(o => o.hasValidPhone);

    const opsHtml = ops.length === 0
      ? `<div style="font-size:11.5px; color:#64748B; padding:8px 10px; background:rgba(0,0,0,0.22); border-radius:8px; text-align:center;">Nessun operatore assegnato. Aggiungilo dalla rubrica qui sotto.</div>`
      : ops.map(o => {
          const safeId = _escapeAttrTg(o.id);
          const safeName = _escapeAttrTg(o.nome);
          const safeTel = _escapeAttrTg(o.telefono);
          const safeRuolo = _escapeAttrTg(o.ruolo);
          const safeAss = _escapeAttrTg(o.assegnazione);

          const statusPill = o.isConnected
            ? `<span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.38); padding:2px 6px; border-radius:5px;">🟢 Attivo</span>`
            : `<span style="font-size:10px; font-weight:700; color:#FDE68A; background:rgba(251,191,36,0.12); border:1px solid rgba(251,191,36,0.32); padding:2px 6px; border-radius:5px;">⏳ Da attivare</span>`;

          const sendDisabledAttr = o.hasValidPhone ? '' : 'disabled';
          const sendStyle = o.hasValidPhone
            ? 'background:linear-gradient(135deg, #16A34A 0%, #22C55E 100%); border:1px solid #4ADE80; color:#042014; cursor:pointer; opacity:1;'
            : 'background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:#64748B; cursor:not-allowed; opacity:0.55;';
          const actionBtns = `
            <button type="button" ${sendDisabledAttr}
              onclick="inviaInvitoOperatoreMagazzino(this, '${safeId}', '${safeName}', '${safeTel}', '${safeRuolo}', '${safeAss}')"
              title="${o.hasValidPhone ? `Invia invito WhatsApp a ${safeName}` : `${safeName} non ha un numero di telefono salvato in rubrica`}"
              style="${sendStyle} font-size:11px; font-weight:850; padding:5px 10px; border-radius:7px; white-space:nowrap;">
              📲 Invia WA
            </button>
            <button type="button" onclick="rimuoviOperatoreMagazzino('${safeId}', '${safeName}')"
              title="Rimuovi ${safeName} dal magazzino"
              style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.38); color:#FDA4AF; font-size:11px; font-weight:800; padding:5px 8px; border-radius:6px; cursor:pointer;">
              ✕
            </button>
          `;

          return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; background:rgba(255,255,255,0.035); border:1px solid rgba(255,255,255,0.08); border-radius:9px; padding:8px 10px;">
              <div style="min-width:0; flex:1;">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span style="font-size:13px; font-weight:800; color:#F8FAFC;">${safeName}</span>
                  ${statusPill}
                </div>
                ${!o.hasValidPhone ? `<div style="font-size:10px; color:#FCA5A5; margin-top:2px;">⚠️ Numero telefono mancante in rubrica</div>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
                ${actionBtns}
              </div>
            </div>
          `;
        }).join('');

    return `
      <div style="background:#0B2117; border:1.5px solid rgba(16,185,129,0.35); border-radius:12px; padding:14px 15px; display:flex; flex-direction:column; gap:11px;">
        <!-- Header Badge Magazzino -->
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,0.08);">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <div style="width:40px; height:40px; flex-shrink:0; border-radius:10px; background:rgba(16,185,129,0.16); display:flex; align-items:center; justify-content:center; font-size:21px;">
              ${g.icon}
            </div>
            <div style="min-width:0;">
              <h4 style="margin:0 0 2px 0; font-size:15px; font-weight:850; color:#F8FAFC;">${g.title}</h4>
              <span style="font-size:11.5px; color:#94A3B8; display:block;">${g.subtitle}</span>
            </div>
          </div>
          <span style="font-size:10.5px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.15); border:1px solid rgba(52,211,153,0.35); padding:3px 8px; border-radius:6px; white-space:nowrap;">
            ${activeOps}/${ops.length} attivi
          </span>
        </div>

        <!-- Lista Operatori -->
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${opsHtml}
        </div>

        <!-- Azioni: Aggiungi dalla rubrica + Invia a tutti -->
        <div style="padding-top:8px; border-top:1px solid rgba(255,255,255,0.06); display:flex; flex-direction:column; gap:8px; margin-top:auto;">
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" onclick="togglePickerMagazzino(${gIdx})"
              style="flex:1; background:rgba(56,189,248,0.14); border:1px solid rgba(56,189,248,0.4); color:#7DD3FC; font-size:11.5px; font-weight:800; padding:7px 10px; border-radius:8px; cursor:pointer; white-space:nowrap;">
              ${g.addBtnLabel}
            </button>
            ${invitableOps.length >= 2 ? `
              <button type="button" onclick="inviaInvitoTuttiMagazzinoGroup(this, '${g.key}', '${_escapeAttrTg(g.title)}')"
                style="background:rgba(37,211,102,0.2); border:1px solid rgba(74,222,128,0.5); color:#86EFAC; font-size:11.5px; font-weight:850; padding:7px 10px; border-radius:8px; cursor:pointer; white-space:nowrap;">
                📲 Invia a tutti (${invitableOps.length})
              </button>
            ` : ''}
          </div>
          <div id="magPickerBox_${gIdx}" style="display:none; background:rgba(0,0,0,0.3); border:1px solid rgba(56,189,248,0.35); border-radius:8px; padding:8px;">
            <input type="text" id="magPickerInput_${gIdx}" oninput="filtraRubricaPerMagazzino(${gIdx})"
              placeholder="🔍 Cerca nome in rubrica..."
              style="width:100%; background:#06140D; border:1px solid rgba(255,255,255,0.16); border-radius:6px; padding:6px 9px; color:#F8FAFC; font-size:12px; box-sizing:border-box;">
            <div id="magPickerResults_${gIdx}" style="display:none; margin-top:5px; max-height:150px; overflow-y:auto; flex-direction:column; gap:3px;"></div>
            <div style="margin-top:6px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.08); display:flex; gap:5px; align-items:center;">
              <input type="tel" id="magPhoneInput_${gIdx}"
                onkeydown="if(event.key==='Enter'){event.preventDefault(); aggiungiNumeroAMagazzino(${gIdx});}"
                placeholder="📞 Oppure solo numero (+39...)"
                style="flex:1; min-width:0; background:#06140D; border:1px solid rgba(255,255,255,0.16); border-radius:6px; padding:6px 9px; color:#F8FAFC; font-size:12px; box-sizing:border-box;">
              <button type="button" onclick="aggiungiNumeroAMagazzino(${gIdx})"
                style="background:rgba(16,185,129,0.2); border:1px solid rgba(52,211,153,0.48); color:#6EE7B7; font-size:11.5px; font-weight:800; padding:6px 10px; border-radius:6px; cursor:pointer; white-space:nowrap; flex-shrink:0;">
                + Aggiungi
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function _refreshMagazzinoBadgesGrid() {
  const grid = document.getElementById('magazzinoBadgesGridContainer');
  if (grid) grid.innerHTML = _renderMagazzinoBadgesGridHtml();
}

function togglePickerMagazzino(gIdx) {
  _closeFloatingContactDropdown();
  const box = document.getElementById('magPickerBox_' + gIdx);
  if (!box) return;
  const show = box.style.display === 'none';
  box.style.display = show ? 'block' : 'none';
  if (show) {
    const inp = document.getElementById('magPickerInput_' + gIdx);
    if (inp) { inp.value = ''; inp.focus(); }
    const phoneInp = document.getElementById('magPhoneInput_' + gIdx);
    if (phoneInp) phoneInp.value = '';
    const res = document.getElementById('magPickerResults_' + gIdx);
    if (res) { res.innerHTML = ''; res.style.display = 'none'; }
  }
}

function filtraRubricaPerMagazzino(gIdx) {
  const inp = document.getElementById('magPickerInput_' + gIdx);
  const res = document.getElementById('magPickerResults_' + gIdx);
  if (res) { res.style.display = 'none'; res.innerHTML = ''; }
  if (!inp) return;
  const rawVal = (inp.value || '').trim();
  const q = rawVal.toLowerCase();
  if (!q) {
    window._magazzinoSearchMatches[gIdx] = [];
    _closeFloatingContactDropdown();
    return;
  }
  const matches = _searchRubricaContactsByName(q, 7);
  window._magazzinoSearchMatches[gIdx] = matches;
  const directPhone = _looksLikePhoneQuery(rawVal) ? _normalizeDirectPhoneInput(rawVal) : null;
  const html = _buildFloatingPickerRowsHtml(
    rawVal,
    matches,
    directPhone,
    `aggiungiNumeroDirettoAMagazzino(${gIdx}, '${_escapeAttrTg(directPhone || '')}')`,
    (mIdx) => `assegnaContattoAMagazzino(${gIdx}, ${mIdx})`
  );
  _openFloatingContactDropdown(inp, html);
}

async function _assegnaOggettoContattoAMagazzino(gIdx, c) {
  const g = MAGAZZINO_BADGE_GROUPS[gIdx];
  if (!g || !c) return;

  const tb = _ensureTelegramContactsStore();
  _clearChannelRevocation(tb, 'botMagazzino', c);

  const list = (typeof getPersonaleList === 'function') ? getPersonaleList() : _getPersonaleForInvites();
  const telDigits = String(c.telefono || '').replace(/\D/g, '');
  const existing = list.find(p =>
    String(p.reparto || '').toLowerCase() === 'magazzino' &&
    _classifyMagazzinoGroup(p) === g.key &&
    ((telDigits && _phonesMatchTg(p.telefono, telDigits)) || String(p.nome || '').trim().toLowerCase() === String(c.nome || '').trim().toLowerCase())
  );

  if (existing) {
    existing.attivo = true;
    existing.canaleRevocato = false;
    existing.telegramChatId = '';
    existing.chatId = '';
    if (c.telefono && !existing.telefono) existing.telefono = c.telefono;
  } else {
    list.push({
      id: 'pers_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      reparto: 'magazzino',
      nome: c.nome || c.telefono || 'Addetto Magazzino',
      ruolo: g.defaultRuolo,
      telegramUsername: c.username || '',
      telegramChatId: '',
      chatId: '',
      assegnazione: g.defaultAssegnazione,
      campoAssegnato: '',
      telefono: c.telefono || '',
      attivo: true,
      canaleRevocato: false,
      note: g.subtitle
    });
  }

  await _syncPersonaleListToServer(list);
  _refreshMagazzinoBadgesGrid();
  if (typeof showToast === 'function') {
    showToast(`✅ ${c.nome || c.telefono} aggiunto a ${g.title} (⏳ Da attivare via WhatsApp).`);
  }
}

async function assegnaContattoAMagazzino(gIdx, mIdx) {
  _closeFloatingContactDropdown();
  const matches = window._magazzinoSearchMatches[gIdx] || [];
  const c = matches[mIdx];
  if (!c) return;
  await _assegnaOggettoContattoAMagazzino(gIdx, c);
}

async function aggiungiNumeroDirettoAMagazzino(gIdx, rawPhone) {
  _closeFloatingContactDropdown();
  const contact = _buildDirectPhoneContact(rawPhone);
  if (!contact) {
    alert('Inserisci un numero di telefono valido (almeno 7 cifre, es. +39 340 1234567).');
    return;
  }
  await _assegnaOggettoContattoAMagazzino(gIdx, contact);
}

async function aggiungiNumeroAMagazzino(gIdx) {
  const inp = document.getElementById('magPhoneInput_' + gIdx);
  if (!inp) return;
  const contact = _buildDirectPhoneContact((inp.value || '').trim());
  if (!contact) {
    alert('Inserisci un numero di telefono valido (almeno 7 cifre, es. +39 340 1234567).');
    inp.focus();
    return;
  }
  inp.value = '';
  await _assegnaOggettoContattoAMagazzino(gIdx, contact);
}

async function rimuoviOperatoreMagazzino(personId, nome) {
  const list = (typeof getPersonaleList === 'function') ? getPersonaleList() : _getPersonaleForInvites();
  const target = list.find(p => String(p.id) === String(personId));
  if (!target) return;
  if (!confirm(`Rimuovere "${nome}" dal canale Magazzino?\n\nVerrà eliminato subito dalla lista e non potrà più usare il bot Magazzino finché non verrà riaggiunto e riattivato.`)) return;

  const remaining = list.filter(p => String(p.id) !== String(personId));
  const stillInMag = remaining.some(p =>
    String(p?.reparto || '').toLowerCase() === 'magazzino' &&
    p?.canaleRevocato !== true &&
    _samePersonTg(p, target)
  );
  if (!stillInMag) {
    const tb = _ensureTelegramContactsStore();
    _recordChannelRevocation(tb, 'botMagazzino', target);
  }

  const resData = await _syncPersonaleListToServer(remaining);
  _refreshMagazzinoBadgesGrid();
  _refreshTelegramRoleCardBadges();
  const notifiedCount = Array.isArray(resData?.notifiedRemoved) ? resData.notifiedRemoved.length : 0;
  if (typeof showToast === 'function') {
    showToast(`🗑️ ${nome} rimosso dal Magazzino.${notifiedCount > 0 ? ' (avviso inviato su Telegram)' : ''}`);
  }
}

async function inviaInvitoOperatoreMagazzino(btnEl, contactId, nome, telefono, ruolo, assegnazione) {
  const customText = (document.getElementById('tg_invite_message_text')?.value || '').trim();
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.prevHtml = btnEl.innerHTML;
    btnEl.textContent = '⏳...';
  }
  try {
    await _eseguiInvitoWhatsApp({
      contactId,
      contactSource: 'personale',
      nome,
      telefono,
      roleKey: 'botMagazzino',
      reparto: 'magazzino',
      ruolo: ruolo || 'Addetto Magazzino',
      campoAssegnato: assegnazione || '',
      customText
    });
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.prevHtml || '📲 Invia WA';
    }
  }
}

async function inviaInvitoTuttiMagazzinoGroup(btnEl, groupKey, groupTitle) {
  const ops = _getOperatoriForMagazzinoGroup(groupKey).filter(o => !o.isRevoked && o.hasValidPhone);
  if (ops.length === 0) return;
  if (!confirm(`Inviare l'invito WhatsApp a tutti i ${ops.length} operatori di "${groupTitle}"?`)) return;
  const customText = (document.getElementById('tg_invite_message_text')?.value || '').trim();
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.prevHtml = btnEl.innerHTML;
    btnEl.textContent = '⏳ Invio in corso...';
  }
  let okCount = 0;
  try {
    for (const o of ops) {
      const res = await fetch('/api/telegram/genera-invito-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactId: o.id,
          contactSource: 'personale',
          nome: o.nome,
          telefono: o.telefono,
          roleKey: 'botMagazzino',
          reparto: 'magazzino',
          ruolo: o.ruolo,
          campoAssegnato: o.assegnazione || '',
          customText,
          sendDirect: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.sentDirectly) {
        okCount += 1;
      }
    }
    _setWaDirectFeedback(
      okCount > 0
        ? `✅ <strong>Invito inviato su WhatsApp a ${okCount}/${ops.length} operatori (${_escapeAttrTg(groupTitle)})!</strong>`
        : `⚠️ Collega prima WhatsApp (bottone in alto) per inviare direttamente a tutti gli operatori.`,
      okCount > 0 ? 'success' : 'error'
    );
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.prevHtml || `📲 Invia a tutti (${ops.length})`;
    }
  }
}

function apriPopupInvitiMagazzino() {
  const existing = document.getElementById('telegramInvitesPopupModal');
  if (existing) existing.remove();
  window._lockedInviteRoleKey = 'botMagazzino';

  const handle = _getBotHandleForRole('botMagazzino');
  const defaultMsg = _getInviteTextForRole('botMagazzino');

  const overlay = document.createElement('div');
  overlay.id = 'telegramInvitesPopupModal';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2, 12, 8, 0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; overflow-y:auto; animation:fadeIn 0.18s ease;';
  overlay.onclick = (e) => {
    if (e.target === overlay) chiudiPopupInvitiTelegram();
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:980px; max-height:90vh; display:flex; flex-direction:column; overflow:hidden; background:linear-gradient(145deg, #071923 0%, #0A2229 55%, #0B251B 100%); border:1.5px solid rgba(52,211,153,0.55); border-radius:16px; box-shadow:0 24px 64px rgba(0,0,0,0.65); position:relative;">
      <!-- Header bloccato -->
      <div style="flex-shrink:0; display:flex; justify-content:space-between; align-items:center; gap:12px; padding:16px 20px; border-bottom:1px solid rgba(52,211,153,0.2); background:rgba(7,25,35,0.92);">
        <div style="display:flex; align-items:center; gap:12px; min-width:0;">
          <div style="width:42px; height:42px; flex-shrink:0; border-radius:11px; background:rgba(16,185,129,0.18); display:flex; align-items:center; justify-content:center; font-size:21px;">
            📦
          </div>
          <div style="min-width:0;">
            <h3 style="color:#F8FAFC; font-size:16.5px; font-weight:850; margin:0 0 2px 0;">
              Inviti WhatsApp — Magazzinieri &amp; Mulettisti
            </h3>
            <p style="font-size:12px; color:#94A3B8; margin:0; line-height:1.35;">
              Assegna i magazzinieri e mulettisti addetti al peso e scarico merce dai campi e invia l'invito su WhatsApp${handle ? ` per <strong style="color:#34D399; font-family:monospace;">@${_escapeAttrTg(handle)}</strong>` : ''}.
            </p>
          </div>
        </div>
        <button type="button" onclick="chiudiPopupInvitiTelegram();" title="Torna alla configurazione Bot Centrale"
          style="flex-shrink:0; height:34px; padding:0 14px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); color:#E2E8F0; font-size:12.5px; font-weight:800; cursor:pointer;">
          ← Chiudi
        </button>
      </div>

      <!-- Feedback invio diretto -->
      <div style="flex-shrink:0; padding:0 20px;">
        <div id="waDirectFeedbackBanner" style="display:none; margin-top:10px; padding:8px 12px; border-radius:9px; font-size:12px; font-weight:700; line-height:1.4;"></div>
      </div>

      <!-- Area scorrevole: SOLO i badge -->
      <div style="flex:1; min-height:0; overflow-y:auto; padding:14px 20px;">
        <div id="magazzinoBadgesGridContainer" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(360px, 1fr)); gap:12px;">
          ${_renderMagazzinoBadgesGridHtml()}
        </div>
      </div>

      <!-- Footer fisso -->
      <div style="flex-shrink:0; background:rgba(4,16,12,0.75); border-top:1px solid rgba(255,255,255,0.08); padding:12px 20px 15px;">
        <input type="hidden" id="tg_invite_role_select" value="botMagazzino">
        <label for="tg_invite_message_text" style="font-size:11.5px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:700;">
          Testo che accompagna il link di invito WhatsApp (valido 24 ore, allegato in automatico)
        </label>
        <div style="display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap;">
          <textarea id="tg_invite_message_text" rows="2"
            style="flex:1; min-width:260px; background:#0E261B; border:1px solid #1E4E38; border-radius:8px; padding:7px 10px; color:#E2E8F0; font-size:12px; line-height:1.4; resize:none; box-sizing:border-box;">${_escapeAttrTg(defaultMsg)}</textarea>
          <button type="button" onclick="salvaTestoInvitoInMemoria()"
            style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.45); color:#7DD3FC; font-weight:800; font-size:12px; padding:10px 14px; border-radius:8px; cursor:pointer; white-space:nowrap;">
            💾 Salva Testo in Memoria
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  window._tgPopupEscHandler = (e) => {
    if (e.key === 'Escape') {
      if (document.getElementById('tgFloatingContactDropdown')) {
        _closeFloatingContactDropdown();
      } else {
        chiudiPopupInvitiTelegram();
      }
    }
  };
  document.addEventListener('keydown', window._tgPopupEscHandler);
  aggiornaStatoWhatsAppBridge(true);
  _startTelegramActivationPolling(3000);
  syncTelegramActivationsLive({ isInitial: true, force: true });
}

window.apriPopupInvitiMagazzino = apriPopupInvitiMagazzino;
window.togglePickerMagazzino = togglePickerMagazzino;
window.filtraRubricaPerMagazzino = filtraRubricaPerMagazzino;
window.assegnaContattoAMagazzino = assegnaContattoAMagazzino;
window.aggiungiNumeroAMagazzino = aggiungiNumeroAMagazzino;
window.aggiungiNumeroDirettoAMagazzino = aggiungiNumeroDirettoAMagazzino;
window.rimuoviOperatoreMagazzino = rimuoviOperatoreMagazzino;
window.inviaInvitoOperatoreMagazzino = inviaInvitoOperatoreMagazzino;
window.inviaInvitoTuttiMagazzinoGroup = inviaInvitoTuttiMagazzinoGroup;

// --- SEZIONE DEDICATA INVITI WHATSAPP: 3. CANALE REPARTO COMMERCIALE & ORGANIZZAZIONE SPEDIZIONI ---
const COMMERCIALE_BADGE_GROUPS = [
  {
    key: 'commerciale',
    icon: '💼',
    title: 'Reparto Commerciale & Ordini',
    subtitle: 'Gestione ordini clienti B2B, vendite e confezionamento',
    defaultRuolo: 'Addetto Commerciale & Ordini',
    defaultAssegnazione: 'Ufficio Commerciale & Ordini',
    addBtnLabel: '➕ Aggiungi Commerciale'
  },
  {
    key: 'spedizioni',
    icon: '🚚',
    title: 'Organizzazione Spedizioni & Pedane',
    subtitle: 'Preparazione spedizioni in uscita, pallettizzazione e carico camion',
    defaultRuolo: 'Responsabile Spedizioni',
    defaultAssegnazione: 'Organizzazione Spedizioni & Pedane',
    addBtnLabel: '➕ Aggiungi Addetto Spedizioni'
  }
];

window._commercialeSearchMatches = {};

function _isCommercialeReparto(p) {
  const rep = String(p?.reparto || '').trim().toLowerCase();
  return rep === 'ordini' || rep === 'commerciale' || rep === 'spedizioni';
}

function _classifyCommercialeGroup(p) {
  const txt = `${p?.ruolo || ''} ${p?.assegnazione || ''} ${p?.note || ''}`.toLowerCase();
  if (
    txt.includes('spedizion') ||
    txt.includes('pedan') ||
    txt.includes('pallet') ||
    txt.includes('bilico') ||
    txt.includes('logistica') ||
    txt.includes('trasport') ||
    txt.includes('ddt')
  ) {
    return 'spedizioni';
  }
  return 'commerciale';
}

function _getOperatoriForCommercialeGroup(groupKey) {
  const pers = _getPersonaleForInvites();
  const out = [];
  pers.forEach(p => {
    if (!_isCommercialeReparto(p)) return;
    if (p?.canaleRevocato === true) return;
    if (_classifyCommercialeGroup(p) !== groupKey) return;
    const isRevoked = _isContactRevoked(p, 'botCommerciale');
    const chatId = String(p.telegramChatId || p.chatId || '').trim();
    const telDigits = String(p.telefono || '').replace(/\D/g, '');
    out.push({
      id: String(p.id || ''),
      nome: p.nome || 'Addetto Commerciale',
      ruolo: p.ruolo || 'Addetto Commerciale',
      assegnazione: p.assegnazione || 'Ufficio Commerciale',
      telefono: p.telefono || '',
      hasValidPhone: telDigits.length >= 7,
      isConnected: !!chatId && !isRevoked,
      isRevoked
    });
  });
  return out;
}

function _renderCommercialeBadgesGridHtml() {
  return COMMERCIALE_BADGE_GROUPS.map((g, gIdx) => {
    const ops = _getOperatoriForCommercialeGroup(g.key);
    const activeOps = ops.filter(o => o.isConnected).length;
    const invitableOps = ops.filter(o => o.hasValidPhone);

    const opsHtml = ops.length === 0
      ? `<div style="font-size:11.5px; color:#64748B; padding:8px 10px; background:rgba(0,0,0,0.22); border-radius:8px; text-align:center;">Nessun operatore assegnato a questa funzione. Aggiungilo dalla rubrica qui sotto.</div>`
      : ops.map(o => {
          const safeId = _escapeAttrTg(o.id);
          const safeName = _escapeAttrTg(o.nome);
          const safeTel = _escapeAttrTg(o.telefono);
          const safeRuolo = _escapeAttrTg(o.ruolo);
          const safeAss = _escapeAttrTg(o.assegnazione);

          const statusPill = o.isConnected
            ? `<span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.38); padding:2px 6px; border-radius:5px;">🟢 Attivo</span>`
            : `<span style="font-size:10px; font-weight:700; color:#FDE68A; background:rgba(251,191,36,0.12); border:1px solid rgba(251,191,36,0.32); padding:2px 6px; border-radius:5px;">⏳ Da attivare</span>`;

          const sendDisabledAttr = o.hasValidPhone ? '' : 'disabled';
          const sendStyle = o.hasValidPhone
            ? 'background:linear-gradient(135deg, #16A34A 0%, #22C55E 100%); border:1px solid #4ADE80; color:#042014; cursor:pointer; opacity:1;'
            : 'background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:#64748B; cursor:not-allowed; opacity:0.55;';
          const actionBtns = `
            <button type="button" ${sendDisabledAttr}
              onclick="inviaInvitoOperatoreCommerciale(this, '${safeId}', '${safeName}', '${safeTel}', '${safeRuolo}', '${safeAss}')"
              title="${o.hasValidPhone ? `Invia invito WhatsApp a ${safeName}` : `${safeName} non ha un numero di telefono salvato in rubrica`}"
              style="${sendStyle} font-size:11px; font-weight:850; padding:5px 10px; border-radius:7px; white-space:nowrap;">
              📲 Invia WA
            </button>
            <button type="button" onclick="rimuoviOperatoreCommerciale('${safeId}', '${safeName}')"
              title="Rimuovi ${safeName} dal reparto commerciale/spedizioni"
              style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.38); color:#FDA4AF; font-size:11px; font-weight:800; padding:5px 8px; border-radius:6px; cursor:pointer;">
              ✕
            </button>
          `;

          return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; background:rgba(255,255,255,0.035); border:1px solid rgba(255,255,255,0.08); border-radius:9px; padding:8px 10px;">
              <div style="min-width:0; flex:1;">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span style="font-size:13px; font-weight:800; color:#F8FAFC;">${safeName}</span>
                  ${statusPill}
                </div>
                ${!o.hasValidPhone ? `<div style="font-size:10px; color:#FCA5A5; margin-top:2px;">⚠️ Numero telefono mancante in rubrica</div>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
                ${actionBtns}
              </div>
            </div>
          `;
        }).join('');

    return `
      <div style="background:#0B2117; border:1.5px solid rgba(16,185,129,0.35); border-radius:12px; padding:14px 15px; display:flex; flex-direction:column; gap:11px;">
        <!-- Header Badge Commerciale / Spedizioni -->
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,0.08);">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <div style="width:40px; height:40px; flex-shrink:0; border-radius:10px; background:rgba(16,185,129,0.16); display:flex; align-items:center; justify-content:center; font-size:21px;">
              ${g.icon}
            </div>
            <div style="min-width:0;">
              <h4 style="margin:0 0 2px 0; font-size:15px; font-weight:850; color:#F8FAFC;">${g.title}</h4>
              <span style="font-size:11.5px; color:#94A3B8; display:block;">${g.subtitle}</span>
            </div>
          </div>
          <span style="font-size:10.5px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.15); border:1px solid rgba(52,211,153,0.35); padding:3px 8px; border-radius:6px; white-space:nowrap;">
            ${activeOps}/${ops.length} attivi
          </span>
        </div>

        <!-- Lista Operatori -->
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${opsHtml}
        </div>

        <!-- Azioni: Aggiungi dalla rubrica + Invia a tutti -->
        <div style="padding-top:8px; border-top:1px solid rgba(255,255,255,0.06); display:flex; flex-direction:column; gap:8px; margin-top:auto;">
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" onclick="togglePickerCommerciale(${gIdx})"
              style="flex:1; background:rgba(56,189,248,0.14); border:1px solid rgba(56,189,248,0.4); color:#7DD3FC; font-size:11.5px; font-weight:800; padding:7px 10px; border-radius:8px; cursor:pointer; white-space:nowrap;">
              ${g.addBtnLabel}
            </button>
            ${invitableOps.length >= 2 ? `
              <button type="button" onclick="inviaInvitoTuttiCommercialeGroup(this, '${g.key}', '${_escapeAttrTg(g.title)}')"
                style="background:rgba(37,211,102,0.2); border:1px solid rgba(74,222,128,0.5); color:#86EFAC; font-size:11.5px; font-weight:850; padding:7px 10px; border-radius:8px; cursor:pointer; white-space:nowrap;">
                📲 Invia a tutti (${invitableOps.length})
              </button>
            ` : ''}
          </div>
          <div id="commPickerBox_${gIdx}" style="display:none; background:rgba(0,0,0,0.3); border:1px solid rgba(56,189,248,0.35); border-radius:8px; padding:8px;">
            <input type="text" id="commPickerInput_${gIdx}" oninput="filtraRubricaPerCommerciale(${gIdx})"
              placeholder="🔍 Cerca nome in rubrica..."
              style="width:100%; background:#06140D; border:1px solid rgba(255,255,255,0.16); border-radius:6px; padding:6px 9px; color:#F8FAFC; font-size:12px; box-sizing:border-box;">
            <div id="commPickerResults_${gIdx}" style="display:none; margin-top:5px; max-height:150px; overflow-y:auto; flex-direction:column; gap:3px;"></div>
            <div style="margin-top:6px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.08); display:flex; gap:5px; align-items:center;">
              <input type="tel" id="commPhoneInput_${gIdx}"
                onkeydown="if(event.key==='Enter'){event.preventDefault(); aggiungiNumeroACommerciale(${gIdx});}"
                placeholder="📞 Oppure solo numero (+39...)"
                style="flex:1; min-width:0; background:#06140D; border:1px solid rgba(255,255,255,0.16); border-radius:6px; padding:6px 9px; color:#F8FAFC; font-size:12px; box-sizing:border-box;">
              <button type="button" onclick="aggiungiNumeroACommerciale(${gIdx})"
                style="background:rgba(16,185,129,0.2); border:1px solid rgba(52,211,153,0.48); color:#6EE7B7; font-size:11.5px; font-weight:800; padding:6px 10px; border-radius:6px; cursor:pointer; white-space:nowrap; flex-shrink:0;">
                + Aggiungi
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function _refreshCommercialeBadgesGrid() {
  const grid = document.getElementById('commercialeBadgesGridContainer');
  if (grid) grid.innerHTML = _renderCommercialeBadgesGridHtml();
}

function togglePickerCommerciale(gIdx) {
  _closeFloatingContactDropdown();
  const box = document.getElementById('commPickerBox_' + gIdx);
  if (!box) return;
  const show = box.style.display === 'none';
  box.style.display = show ? 'block' : 'none';
  if (show) {
    const inp = document.getElementById('commPickerInput_' + gIdx);
    if (inp) { inp.value = ''; inp.focus(); }
    const phoneInp = document.getElementById('commPhoneInput_' + gIdx);
    if (phoneInp) phoneInp.value = '';
    const res = document.getElementById('commPickerResults_' + gIdx);
    if (res) { res.innerHTML = ''; res.style.display = 'none'; }
  }
}

function filtraRubricaPerCommerciale(gIdx) {
  const inp = document.getElementById('commPickerInput_' + gIdx);
  const res = document.getElementById('commPickerResults_' + gIdx);
  if (res) { res.style.display = 'none'; res.innerHTML = ''; }
  if (!inp) return;
  const rawVal = (inp.value || '').trim();
  const q = rawVal.toLowerCase();
  if (!q) {
    window._commercialeSearchMatches[gIdx] = [];
    _closeFloatingContactDropdown();
    return;
  }
  const matches = _searchRubricaContactsByName(q, 7);
  window._commercialeSearchMatches[gIdx] = matches;
  const directPhone = _looksLikePhoneQuery(rawVal) ? _normalizeDirectPhoneInput(rawVal) : null;
  const html = _buildFloatingPickerRowsHtml(
    rawVal,
    matches,
    directPhone,
    `aggiungiNumeroDirettoACommerciale(${gIdx}, '${_escapeAttrTg(directPhone || '')}')`,
    (mIdx) => `assegnaContattoACommerciale(${gIdx}, ${mIdx})`
  );
  _openFloatingContactDropdown(inp, html);
}

async function _assegnaOggettoContattoACommerciale(gIdx, c) {
  const g = COMMERCIALE_BADGE_GROUPS[gIdx];
  if (!g || !c) return;

  const tb = _ensureTelegramContactsStore();
  _clearChannelRevocation(tb, 'botCommerciale', c);

  const list = (typeof getPersonaleList === 'function') ? getPersonaleList() : _getPersonaleForInvites();
  const telDigits = String(c.telefono || '').replace(/\D/g, '');
  const existing = list.find(p =>
    _isCommercialeReparto(p) &&
    _classifyCommercialeGroup(p) === g.key &&
    ((telDigits && _phonesMatchTg(p.telefono, telDigits)) || String(p.nome || '').trim().toLowerCase() === String(c.nome || '').trim().toLowerCase())
  );

  if (existing) {
    existing.attivo = true;
    existing.canaleRevocato = false;
    existing.telegramChatId = '';
    existing.chatId = '';
    if (c.telefono && !existing.telefono) existing.telefono = c.telefono;
  } else {
    list.push({
      id: 'pers_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      reparto: 'ordini',
      nome: c.nome || c.telefono || 'Addetto Commerciale',
      ruolo: g.defaultRuolo,
      telegramUsername: c.username || '',
      telegramChatId: '',
      chatId: '',
      assegnazione: g.defaultAssegnazione,
      campoAssegnato: '',
      telefono: c.telefono || '',
      attivo: true,
      canaleRevocato: false,
      note: g.subtitle
    });
  }

  await _syncPersonaleListToServer(list);
  _refreshCommercialeBadgesGrid();
  if (typeof showToast === 'function') {
    showToast(`✅ ${c.nome || c.telefono} assegnato a ${g.title} (⏳ Da attivare via WhatsApp).`);
  }
}

async function assegnaContattoACommerciale(gIdx, mIdx) {
  _closeFloatingContactDropdown();
  const matches = window._commercialeSearchMatches[gIdx] || [];
  const c = matches[mIdx];
  if (!c) return;
  await _assegnaOggettoContattoACommerciale(gIdx, c);
}

async function aggiungiNumeroDirettoACommerciale(gIdx, rawPhone) {
  _closeFloatingContactDropdown();
  const contact = _buildDirectPhoneContact(rawPhone);
  if (!contact) {
    alert('Inserisci un numero di telefono valido (almeno 7 cifre, es. +39 340 1234567).');
    return;
  }
  await _assegnaOggettoContattoACommerciale(gIdx, contact);
}

async function aggiungiNumeroACommerciale(gIdx) {
  const inp = document.getElementById('commPhoneInput_' + gIdx);
  if (!inp) return;
  const contact = _buildDirectPhoneContact((inp.value || '').trim());
  if (!contact) {
    alert('Inserisci un numero di telefono valido (almeno 7 cifre, es. +39 340 1234567).');
    inp.focus();
    return;
  }
  inp.value = '';
  await _assegnaOggettoContattoACommerciale(gIdx, contact);
}

async function rimuoviOperatoreCommerciale(personId, nome) {
  const list = (typeof getPersonaleList === 'function') ? getPersonaleList() : _getPersonaleForInvites();
  const target = list.find(p => String(p.id) === String(personId));
  if (!target) return;
  if (!confirm(`Rimuovere "${nome}" dal reparto Commerciale / Spedizioni?\n\nVerrà eliminato subito dalla lista e non potrà più usare il bot Commerciale finché non verrà riaggiunto e riattivato.`)) return;

  const remaining = list.filter(p => String(p.id) !== String(personId));
  const stillInComm = remaining.some(p =>
    _isCommercialeReparto(p) &&
    p?.canaleRevocato !== true &&
    _samePersonTg(p, target)
  );
  if (!stillInComm) {
    const tb = _ensureTelegramContactsStore();
    _recordChannelRevocation(tb, 'botCommerciale', target);
  }

  const resData = await _syncPersonaleListToServer(remaining);
  _refreshCommercialeBadgesGrid();
  _refreshTelegramRoleCardBadges();
  const notifiedCount = Array.isArray(resData?.notifiedRemoved) ? resData.notifiedRemoved.length : 0;
  if (typeof showToast === 'function') {
    showToast(`🗑️ ${nome} rimosso dal reparto Commerciale / Spedizioni.${notifiedCount > 0 ? ' (avviso inviato su Telegram)' : ''}`);
  }
}

async function inviaInvitoOperatoreCommerciale(btnEl, contactId, nome, telefono, ruolo, assegnazione) {
  const customText = (document.getElementById('tg_invite_message_text')?.value || '').trim();
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.prevHtml = btnEl.innerHTML;
    btnEl.textContent = '⏳...';
  }
  try {
    await _eseguiInvitoWhatsApp({
      contactId,
      contactSource: 'personale',
      nome,
      telefono,
      roleKey: 'botCommerciale',
      reparto: 'ordini',
      ruolo: ruolo || 'Addetto Commerciale & Spedizioni',
      campoAssegnato: assegnazione || '',
      customText
    });
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.prevHtml || '📲 Invia WA';
    }
  }
}

async function inviaInvitoTuttiCommercialeGroup(btnEl, groupKey, groupTitle) {
  const ops = _getOperatoriForCommercialeGroup(groupKey).filter(o => !o.isRevoked && o.hasValidPhone);
  if (ops.length === 0) return;
  if (!confirm(`Inviare l'invito WhatsApp a tutti i ${ops.length} operatori di "${groupTitle}"?`)) return;
  const customText = (document.getElementById('tg_invite_message_text')?.value || '').trim();
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.prevHtml = btnEl.innerHTML;
    btnEl.textContent = '⏳ Invio in corso...';
  }
  let okCount = 0;
  try {
    for (const o of ops) {
      const res = await fetch('/api/telegram/genera-invito-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactId: o.id,
          contactSource: 'personale',
          nome: o.nome,
          telefono: o.telefono,
          roleKey: 'botCommerciale',
          reparto: 'ordini',
          ruolo: o.ruolo,
          campoAssegnato: o.assegnazione || '',
          customText,
          sendDirect: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.sentDirectly) {
        okCount += 1;
      }
    }
    _setWaDirectFeedback(
      okCount > 0
        ? `✅ <strong>Invito inviato su WhatsApp a ${okCount}/${ops.length} operatori (${_escapeAttrTg(groupTitle)})!</strong>`
        : `⚠️ Collega prima WhatsApp (bottone in alto) per inviare direttamente a tutti gli operatori.`,
      okCount > 0 ? 'success' : 'error'
    );
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.prevHtml || `📲 Invia a tutti (${ops.length})`;
    }
  }
}

function apriPopupInvitiCommerciale() {
  const existing = document.getElementById('telegramInvitesPopupModal');
  if (existing) existing.remove();
  window._lockedInviteRoleKey = 'botCommerciale';

  const handle = _getBotHandleForRole('botCommerciale');
  const defaultMsg = _getInviteTextForRole('botCommerciale');

  const overlay = document.createElement('div');
  overlay.id = 'telegramInvitesPopupModal';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2, 12, 8, 0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; overflow-y:auto; animation:fadeIn 0.18s ease;';
  overlay.onclick = (e) => {
    if (e.target === overlay) chiudiPopupInvitiTelegram();
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:980px; max-height:90vh; display:flex; flex-direction:column; overflow:hidden; background:linear-gradient(145deg, #071923 0%, #0A2229 55%, #0B251B 100%); border:1.5px solid rgba(52,211,153,0.55); border-radius:16px; box-shadow:0 24px 64px rgba(0,0,0,0.65); position:relative;">
      <!-- Header bloccato -->
      <div style="flex-shrink:0; display:flex; justify-content:space-between; align-items:center; gap:12px; padding:16px 20px; border-bottom:1px solid rgba(52,211,153,0.2); background:rgba(7,25,35,0.92);">
        <div style="display:flex; align-items:center; gap:12px; min-width:0;">
          <div style="width:42px; height:42px; flex-shrink:0; border-radius:11px; background:rgba(16,185,129,0.18); display:flex; align-items:center; justify-content:center; font-size:21px;">
            💼
          </div>
          <div style="min-width:0;">
            <h3 style="color:#F8FAFC; font-size:16.5px; font-weight:850; margin:0 0 2px 0;">
              Inviti WhatsApp — Commerciale &amp; Spedizioni
            </h3>
            <p style="font-size:12px; color:#94A3B8; margin:0; line-height:1.35;">
              Invia gli inviti solo al personale incaricato di ordini commerciali e organizzazione spedizioni${handle ? ` per <strong style="color:#34D399; font-family:monospace;">@${_escapeAttrTg(handle)}</strong>` : ''}.
            </p>
          </div>
        </div>
        <button type="button" onclick="chiudiPopupInvitiTelegram();" title="Torna alla configurazione Bot Centrale"
          style="flex-shrink:0; height:34px; padding:0 14px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); color:#E2E8F0; font-size:12.5px; font-weight:800; cursor:pointer;">
          ← Chiudi
        </button>
      </div>

      <!-- Feedback invio diretto -->
      <div style="flex-shrink:0; padding:0 20px;">
        <div id="waDirectFeedbackBanner" style="display:none; margin-top:10px; padding:8px 12px; border-radius:9px; font-size:12px; font-weight:700; line-height:1.4;"></div>
      </div>

      <!-- Area scorrevole: SOLO i badge -->
      <div style="flex:1; min-height:0; overflow-y:auto; padding:14px 20px;">
        <div id="commercialeBadgesGridContainer" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(360px, 1fr)); gap:12px;">
          ${_renderCommercialeBadgesGridHtml()}
        </div>
      </div>

      <!-- Footer fisso -->
      <div style="flex-shrink:0; background:rgba(4,16,12,0.75); border-top:1px solid rgba(255,255,255,0.08); padding:12px 20px 15px;">
        <input type="hidden" id="tg_invite_role_select" value="botCommerciale">
        <label for="tg_invite_message_text" style="font-size:11.5px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:700;">
          Testo che accompagna il link di invito WhatsApp (valido 24 ore, allegato in automatico)
        </label>
        <div style="display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap;">
          <textarea id="tg_invite_message_text" rows="2"
            style="flex:1; min-width:260px; background:#0E261B; border:1px solid #1E4E38; border-radius:8px; padding:7px 10px; color:#E2E8F0; font-size:12px; line-height:1.4; resize:none; box-sizing:border-box;">${_escapeAttrTg(defaultMsg)}</textarea>
          <button type="button" onclick="salvaTestoInvitoInMemoria()"
            style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.45); color:#7DD3FC; font-weight:800; font-size:12px; padding:10px 14px; border-radius:8px; cursor:pointer; white-space:nowrap;">
            💾 Salva Testo in Memoria
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  window._tgPopupEscHandler = (e) => {
    if (e.key === 'Escape') {
      if (document.getElementById('tgFloatingContactDropdown')) {
        _closeFloatingContactDropdown();
      } else {
        chiudiPopupInvitiTelegram();
      }
    }
  };
  document.addEventListener('keydown', window._tgPopupEscHandler);
  aggiornaStatoWhatsAppBridge(true);
  _startTelegramActivationPolling(3000);
  syncTelegramActivationsLive({ isInitial: true, force: true });
}

window.apriPopupInvitiCommerciale = apriPopupInvitiCommerciale;
window.togglePickerCommerciale = togglePickerCommerciale;
window.filtraRubricaPerCommerciale = filtraRubricaPerCommerciale;
window.assegnaContattoACommerciale = assegnaContattoACommerciale;
window.aggiungiNumeroACommerciale = aggiungiNumeroACommerciale;
window.aggiungiNumeroDirettoACommerciale = aggiungiNumeroDirettoACommerciale;
window.rimuoviOperatoreCommerciale = rimuoviOperatoreCommerciale;
window.inviaInvitoOperatoreCommerciale = inviaInvitoOperatoreCommerciale;
window.inviaInvitoTuttiCommercialeGroup = inviaInvitoTuttiCommercialeGroup;

function apriPopupInvitiTelegram(preselectRoleKey, lockChannel = false) {
  // Se siamo nella sezione dedicata al Canale Campo & Raccolta, apri la vista pulita a badge per singolo campo!
  if (lockChannel && preselectRoleKey === 'botCampo') {
    apriPopupInvitiCampoPerCampi();
    return;
  }
  // Se siamo nella sezione dedicata al Canale Magazzino & Celle Frigo, apri la vista pulita a badge per Magazzinieri / Mulettisti!
  if (lockChannel && preselectRoleKey === 'botMagazzino') {
    apriPopupInvitiMagazzino();
    return;
  }
  // Se siamo nella sezione dedicata al Canale Reparto Commerciale & Spedizioni, apri la vista pulita a badge per funzione!
  if (lockChannel && preselectRoleKey === 'botCommerciale') {
    apriPopupInvitiCommerciale();
    return;
  }

  // Rimuove eventuale modale precedente
  const existing = document.getElementById('telegramInvitesPopupModal');
  if (existing) existing.remove();
  window._selectedWaContactId = '';

  const tb = _ensureTelegramContactsStore();
  const roleKeys = ['botCampo', 'botMagazzino', 'botCommerciale', 'botTitolare'];
  const defaultRoleKey = (preselectRoleKey && BOT_ROLE_META[preselectRoleKey])
    ? preselectRoleKey
    : (roleKeys.find(k => _getBotHandleForRole(k)) || 'botCampo');
  const isLocked = Boolean(lockChannel && preselectRoleKey && BOT_ROLE_META[preselectRoleKey]);
  window._lockedInviteRoleKey = isLocked ? defaultRoleKey : '';

  const lockedMeta = BOT_ROLE_META[defaultRoleKey] || BOT_ROLE_META.botCampo;
  const lockedCardCfg = BOT_CARD_CONFIG[defaultRoleKey] || BOT_CARD_CONFIG.botCampo;
  const defaultHandle = _getBotHandleForRole(defaultRoleKey);
  const defaultMsg = _getInviteTextForRole(defaultRoleKey);
  const showSupervisoriBox = !isLocked || defaultRoleKey === 'botTitolare';

  const allContacts = _getAllUnifiedTelegramContacts();
  const activeCount = allContacts.filter(c => c.isConnected).length;
  const revokedCount = allContacts.filter(c => c.isRevoked).length;

  const overlay = document.createElement('div');
  overlay.id = 'telegramInvitesPopupModal';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2, 12, 8, 0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; overflow-y:auto; animation:fadeIn 0.18s ease;';
  overlay.onclick = (e) => {
    if (e.target === overlay) chiudiPopupInvitiTelegram();
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:1060px; max-height:92vh; overflow-y:auto; background:linear-gradient(145deg, #071923 0%, #0A2229 55%, #0B251B 100%); border:1.5px solid ${isLocked ? lockedCardCfg.borderHover : 'rgba(37,211,102,0.45)'}; border-radius:16px; padding:22px; box-shadow:0 24px 64px rgba(0,0,0,0.65); position:relative;">
      <!-- Header Pop-up -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:16px; border-bottom:1px solid rgba(37,211,102,0.2); padding-bottom:14px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="width:44px; height:44px; flex-shrink:0; border-radius:12px; background:${isLocked ? lockedCardCfg.bgIcon : 'linear-gradient(135deg, #22C55E 0%, #16A34A 100%)'}; display:flex; align-items:center; justify-content:center; font-size:22px; box-shadow:0 4px 12px rgba(34,197,94,0.28);">
            ${isLocked ? lockedMeta.icon : '📲'}
          </div>
          <div>
            <h3 style="color:#F8FAFC; font-size:17px; font-weight:850; margin:0 0 3px 0; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>${isLocked ? `Inviti WhatsApp — ${lockedMeta.label}` : 'Gestione Contatti &amp; Invio Inviti WhatsApp'}</span>
            </h3>
            <p style="font-size:12.5px; color:#94A3B8; margin:0; line-height:1.45;">
              ${isLocked
                ? `Sezione dedicata esclusivamente a <strong style="color:${lockedCardCfg.accent};">${lockedMeta.shortLabel}</strong>${defaultHandle ? ` (@${_escapeAttrTg(defaultHandle)})` : ''}. Seleziona un contatto e invia l'invito su WhatsApp.`
                : 'Gestisci supervisori e rubrica aziendale, invia gli inviti ai canali bot tramite WhatsApp oppure rimuovi l\'accesso a un contatto con un clic.'}
            </p>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
          ${isLocked ? `<button type="button" onclick="chiudiPopupInvitiTelegram();" title="Chiudi finestra"
            style="height:34px; padding:0 12px; border-radius:8px; background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.18); color:#CBD5E1; font-size:12px; font-weight:750; cursor:pointer;">
            ← Chiudi
          </button>` : ''}
          <button type="button" onclick="chiudiPopupInvitiTelegram()" title="Chiudi finestra"
            style="width:34px; height:34px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#E2E8F0; font-size:16px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:all 0.2s ease;"
            onmouseenter="this.style.background='rgba(239,68,68,0.22)'; this.style.borderColor='rgba(239,68,68,0.5)'; this.style.color='#FCA5A5';"
            onmouseleave="this.style.background='rgba(255,255,255,0.08)'; this.style.borderColor='rgba(255,255,255,0.18)'; this.style.color='#E2E8F0';"
          >
            ✕
          </button>
        </div>
      </div>

      <div style="display:grid; grid-template-columns: minmax(360px, 1.25fr) minmax(320px, 1fr); gap:18px; align-items:start;">
        <!-- Colonna Sinistra: Supervisori (se Direzione o vista globale) + Rubrica Contatti -->
        <div style="background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.08); border-radius:12px; padding:16px;">
          ${showSupervisoriBox ? `
          <!-- Supervisori Autorizzati (Titolare, Ragioniere, Responsabili) -->
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
              <span style="font-size:11px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.4px;">
                👑 Supervisori Autorizzati (Titolare, Ragioniere, Gestione)
              </span>
              <button type="button" onclick="toggleAddSupervisoreForm()"
                style="background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.42); color:#6EE7B7; font-size:10.5px; font-weight:800; padding:3px 8px; border-radius:6px; cursor:pointer;">
                ➕ Aggiungi Supervisore
              </button>
            </div>
            <div id="tgAddSupForm" style="display:none; background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.32); border-radius:8px; padding:8px; margin-bottom:8px;">
              <div style="position:relative; margin-bottom:7px;">
                <input type="text" id="tgSupContactSearch" oninput="filtraContattiPerSupervisore()"
                  placeholder="🔍 Scegli dai tuoi contatti (cerca per nome)..."
                  style="width:100%; background:#06140D; border:1px solid rgba(52,211,153,0.38); border-radius:6px; padding:6px 9px; color:#F8FAFC; font-size:12px; box-sizing:border-box;">
                <div id="tgSupContactResults" style="display:none; margin-top:4px; max-height:150px; overflow-y:auto; background:#071913; border:1px solid rgba(52,211,153,0.35); border-radius:7px; padding:4px;"></div>
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:6px;">
                <input type="text" id="tgSupNome" placeholder="Nome (es. Rag. Rossi)" style="background:#0E261B; border:1px solid #1E4E38; border-radius:6px; padding:6px 8px; color:#F8FAFC; font-size:12px;">
                <input type="text" id="tgSupRuolo" placeholder="Ruolo (es. Ragioniere / Titolare)" style="background:#0E261B; border:1px solid #1E4E38; border-radius:6px; padding:6px 8px; color:#F8FAFC; font-size:12px;">
              </div>
              <div style="display:flex; gap:6px;">
                <input type="tel" id="tgSupTel" placeholder="Telefono (+39 340...)" style="flex:1; background:#0E261B; border:1px solid #1E4E38; border-radius:6px; padding:6px 8px; color:#F8FAFC; font-size:12px;">
                <input type="text" id="tgSupUser" placeholder="@telegram (opz.)" style="flex:1; background:#0E261B; border:1px solid #1E4E38; border-radius:6px; padding:6px 8px; color:#34D399; font-size:12px;">
                <button type="button" onclick="salvaNuovoSupervisore()" style="background:linear-gradient(135deg, #16A34A 0%, #22C55E 100%); border:1px solid #4ADE80; color:#042014; font-weight:850; font-size:11.5px; padding:6px 10px; border-radius:6px; cursor:pointer;">Salva</button>
              </div>
            </div>
            <div id="tgSupervisoriListContainer" style="display:flex; flex-direction:column; gap:5px;">
              ${_renderSupervisoriRows()}
            </div>
          </div>
          ` : ''}

          <!-- Rubrica Contatti & Gestione Accessi -->
          <div style="${showSupervisoriBox ? 'margin-top:14px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.08);' : ''}">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
              <span id="tgPopupContactsCounter" style="font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.4px;">
                I tuoi Contatti &amp; Accesso Canali (${activeCount}/${allContacts.length} attivi${revokedCount > 0 ? ` • ${revokedCount} rimossi` : ''})
              </span>
              <div style="display:flex; gap:5px; flex-wrap:wrap;">
                <button type="button" onclick="toggleAddTelegramContactForm()"
                  style="background:rgba(52,211,153,0.16); border:1px solid rgba(52,211,153,0.4); color:#34D399; font-size:11px; font-weight:800; padding:4px 9px; border-radius:6px; cursor:pointer;">
                  ➕ Aggiungi
                </button>
                <button type="button" onclick="document.getElementById('tgContactsImportFileInput').click()"
                  title="Importa contatti dalla rubrica dello smartphone (.vcf / .csv) oppure da Telegram Desktop (.json)"
                  style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.4); color:#7DD3FC; font-size:11px; font-weight:800; padding:4px 9px; border-radius:6px; cursor:pointer;">
                  📥 Importa (.vcf / .csv)
                </button>
                <button type="button" onclick="toggleExportContactsGuide()"
                  title="Come esportare la rubrica da iPhone, Android, Google Contatti, Excel o Telegram"
                  style="background:rgba(251,191,36,0.15); border:1px solid rgba(251,191,36,0.42); color:#FDE68A; font-size:11px; font-weight:800; padding:4px 8px; border-radius:6px; cursor:pointer;">
                  ❓ Guida Export
                </button>
                <input type="file" id="tgContactsImportFileInput" accept=".json,.vcf,.csv" style="display:none;" onchange="importaContattiDaFileTelegram(event)">
              </div>
            </div>

            <!-- Guida Passo-Passo Export Rubrica (.vcf / .csv / Telegram) -->
            <div id="tgExportContactsGuideBox" style="display:none; background:rgba(15, 23, 42, 0.85); border:1px solid rgba(251,191,36,0.42); border-radius:10px; padding:12px; margin-bottom:10px; font-size:11.5px; color:#E2E8F0; line-height:1.5;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.08);">
                <strong style="color:#FDE68A; font-size:12px;">📖 Come esportare i contatti (Rubrica / CSV / Telegram)</strong>
                <button type="button" onclick="toggleExportContactsGuide(false)" style="background:none; border:none; color:#94A3B8; font-weight:800; cursor:pointer; font-size:13px;">✕</button>
              </div>
              <div style="display:flex; flex-direction:column; gap:7px;">
                <div>
                  <strong style="color:#38BDF8;">📱 iPhone (File .vcf):</strong><br>
                  Apri <em>Contatti</em> → tocca <strong>Elenchi</strong> (in alto a sinistra) → tieni premuto su <strong>Tutti i contatti</strong> (o una lista es. <em>Dipendenti</em>) → <strong>Esporta</strong> → <strong>Salva su File</strong> → poi clicca <em>📥 Importa (.vcf / .csv)</em> qui sopra.
                </div>
                <div>
                  <strong style="color:#34D399;">🤖 Android / Google Contatti (.vcf o .csv):</strong><br>
                  Da telefono: app <em>Contatti Google</em> → <strong>Correggi e gestisci</strong> → <strong>Esporta in file</strong> (salva <code>contacts.vcf</code>).<br>
                  Da PC: vai su <strong>contacts.google.com</strong> → <strong>Esporta</strong> → scegli <strong>vCard (.vcf)</strong> oppure <strong>Google CSV (.csv)</strong>.
                </div>
                <div>
                  <strong style="color:#7DD3FC;">✈️ Telegram Desktop (.json):</strong><br>
                  Su PC/Mac apri <em>Telegram Desktop</em> → <strong>Impostazioni → Avanzate → Esporta dati di Telegram</strong> → spunta <strong>solo "Lista contatti"</strong> → Formato: <strong>JSON leggibile</strong> → <strong>Esporta</strong> → importa il file <code>result.json</code>.
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding-top:6px; border-top:1px solid rgba(255,255,255,0.08);">
                  <span><strong style="color:#FBBF24;">📊 Excel / CSV:</strong> colonne <code>Nome,Telefono,Username</code> (accetta sia <code>,</code> che <code>;</code>).</span>
                  <button type="button" onclick="scaricaModelloCsvContatti()"
                    style="background:rgba(52,211,153,0.18); border:1px solid rgba(52,211,153,0.45); color:#34D399; font-size:10.5px; font-weight:800; padding:4px 9px; border-radius:6px; cursor:pointer; white-space:nowrap;">
                    ⬇️ Scarica Modello .CSV
                  </button>
                </div>
              </div>
            </div>

            <!-- Mini-Form Aggiunta Rapida Contatto (nascosto di default) -->
            <div id="tgAddContactInlineForm" style="display:none; background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.3); border-radius:10px; padding:10px; margin-bottom:8px;">
              <div style="display:grid; grid-template-columns: 1fr 1fr; gap:6px; margin-bottom:6px;">
                <input type="text" id="tgNewContactName" placeholder="Nome (es. Mario Rossi)"
                  style="background:#0E261B; border:1px solid #1E4E38; border-radius:6px; padding:7px 9px; color:#F8FAFC; font-size:12px;">
                <input type="tel" id="tgNewContactPhone" placeholder="Telefono (+39 340...)"
                  style="background:#0E261B; border:1px solid #1E4E38; border-radius:6px; padding:7px 9px; color:#4ADE80; font-size:12px;">
              </div>
              <div style="display:grid; grid-template-columns: 1fr 1fr; gap:6px; margin-bottom:6px;">
                <input type="text" id="tgNewContactUser" placeholder="@username Telegram (opzionale)"
                  style="background:#0E261B; border:1px solid #1E4E38; border-radius:6px; padding:7px 9px; color:#38BDF8; font-size:12px;">
                <select id="tgNewContactRole" style="background:#0E261B; border:1px solid #1E4E38; border-radius:6px; padding:6px 8px; color:#F8FAFC; font-size:11.5px;">
                  ${roleKeys.map(k => `<option value="${k}" ${k === defaultRoleKey ? 'selected' : ''}>${BOT_ROLE_META[k].icon} ${BOT_ROLE_META[k].shortLabel}</option>`).join('')}
                </select>
              </div>
              <div style="display:flex; gap:6px; justify-content:flex-end;">
                <button type="button" onclick="toggleAddTelegramContactForm(false)"
                  style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); color:#CBD5E1; font-weight:700; font-size:11.5px; padding:6px 9px; border-radius:6px; cursor:pointer;">
                  Annulla
                </button>
                <button type="button" onclick="salvaNuovoContattoTelegram()"
                  style="background:#10B981; border:none; color:#042014; font-weight:850; font-size:11.5px; padding:6px 12px; border-radius:6px; cursor:pointer;">
                  Salva in Rubrica
                </button>
              </div>
            </div>

            <!-- Barra di ricerca contatti -->
            <div style="margin-bottom:8px;">
              <input type="text" id="tgPopupContactSearch" oninput="_refreshPopupContactsList()" placeholder="🔍 Cerca per nome..."
                style="width:100%; background:#06140D; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:7px 10px; color:#F8FAFC; font-size:12px; box-sizing:border-box;">
            </div>

            <div id="tgPopupContactsListContainer" style="display:flex; flex-direction:column; gap:6px; max-height:360px; overflow-y:auto; padding-right:2px;">
              ${_renderPopupContactsRows('')}
            </div>
          </div>
        </div>

        <!-- Colonna Destra: Invio Invito Personale su WhatsApp (con verifica numero) -->
        <div style="background:rgba(0,0,0,0.28); border:1px solid rgba(37,211,102,0.32); border-radius:12px; padding:16px;">
          <div style="font-size:11.5px; font-weight:800; color:#4ADE80; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:10px;">
            2. Invia Invito Personale via WhatsApp (Verifica Numero)
          </div>

          <div style="margin-bottom:10px;">
            <label style="font-size:12px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:600;">
              ${isLocked ? 'Canale di Destinazione (Sezione Attiva)' : 'Seleziona il Canale di Destinazione'}
            </label>
            ${isLocked ? `
              <div style="width:100%; background:#081A12; border:1px solid ${lockedCardCfg.border}; border-radius:8px; padding:9px 12px; color:#F8FAFC; font-size:13px; font-weight:800; box-sizing:border-box; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <span>${lockedMeta.icon} ${lockedMeta.label}</span>
                <span style="font-size:11.5px; color:${lockedCardCfg.accent}; font-family:monospace;">${defaultHandle ? '@' + _escapeAttrTg(defaultHandle) : 'da configurare'}</span>
              </div>
              <input type="hidden" id="tg_invite_role_select" value="${defaultRoleKey}">
            ` : `
              <select id="tg_invite_role_select" onchange="aggiornaAnteprimaInvitoTelegram()"
                style="width:100%; background:#0E261B; border:1px solid #1E4E38; border-radius:8px; padding:9px 12px; color:#F8FAFC; font-size:13px; font-weight:700;">
                ${roleKeys.map(k => {
                  const h = _getBotHandleForRole(k);
                  const meta = BOT_ROLE_META[k];
                  return `<option value="${k}" ${k === defaultRoleKey ? 'selected' : ''}>${meta.icon} ${meta.label}${h ? ` (@${_escapeAttrTg(h)})` : ' (da configurare)'}</option>`;
                }).join('')}
              </select>
            `}
          </div>

          <div id="tg_invite_campo_wrap" style="margin-bottom:10px; display:${defaultRoleKey === 'botCampo' ? 'block' : 'none'};">
            <label style="font-size:12px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:600;">
              Campo Specifico Assegnato (opzionale)
            </label>
            <select id="tg_invite_campo_select"
              style="width:100%; background:#0E261B; border:1px solid #1E4E38; border-radius:8px; padding:8px 11px; color:#F8FAFC; font-size:12.5px; font-weight:700;">
              <option value="">— Tutti i campi / Campo Generale —</option>
              ${(typeof farmFields !== 'undefined' && Array.isArray(farmFields) ? farmFields : []).map(ff => `<option value="${_escapeAttrTg(ff.name)}">🌱 ${_escapeAttrTg(ff.name)} (${_escapeAttrTg(ff.type || 'Campo')})</option>`).join('')}
            </select>
          </div>

          <div style="margin-bottom:10px;">
            <label style="font-size:11.5px; color:#CBD5E1; display:block; margin-bottom:4px; font-weight:600;">Collaboratore Selezionato (dalla rubrica contatti)</label>
            <input type="text" id="tg_wa_nome" readonly placeholder="Seleziona un collaboratore dalla rubrica a sinistra..."
              style="width:100%; background:#081A12; border:1px solid rgba(52,211,153,0.35); border-radius:8px; padding:9px 11px; color:#F8FAFC; font-size:13px; font-weight:800; box-sizing:border-box; cursor:default; outline:none;">
            <input type="hidden" id="tg_wa_telefono" value="">
            <input type="hidden" id="tg_wa_contact_id" value="">
            <input type="hidden" id="tg_wa_contact_source" value="">
          </div>

          <button type="button" id="tg_wa_send_btn" disabled onclick="generaEInviaInvitoWhatsAppDaForm()"
            style="width:100%; background:linear-gradient(135deg, #16A34A 0%, #22C55E 100%); border:1px solid #4ADE80; color:#042014; font-weight:900; font-size:13.5px; padding:12px 16px; border-radius:10px; cursor:not-allowed; opacity:0.42; filter:grayscale(0.65); display:inline-flex; align-items:center; justify-content:center; gap:8px; box-shadow:none; margin-bottom:8px; transition:all 0.2s ease;">
            <span>📲</span>
            <span>Invia su WhatsApp</span>
          </button>
          <div id="waDirectFeedbackBanner" style="display:none; margin-bottom:10px; padding:8px 10px; border-radius:8px; font-size:12px; font-weight:700; line-height:1.4;"></div>

          <div style="margin-bottom:10px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.08);">
            <label for="tg_invite_message_text" style="font-size:11.5px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:600;">
              Testo che accompagna il link di invito (il link personale viene allegato automaticamente)
            </label>
            <textarea id="tg_invite_message_text" rows="3"
              style="width:100%; background:#0E261B; border:1px solid #1E4E38; border-radius:8px; padding:8px 10px; color:#E2E8F0; font-size:12px; line-height:1.45; resize:vertical; box-sizing:border-box;">${_escapeAttrTg(defaultMsg)}</textarea>
          </div>

          <button type="button" onclick="salvaTestoInvitoInMemoria()"
            style="width:100%; background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.45); color:#7DD3FC; font-weight:800; font-size:12.5px; padding:9px 14px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:7px;">
            <span>💾</span>
            <span>Salva Testo Invito in Memoria</span>
          </button>
          <div style="font-size:11px; color:#94A3B8; margin-top:8px; line-height:1.45;">
            🔒 <strong>Verifica sicura via numero di telefono:</strong> quando il dipendente clicca il link ricevuto su WhatsApp, Telegram gli chiede 1 solo tocco sul pulsante <em>"Conferma il mio numero"</em> per collegare il suo account e bloccare estranei.
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  window._tgPopupEscHandler = (e) => {
    if (e.key === 'Escape') {
      if (document.getElementById('tgFloatingContactDropdown')) {
        _closeFloatingContactDropdown();
      } else {
        chiudiPopupInvitiTelegram();
      }
    }
  };
  document.addEventListener('keydown', window._tgPopupEscHandler);
  // Controlla subito lo stato della sessione WhatsApp QR Code dell'azienda
  aggiornaStatoWhatsAppBridge();
  _startTelegramActivationPolling(3000);
  syncTelegramActivationsLive({ isInitial: true, force: true });
}

function toggleAddTelegramContactForm(forceState) {
  const form = document.getElementById('tgAddContactInlineForm');
  if (!form) return;
  const shouldShow = (typeof forceState === 'boolean') ? forceState : (form.style.display === 'none');
  form.style.display = shouldShow ? 'block' : 'none';
  if (shouldShow) {
    const nameInput = document.getElementById('tgNewContactName');
    if (nameInput) nameInput.focus();
  }
}

function salvaNuovoContattoTelegram() {
  const nome = (document.getElementById('tgNewContactName')?.value || '').trim();
  const telefono = (document.getElementById('tgNewContactPhone')?.value || '').trim();
  const username = _cleanTgHandle(document.getElementById('tgNewContactUser')?.value || '');
  const roleKey = document.getElementById('tgNewContactRole')?.value || 'botCampo';

  if (!nome) {
    alert('Inserisci il nome del contatto.');
    return;
  }

  const tb = _ensureTelegramContactsStore();
  tb.extraContacts.unshift({
    id: 'tg_c_' + Date.now(),
    nome,
    username,
    telefono,
    roleKey,
    chatId: '',
    canaleRevocato: false,
    note: telefono ? 'Contatto Rubrica' : 'Contatto Telegram'
  });

  if (typeof saveHarvests === 'function') saveHarvests();
  toggleAddTelegramContactForm(false);
  const nEl = document.getElementById('tgNewContactName');
  const pEl = document.getElementById('tgNewContactPhone');
  const uEl = document.getElementById('tgNewContactUser');
  if (nEl) nEl.value = '';
  if (pEl) pEl.value = '';
  if (uEl) uEl.value = '';

  _refreshPopupContactsList();
  if (typeof showToast === 'function') {
    showToast(`Contatto "${nome}" aggiunto alla rubrica! Puoi invitarlo subito su WhatsApp.`);
  }
}

// ============================================================
// SUPERVISORI AUTORIZZATI & INVITO PERSONALE VIA WHATSAPP
// ============================================================

function _renderSupervisoriRows() {
  const tb = _ensureTelegramContactsStore();
  if (!Array.isArray(tb.supervisori)) tb.supervisori = [];
  if (tb.supervisori.length === 0) {
    return `<div style="font-size:11.5px; color:#94A3B8; padding:6px 8px; background:rgba(255,255,255,0.02); border-radius:6px;">Nessun supervisore aggiuntivo inserito (es. Ragioniere, Agronomo, Co-Titolare).</div>`;
  }
  return tb.supervisori.map(s => {
    const isLinked = !!(s.telegramChatId || s.chatId);
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; background:rgba(16,185,129,0.06); border:1px solid rgba(52,211,153,0.24); border-radius:7px; padding:6px 8px;">
        <div style="min-width:0; flex:1;">
          <div style="font-size:12px; font-weight:800; color:#F8FAFC;">
            👑 ${_escapeAttrTg(s.nome)} <span style="font-weight:600; color:#94A3B8; font-size:11px;">(${_escapeAttrTg(s.ruolo || 'Supervisore')})</span>
          </div>
          <div style="font-size:10.5px; color:#94A3B8;">
            ${s.telefono ? `📞 ${_escapeAttrTg(s.telefono)}` : ''}
            ${s.telegramUsername ? ` • @${_escapeAttrTg(s.telegramUsername)}` : ''}
            ${isLinked ? ' • <span style="color:#34D399; font-weight:700;">🟢 Attivo</span>' : ' • <span>⏳ Da attivare</span>'}
          </div>
        </div>
        <div style="display:flex; gap:4px; align-items:center;">
          ${!isLinked ? `<button type="button" onclick="attivaSupervisoreDirettoTelegram()" title="Apri il Bot Direzione su Telegram per attivare questo supervisore"
            style="background:rgba(14,165,233,0.2); border:1px solid rgba(56,189,248,0.5); color:#7DD3FC; font-size:10px; font-weight:800; padding:3px 7px; border-radius:5px; cursor:pointer; white-space:nowrap;">
            🤖 Apri Bot
          </button>` : ''}
          <button type="button" onclick="invitaContattoViaWhatsApp('${_escapeAttrTg(s.id)}','supervisori','${_escapeAttrTg(s.nome)}','${_escapeAttrTg(s.telefono || '')}','botTitolare','')"
            title="Seleziona per inviare l'invito supervisore via WhatsApp"
            style="background:rgba(37,211,102,0.2); border:1px solid rgba(37,211,102,0.5); color:#4ADE80; font-size:10px; font-weight:800; padding:3px 7px; border-radius:5px; cursor:pointer;">
            📲 WA
          </button>
          <button type="button" onclick="rimuoviSupervisore('${_escapeAttrTg(s.id)}')"
            style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.35); color:#FCA5A5; font-size:10px; font-weight:800; padding:3px 6px; border-radius:5px; cursor:pointer;">
            ✕
          </button>
        </div>
      </div>
    `;
  }).join('');
}

window._supSearchMatches = [];

function filtraContattiPerSupervisore() {
  const input = document.getElementById('tgSupContactSearch');
  const box = document.getElementById('tgSupContactResults');
  if (!input || !box) return;
  const q = (input.value || '').trim().toLowerCase();
  if (!q) {
    box.style.display = 'none';
    box.innerHTML = '';
    window._supSearchMatches = [];
    return;
  }
  const matches = _searchRubricaContactsByName(q, 8);
  window._supSearchMatches = matches;

  if (matches.length === 0) {
    box.style.display = 'block';
    box.innerHTML = `<div style="font-size:11px; color:#94A3B8; padding:5px 7px;">Nessun contatto trovato con "${_escapeAttrTg(input.value.trim())}". Puoi comunque inserirlo a mano qui sotto.</div>`;
    return;
  }

  box.style.display = 'block';
  box.innerHTML = matches.map((c, idx) => `
    <div onclick="selezionaContattoComeSupervisore(${idx})"
      style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 8px; border-radius:6px; cursor:pointer; font-size:11.5px; color:#F8FAFC; transition:background 0.15s;"
      onmouseenter="this.style.background='rgba(16,185,129,0.18)';"
      onmouseleave="this.style.background='transparent';">
      <div style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
        <strong>${_escapeAttrTg(c.nome)}</strong>
        ${c.telefono ? `<span style="color:#94A3B8; margin-left:6px; font-size:11px;">${_escapeAttrTg(c.telefono)}</span>` : ''}
        ${c.username ? `<span style="color:#34D399; margin-left:6px; font-size:11px;">@${_escapeAttrTg(c.username)}</span>` : ''}
      </div>
      <span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.18); border:1px solid rgba(52,211,153,0.45); padding:2px 7px; border-radius:5px; flex-shrink:0;">Seleziona</span>
    </div>
  `).join('');
}

function selezionaContattoComeSupervisore(idx) {
  const c = (window._supSearchMatches || [])[idx];
  if (!c) return;
  const nomeEl = document.getElementById('tgSupNome');
  const telEl = document.getElementById('tgSupTel');
  const userEl = document.getElementById('tgSupUser');
  const ruoloEl = document.getElementById('tgSupRuolo');
  const searchEl = document.getElementById('tgSupContactSearch');
  const box = document.getElementById('tgSupContactResults');

  if (nomeEl) nomeEl.value = c.nome || '';
  if (telEl) telEl.value = c.telefono || '';
  if (userEl) userEl.value = c.username ? '@' + _cleanTgHandle(c.username) : '';
  if (searchEl) searchEl.value = '';
  if (box) { box.style.display = 'none'; box.innerHTML = ''; }
  window._supSearchMatches = [];
  if (ruoloEl) ruoloEl.focus();
}

window.filtraContattiPerSupervisore = filtraContattiPerSupervisore;
window.selezionaContattoComeSupervisore = selezionaContattoComeSupervisore;

function toggleAddSupervisoreForm(force) {
  const el = document.getElementById('tgAddSupForm');
  if (!el) return;
  const show = (typeof force === 'boolean') ? force : (el.style.display === 'none');
  el.style.display = show ? 'block' : 'none';
  if (show) {
    setTimeout(() => document.getElementById('tgSupContactSearch')?.focus(), 30);
  } else {
    const sEl = document.getElementById('tgSupContactSearch');
    const bEl = document.getElementById('tgSupContactResults');
    if (sEl) sEl.value = '';
    if (bEl) { bEl.style.display = 'none'; bEl.innerHTML = ''; }
  }
}

async function salvaNuovoSupervisore() {
  _markTelegramLocalMutation();
  const rawNome = (document.getElementById('tgSupNome')?.value || '').trim();
  const ruolo = (document.getElementById('tgSupRuolo')?.value || '').trim() || 'Supervisore';
  const rawTel = (document.getElementById('tgSupTel')?.value || '').trim();
  const normalizedTel = rawTel ? (_normalizeDirectPhoneInput(rawTel) || rawTel) : '';
  const nome = rawNome || normalizedTel;
  const telefono = normalizedTel;
  const telegramUsername = _cleanTgHandle(document.getElementById('tgSupUser')?.value || '');
  if (!nome) { alert('Inserisci almeno il nome o il numero di telefono del supervisore.'); return; }

  const tb = _ensureTelegramContactsStore();
  if (!Array.isArray(tb.supervisori)) tb.supervisori = [];
  _clearChannelRevocation(tb, 'botTitolare', { nome, telefono, username: telegramUsername });

  tb.supervisori.push({
    id: 'sup_' + Date.now(),
    nome,
    ruolo,
    reparto: 'supervisore',
    telefono,
    telegramUsername,
    telegramChatId: '',
    chatId: '',
    attivo: true,
    isSupervisor: true
  });

  try {
    await fetch('/api/telegram/supervisori', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supervisori: tb.supervisori })
    });
  } catch (e) {}
  if (typeof saveHarvests === 'function') saveHarvests();

  ['tgSupNome', 'tgSupRuolo', 'tgSupTel', 'tgSupUser', 'tgSupContactSearch'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const resBox = document.getElementById('tgSupContactResults');
  if (resBox) { resBox.style.display = 'none'; resBox.innerHTML = ''; }
  toggleAddSupervisoreForm(false);
  const cont = document.getElementById('tgSupervisoriListContainer');
  if (cont) cont.innerHTML = _renderSupervisoriRows();
  if (typeof showToast === 'function') showToast(`Supervisore "${nome}" aggiunto (⏳ Da attivare)!`);
}

async function rimuoviSupervisore(supId) {
  const tb = _ensureTelegramContactsStore();
  if (!Array.isArray(tb.supervisori)) return;
  const target = tb.supervisori.find(s => String(s.id) === String(supId));
  if (!target) return;
  if (!confirm(`Rimuovere "${target.nome}" dai Supervisori?\n\nVerrà eliminato subito dalla lista e non riceverà più notifiche dal canale Direzione finché non verrà riaggiunto e riattivato.`)) return;

  _markTelegramLocalMutation();
  const targetChat = String(target.telegramChatId || target.chatId || '').trim();
  const targetUser = _cleanTgHandle(target.telegramUsername || target.username || '').toLowerCase();
  tb.supervisori = tb.supervisori.filter(s => String(s.id) !== String(supId));
  if (targetChat && tb.botTitolare && String(tb.botTitolare.chatId || '').trim() === targetChat) {
    tb.botTitolare.chatId = '';
  }
  if (targetChat && tb.botCentrale && String(tb.botCentrale.chatId || '').trim() === targetChat) {
    tb.botCentrale.chatId = '';
  }
  if (targetUser && _cleanTgHandle(tb.ownerTelegram || '').toLowerCase() === targetUser) {
    tb.ownerTelegram = '';
  }
  _recordChannelRevocation(tb, 'botTitolare', target);

  let supResData = null;
  try {
    const supRes = await fetch('/api/telegram/supervisori', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supervisori: tb.supervisori })
    });
    if (supRes && supRes.ok) {
      supResData = await supRes.json();
    }
  } catch (e) {}
  _markTelegramLocalMutation();
  if (typeof saveHarvests === 'function') saveHarvests();
  const cont = document.getElementById('tgSupervisoriListContainer');
  if (cont) cont.innerHTML = _renderSupervisoriRows();
  _refreshTelegramRoleCardBadges();
  const notifiedCount = Array.isArray(supResData?.notifiedRemoved) ? supResData.notifiedRemoved.length : 0;
  if (typeof showToast === 'function') showToast(`🗑️ Supervisore "${target.nome}" rimosso.${notifiedCount > 0 ? ' (avviso inviato su Telegram)' : ''}`);
}

window._waBridgeConnected = false;
window._waStatusPollTimer = null;

function _stopWaStatusPolling() {
  if (window._waStatusPollTimer) {
    clearInterval(window._waStatusPollTimer);
    window._waStatusPollTimer = null;
  }
}

function _startWaStatusPolling() {
  _stopWaStatusPolling();
  window._waStatusPollTimer = setInterval(() => {
    if (!document.getElementById('waConnectQrModal') && !document.getElementById('telegramInvitesPopupModal')) {
      _stopWaStatusPolling();
      return;
    }
    aggiornaStatoWhatsAppBridge(true);
  }, 2500);
}

function _setWaDirectFeedback(html, variant = 'info') {
  const el = document.getElementById('waDirectFeedbackBanner');
  if (!el) return;
  if (!html) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  const palette = {
    success: 'background:rgba(16,185,129,0.18); border:1px solid rgba(52,211,153,0.5); color:#A7F3D0;',
    error: 'background:rgba(239,68,68,0.16); border:1px solid rgba(248,113,113,0.45); color:#FECACA;',
    info: 'background:rgba(56,189,248,0.14); border:1px solid rgba(56,189,248,0.38); color:#BAE6FD;',
  };
  el.style.cssText = `display:block; margin-bottom:10px; padding:8px 10px; border-radius:8px; font-size:12px; font-weight:700; line-height:1.4; ${palette[variant] || palette.info}`;
  el.innerHTML = html;
}

function _hasValidSelectedWaContact() {
  const nome = (document.getElementById('tg_wa_nome')?.value || '').trim();
  const telDigits = (document.getElementById('tg_wa_telefono')?.value || '').replace(/\D/g, '');
  return Boolean(nome && telDigits.length >= 7);
}

function _syncWaSendButtonState(isSending = false) {
  const btn = document.getElementById('tg_wa_send_btn');
  if (!btn) return;
  if (isSending) {
    btn.disabled = true;
    btn.style.opacity = '0.7';
    btn.style.cursor = 'wait';
    btn.style.filter = 'none';
    btn.style.boxShadow = 'none';
    btn.textContent = window._waBridgeConnected ? 'Invio diretto su WhatsApp in corso...' : 'Generazione link monouso...';
    return;
  }
  const valid = _hasValidSelectedWaContact();
  btn.disabled = !valid;
  btn.innerHTML = window._waBridgeConnected
    ? '<span>⚡</span><span>Invia su WhatsApp</span>'
    : '<span>📲</span><span>Invia su WhatsApp</span>';
  if (valid) {
    btn.style.opacity = '1';
    btn.style.cursor = 'pointer';
    btn.style.filter = 'none';
    btn.style.boxShadow = '0 4px 14px rgba(34,197,94,0.35)';
  } else {
    btn.style.opacity = '0.42';
    btn.style.cursor = 'not-allowed';
    btn.style.filter = 'grayscale(0.65)';
    btn.style.boxShadow = 'none';
  }
}

function _resolveWaConnectedLabel(data) {
  const rawPhone = String(data?.phone || '').trim();
  if (!rawPhone) return '';
  const tb = _ensureTelegramContactsStore();
  const candidates = [
    ...(Array.isArray(tb.extraContacts) ? tb.extraContacts : []),
    ..._getPersonaleForInvites(),
    ...(Array.isArray(tb.supervisori) ? tb.supervisori : [])
  ];
  const match = candidates.find(c => {
    if (!c || !c.nome) return false;
    const nome = String(c.nome).trim();
    if (!nome || !/[a-zA-ZÀ-ÿ]/.test(nome)) return false;
    return _phonesMatchTg(c.telefono || c.phone, rawPhone);
  });
  if (match && match.nome) {
    return String(match.nome).trim();
  }
  return rawPhone.startsWith('+') ? rawPhone : `+${rawPhone}`;
}

function _updateTopWaConnectButton(data) {
  window._lastWaBridgeData = data || window._lastWaBridgeData;
  const btn = document.getElementById('btnOpenWaConnectPopup');
  const lbl = document.getElementById('btnOpenWaConnectLabel');
  if (!btn || !lbl) return;
  const connected = Boolean(data?.connected || data?.status === 'connected');
  if (connected) {
    const displayLabel = _resolveWaConnectedLabel(data);
    lbl.textContent = displayLabel ? `WhatsApp Collegato (${displayLabel})` : 'WhatsApp Collegato';
    btn.style.background = 'rgba(16,185,129,0.22)';
    btn.style.borderColor = 'rgba(52,211,153,0.6)';
    btn.style.color = '#6EE7B7';
    btn.style.boxShadow = 'none';
  } else {
    lbl.textContent = 'Collega WhatsApp';
    btn.style.background = 'linear-gradient(135deg, #22C55E 0%, #16A34A 100%)';
    btn.style.borderColor = '#4ADE80';
    btn.style.color = '#042014';
    btn.style.boxShadow = '0 4px 14px rgba(34,197,94,0.32)';
  }
}

function _renderWaBridgeState(data, wasConnectedBefore) {
  const st = data?.status || 'disconnected';
  const connected = Boolean(data?.connected || st === 'connected');
  window._waBridgeConnected = connected;

  if (connected && Array.isArray(data.supervisori)) {
    const tbStore = _ensureTelegramContactsStore();
    tbStore.supervisori = data.supervisori;
    const supCont = document.getElementById('tgSupervisoriListContainer');
    if (supCont) supCont.innerHTML = _renderSupervisoriRows();
  }

  _updateTopWaConnectButton(data);

  if (!window._waSendingInvite) {
    _syncWaSendButtonState(false);
  }

  const badge = document.getElementById('waBridgeStatusBadge');
  const btns = document.getElementById('waBridgeActionBtns');
  const panel = document.getElementById('waQrImagePanel');
  if (!badge || !btns || !panel) return;

  if (connected) {
    _stopWaStatusPolling();
    const displayLabel = _resolveWaConnectedLabel(data) || 'Attivo';
    badge.style.color = '#4ADE80';
    badge.innerHTML = `🟢 WhatsApp Collegato (${_escapeAttrTg(displayLabel)})`;
    btns.innerHTML = `
      <button type="button" onclick="disconnettiWhatsAppQR()"
        style="background:rgba(239,68,68,0.14); border:1px solid rgba(248,113,113,0.42); color:#FCA5A5; font-weight:800; font-size:11px; padding:4px 9px; border-radius:7px; cursor:pointer; white-space:nowrap;">
        🔌 Scollega
      </button>
    `;
    panel.style.display = 'none';
    panel.innerHTML = '';
    if (Array.isArray(data.supervisori)) {
      const tbStore = _ensureTelegramContactsStore();
      tbStore.supervisori = data.supervisori;
      const supCont = document.getElementById('tgSupervisoriListContainer');
      if (supCont) supCont.innerHTML = _renderSupervisoriRows();
    }
    if (wasConnectedBefore === false && typeof showToast === 'function') {
      showToast(`✅ WhatsApp collegato (${phoneDisplay}) e aggiunto automaticamente ai Supervisori!`);
    }
    return;
  }

  if (st === 'qr' && data.qrDataUrl) {
    badge.style.color = '#FDE68A';
    badge.innerHTML = '📷 Inquadra il QR Code dal tuo WhatsApp';
    btns.innerHTML = `
      <button type="button" onclick="avviaCollegamentoWhatsAppQR(true)"
        style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.45); color:#7DD3FC; font-weight:800; font-size:11px; padding:4px 9px; border-radius:7px; cursor:pointer; white-space:nowrap;">
        🔄 Nuovo QR
      </button>
      <button type="button" onclick="disconnettiWhatsAppQR(true)"
        style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); color:#CBD5E1; font-weight:700; font-size:11px; padding:4px 8px; border-radius:7px; cursor:pointer;">
        ✕
      </button>
    `;
    panel.style.display = 'block';
    panel.innerHTML = `
      <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
        <div style="background:#FFFFFF; padding:8px; border-radius:10px; flex-shrink:0; box-shadow:0 4px 14px rgba(0,0,0,0.35);">
          <img src="${data.qrDataUrl}" alt="QR Code WhatsApp" style="width:176px; height:176px; display:block;">
        </div>
        <div style="flex:1; min-width:170px; font-size:11.5px; color:#E2E8F0; line-height:1.5;">
          <div style="font-weight:800; color:#4ADE80; margin-bottom:4px;">Collega in 10 secondi:</div>
          <ol style="margin:0 0 6px 16px; padding:0;">
            <li>Apri <strong>WhatsApp</strong> sullo smartphone</li>
            <li>Vai su <strong>Dispositivi collegati</strong></li>
            <li>Tocca <strong>Collega un dispositivo</strong> e inquadra il QR</li>
          </ol>
          <div style="font-size:10.5px; color:#94A3B8;">In attesa di scansione... (si collega automaticamente)</div>
        </div>
      </div>
    `;
    _startWaStatusPolling();
    return;
  }

  if (st === 'connecting') {
    badge.style.color = '#7DD3FC';
    badge.innerHTML = '🔄 Connessione WhatsApp in corso...';
    btns.innerHTML = `
      <button type="button" onclick="disconnettiWhatsAppQR(true)"
        style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.2); color:#CBD5E1; font-weight:700; font-size:11px; padding:4px 8px; border-radius:7px; cursor:pointer;">
        Annulla
      </button>
    `;
    panel.style.display = 'block';
    panel.innerHTML = `<div style="font-size:11.5px; color:#94A3B8;">⏳ Generazione QR Code / sincronizzazione WhatsApp in corso...</div>`;
    _startWaStatusPolling();
    return;
  }

  // Disconnected o unavailable
  _stopWaStatusPolling();
  badge.style.color = st === 'unavailable' ? '#FCA5A5' : '#CBD5E1';
  badge.innerHTML = st === 'unavailable'
    ? '⚠️ Servizio WhatsApp Diretto in avvio'
    : '⚪ WhatsApp Diretto: Non collegato';
  btns.innerHTML = `
    <button type="button" onclick="avviaCollegamentoWhatsAppQR(false)"
      style="background:rgba(37,211,102,0.2); border:1px solid rgba(74,222,128,0.5); color:#86EFAC; font-weight:800; font-size:11.5px; padding:5px 10px; border-radius:7px; cursor:pointer; white-space:nowrap;">
      📷 Collega WhatsApp (QR)
    </button>
  `;
  if (data?.error) {
    panel.style.display = 'block';
    panel.innerHTML = `<div style="font-size:11px; color:#FCA5A5;">${_escapeAttrTg(data.error)}</div>`;
  } else {
    panel.style.display = 'none';
    panel.innerHTML = '';
  }
}

async function aggiornaStatoWhatsAppBridge(silent = false) {
  const prevConnected = window._waBridgeConnected;
  try {
    const res = await fetch('/api/whatsapp/status');
    const data = await res.json();
    _renderWaBridgeState(data, silent ? prevConnected : undefined);
  } catch (err) {
    if (!silent) {
      _renderWaBridgeState({ status: 'unavailable', connected: false, error: 'Impossibile verificare lo stato WhatsApp.' });
    }
  }
}

async function avviaCollegamentoWhatsAppQR(forceNew = false) {
  _renderWaBridgeState({ status: 'connecting', connected: false });
  try {
    const res = await fetch('/api/whatsapp/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceNew: !!forceNew })
    });
    const data = await res.json();
    if (!res.ok) {
      _renderWaBridgeState({ status: 'disconnected', connected: false, error: data.detail || data.error || 'Errore avvio QR WhatsApp' });
      return;
    }
    _renderWaBridgeState(data, false);
  } catch (err) {
    _renderWaBridgeState({ status: 'disconnected', connected: false, error: 'Errore di rete: ' + err.message });
  }
}

async function disconnettiWhatsAppQR(skipConfirm = false) {
  if (!skipConfirm && !confirm('Vuoi scollegare WhatsApp dalla dashboard? Dovrai riscansionare il QR Code per inviare inviti diretti.')) {
    return;
  }
  _stopWaStatusPolling();
  try {
    const res = await fetch('/api/whatsapp/disconnect', { method: 'POST' });
    const data = await res.json();
    _renderWaBridgeState(data || { status: 'disconnected', connected: false });
    if (!skipConfirm && typeof showToast === 'function') {
      showToast('WhatsApp scollegato dalla dashboard.');
    }
  } catch (err) {
    _renderWaBridgeState({ status: 'disconnected', connected: false, error: 'Errore disconnessione: ' + err.message });
  }
}

window.aggiornaStatoWhatsAppBridge = aggiornaStatoWhatsAppBridge;
window.avviaCollegamentoWhatsAppQR = avviaCollegamentoWhatsAppQR;
window.disconnettiWhatsAppQR = disconnettiWhatsAppQR;

async function _eseguiInvitoWhatsApp(payload) {
  _markTelegramLocalMutation();
  _setWaDirectFeedback('', 'info');
  try {
    const res = await fetch('/api/telegram/genera-invito-whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, sendDirect: true })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert('⚠️ ' + (data.detail || data.error || 'Impossibile generare invito WhatsApp'));
      return;
    }

    if (data.sentDirectly) {
      _setWaDirectFeedback(
        `✅ <strong>Invito inviato direttamente su WhatsApp</strong> a <strong>${_escapeAttrTg(payload.nome)}</strong>!`,
        'success'
      );
      if (typeof showToast === 'function') {
        showToast(`✅ Invito WhatsApp inviato direttamente a ${payload.nome}!`);
      }
      return;
    }

    if (data.waConnected && data.directError) {
      _setWaDirectFeedback(
        `⚠️ Invio diretto non riuscito: ${_escapeAttrTg(data.directError)} — Link monouso comunque generato qui sotto.`,
        'error'
      );
      if (typeof showToast === 'function') {
        showToast('⚠️ Invio diretto fallito: controlla il numero WhatsApp');
      }
      return;
    }

    // Fallback se WhatsApp non è ancora collegato via QR Code (o manca il numero di telefono)
    _copyTextToClipboard(data.messageText, `Link monouso creato! Apro WhatsApp per ${payload.nome}...`);
    if (!data.waConnected) {
      _setWaDirectFeedback(
        `💡 Link creato e aperto su WhatsApp. Collega <strong>WhatsApp con QR Code</strong> qui sopra per inviare direttamente dalla dashboard senza aprire WhatsApp Web.`,
        'info'
      );
    }
    window.open(data.whatsappUrl, '_blank', 'noopener,noreferrer');
  } catch (err) {
    alert('❌ Errore di rete durante la generazione dell\'invito: ' + err.message);
  }
}

async function generaEInviaInvitoWhatsAppDaForm() {
  const nome = (document.getElementById('tg_wa_nome')?.value || '').trim();
  const telefono = (document.getElementById('tg_wa_telefono')?.value || '').trim();
  const contactId = (document.getElementById('tg_wa_contact_id')?.value || '').trim();
  const contactSource = (document.getElementById('tg_wa_contact_source')?.value || 'personale').trim();
  const roleKey = document.getElementById('tg_invite_role_select')?.value || 'botCampo';
  const campoAssegnato = roleKey === 'botCampo' ? (document.getElementById('tg_invite_campo_select')?.value || '') : '';
  const customText = (document.getElementById('tg_invite_message_text')?.value || '').trim();
  if (!_hasValidSelectedWaContact()) {
    _syncWaSendButtonState(false);
    return;
  }
  window._waSendingInvite = true;
  _syncWaSendButtonState(true);
  try {
    await _eseguiInvitoWhatsApp({ contactId, contactSource, nome, telefono, roleKey, campoAssegnato, customText });
  } finally {
    window._waSendingInvite = false;
    _syncWaSendButtonState(false);
  }
}

function invitaContattoViaWhatsApp(contactId, contactSource, nome, telefono, roleKey, campoHint) {
  window._selectedWaContactId = contactId || '';
  const nIn = document.getElementById('tg_wa_nome');
  const tIn = document.getElementById('tg_wa_telefono');
  const idIn = document.getElementById('tg_wa_contact_id');
  const srcIn = document.getElementById('tg_wa_contact_source');
  if (nIn) nIn.value = nome || '';
  if (tIn) tIn.value = telefono || '';
  if (idIn) idIn.value = contactId || '';
  if (srcIn) srcIn.value = contactSource || 'personale';

  if (!window._lockedInviteRoleKey && roleKey && BOT_ROLE_META[roleKey]) {
    const roleSel = document.getElementById('tg_invite_role_select');
    if (roleSel && (contactSource === 'supervisori' || !roleSel.value)) {
      roleSel.value = roleKey;
      aggiornaAnteprimaInvitoTelegram();
    }
  }
  if (campoHint && campoHint.toLowerCase().includes('campo')) {
    const campoSel = document.getElementById('tg_invite_campo_select');
    const cleanCampo = campoHint.split('•')[0].trim();
    if (campoSel && Array.from(campoSel.options).some(o => o.value === cleanCampo)) {
      campoSel.value = cleanCampo;
    }
  }

  _refreshPopupContactsList();
  _syncWaSendButtonState(false);
  if (!_hasValidSelectedWaContact()) {
    _setWaDirectFeedback(
      `⚠️ <strong>${_escapeAttrTg(nome || 'Questo contatto')}</strong> non ha un numero di telefono valido in rubrica: seleziona un contatto con numero per attivare l'invio su WhatsApp.`,
      'error'
    );
  } else {
    _setWaDirectFeedback(
      `👤 Collaboratore selezionato: <strong>${_escapeAttrTg(nome || '')}</strong>. Scegli il canale e clicca su <strong>Invia su WhatsApp</strong> per spedire l'invito.`,
      'info'
    );
  }
}

function attivaSupervisoreDirettoTelegram() {
  const url = _getBotInviteUrl('botTitolare', 'attiva');
  if (!url) {
    alert('Configura prima il canale 4. Canale Titolare & Direzione (username e token da @BotFather) nella schermata dei 4 canali.');
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  if (typeof showToast === 'function') {
    showToast('Apro il Bot Titolare su Telegram: premi AVVIA e conferma il tuo numero per attivarti subito!');
  }
}
window.attivaSupervisoreDirettoTelegram = attivaSupervisoreDirettoTelegram;

window.toggleAddSupervisoreForm = toggleAddSupervisoreForm;
window.salvaNuovoSupervisore = salvaNuovoSupervisore;
window.rimuoviSupervisore = rimuoviSupervisore;
window.generaEInviaInvitoWhatsAppDaForm = generaEInviaInvitoWhatsAppDaForm;
window.invitaContattoViaWhatsApp = invitaContattoViaWhatsApp;
window.invitaOperatoreWhatsApp = async function(personObj) {
  if (!personObj) return;
  const rep = (personObj.reparto || 'campo').toLowerCase();
  const roleKey = rep === 'magazzino'
    ? 'botMagazzino'
    : ((rep === 'ordini' || rep === 'commerciale' || rep === 'spedizioni')
      ? 'botCommerciale'
      : ((rep === 'direzione' || rep === 'titolare' || rep === 'supervisore') ? 'botTitolare' : 'botCampo'));
  await _eseguiInvitoWhatsApp({
    contactId: personObj.id || '',
    contactSource: 'personale',
    nome: personObj.nome || 'Collaboratore',
    telefono: personObj.telefono || '',
    roleKey,
    reparto: rep,
    ruolo: personObj.ruolo || '',
    campoAssegnato: personObj.campoAssegnato || personObj.assegnazione || ''
  });
};

function toggleExportContactsGuide(force) {
  const el = document.getElementById('tgExportContactsGuideBox');
  if (!el) return;
  const show = (typeof force === 'boolean') ? force : (el.style.display === 'none');
  el.style.display = show ? 'block' : 'none';
}

function scaricaModelloCsvContatti() {
  const csv = [
    'Nome,Telefono,Username',
    'Mario Rossi,+39 340 1234567,',
    'Luigi Bianchi,+39 338 9876543,luigi_magazzino',
    'Anna Verdi,+39 349 5554433,'
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'modello_rubrica_aigrario.csv';
  a.click();
  URL.revokeObjectURL(a.href);
  if (typeof showToast === 'function') showToast('Modello CSV scaricato! Compilalo con Excel e importalo qui.');
}

window.toggleExportContactsGuide = toggleExportContactsGuide;
window.scaricaModelloCsvContatti = scaricaModelloCsvContatti;

function importaContattiDaFileTelegram(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const content = String(e.target.result || '');
      const imported = [];
      const ext = (file.name.split('.').pop() || '').toLowerCase();

      if (ext === 'json') {
        const parsed = JSON.parse(content);
        const list = Array.isArray(parsed)
          ? parsed
          : (Array.isArray(parsed?.contacts?.list) ? parsed.contacts.list : (Array.isArray(parsed?.contacts) ? parsed.contacts : []));
        list.forEach(item => {
          const nome = [item.first_name || item.firstName || item.nome || '', item.last_name || item.lastName || item.cognome || ''].join(' ').trim();
          const username = _cleanTgHandle(item.username || item.telegramUsername || '');
          const telefono = String(item.phone_number || item.phone || item.telefono || '').trim();
          if (nome || username || telefono) {
            imported.push({ nome: nome || ('@' + username) || telefono, username, telefono });
          }
        });
      } else if (ext === 'vcf') {
        const cards = content.split(/BEGIN:VCARD/i);
        cards.forEach(card => {
          if (!card.trim()) return;
          const fnMatch = card.match(/FN[^:]*:([^\r\n]+)/i);
          const telMatch = card.match(/TEL[^:]*:([^\r\n]+)/i);
          const nome = fnMatch ? fnMatch[1].trim() : '';
          const telefono = telMatch ? telMatch[1].trim() : '';
          if (nome || telefono) {
            imported.push({ nome: nome || telefono, username: '', telefono });
          }
        });
      } else {
        // CSV intelligente: supporta Google Contatti CSV, Excel italiano (;) e formati Nome,Telefono[,Username] o Nome,Username,Telefono
        const lines = content.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (lines.length > 0) {
          const delim = (lines[0].split(';').length > lines[0].split(',').length) ? ';' : ',';
          const parseCsvRow = (rowStr) => {
            const out = [];
            let cur = '', inQ = false;
            for (let i = 0; i < rowStr.length; i++) {
              const ch = rowStr[i];
              if (ch === '"') { inQ = !inQ; continue; }
              if (ch === delim && !inQ) { out.push(cur.trim()); cur = ''; continue; }
              cur += ch;
            }
            out.push(cur.trim());
            return out;
          };

          const firstCols = parseCsvRow(lines[0]).map(h => h.toLowerCase());
          const hasHeader = firstCols.some(h => /nome|name|cognome|telefono|phone|cellulare|username|telegram/.test(h));
          let idxNome = -1, idxCognome = -1, idxTel = -1, idxUser = -1;
          if (hasHeader) {
            idxNome = firstCols.findIndex(h => /^(nome|name|first name|given name|full name)$/.test(h) || h.includes('first name') || h === 'nome');
            idxCognome = firstCols.findIndex(h => /^(cognome|last name|family name)$/.test(h) || h.includes('last name'));
            idxTel = firstCols.findIndex(h => h.includes('phone') || h.includes('telef') || h.includes('cell') || h.includes('mobile'));
            idxUser = firstCols.findIndex(h => h.includes('user') || h.includes('telegram'));
          }

          const startIdx = hasHeader ? 1 : 0;
          for (let i = startIdx; i < lines.length; i++) {
            const parts = parseCsvRow(lines[i]);
            let nome = '', telefono = '', username = '';
            if (hasHeader) {
              const n1 = idxNome >= 0 ? (parts[idxNome] || '') : (parts[0] || '');
              const n2 = idxCognome >= 0 ? (parts[idxCognome] || '') : '';
              nome = [n1, n2].filter(Boolean).join(' ').trim();
              telefono = idxTel >= 0 ? (parts[idxTel] || '').split(':::')[0].trim() : '';
              username = idxUser >= 0 ? _cleanTgHandle(parts[idxUser] || '') : '';
            } else {
              nome = parts[0] || '';
              const c1 = parts[1] || '';
              const c2 = parts[2] || '';
              const looksLikePhone = (s) => (s.replace(/\D/g, '').length >= 7 && !s.startsWith('@'));
              if (looksLikePhone(c1)) {
                telefono = c1;
                username = _cleanTgHandle(c2);
              } else {
                username = _cleanTgHandle(c1);
                telefono = c2;
              }
            }
            if (nome || username || telefono) {
              imported.push({ nome: nome || ('@' + username) || telefono, username, telefono });
            }
          }
        }
      }

      if (imported.length === 0) {
        alert('Nessun contatto riconosciuto nel file selezionato. Verifica che sia un export contatti di Telegram (.json) oppure un file .vcf / .csv.');
        return;
      }

      const tb = _ensureTelegramContactsStore();
      const existingAll = _getAllUnifiedTelegramContacts();
      const existingKeys = new Set(existingAll.map(c => (c.username ? 'u:' + c.username.toLowerCase() : 'n:' + c.nome.toLowerCase())));
      let addedCount = 0;

      imported.forEach((c, i) => {
        const key = c.username ? 'u:' + c.username.toLowerCase() : 'n:' + c.nome.toLowerCase();
        if (existingKeys.has(key)) return;
        existingKeys.add(key);
        tb.extraContacts.push({
          id: 'tg_imp_' + Date.now() + '_' + i,
          nome: c.nome,
          username: c.username,
          telefono: c.telefono,
          roleKey: 'botCampo',
          chatId: '',
          canaleRevocato: false,
          note: 'Importato da Telegram'
        });
        addedCount++;
      });

      if (typeof saveHarvests === 'function') saveHarvests();
      _refreshPopupContactsList();
      if (window._lastWaBridgeData) _updateTopWaConnectButton(window._lastWaBridgeData);
      if (typeof showToast === 'function') {
        showToast(`Importati ${addedCount} nuovi contatti nella rubrica Telegram!`);
      }
    } catch (err) {
      alert('Errore nella lettura del file contatti: ' + err.message);
    } finally {
      if (event.target) event.target.value = '';
    }
  };
  reader.readAsText(file, 'utf-8');
}

function _persistPersonaleAfterChannelChange() {
  if (Array.isArray(window.personale)) {
    try {
      localStorage.setItem('agri_personale', JSON.stringify(window.personale));
    } catch (e) {}
  }
  if (typeof saveHarvests === 'function') {
    saveHarvests();
  }
  if (typeof renderFieldSimulatorSection === 'function') {
    const page = document.getElementById('sector-simulatore-campo');
    if (page && page.classList.contains('active')) renderFieldSimulatorSection();
  }
  if (typeof renderPersonaleSetupSection === 'function') {
    const sub = document.getElementById('setupSub_personale');
    if (sub && sub.style.display !== 'none') renderPersonaleSetupSection();
  }
}

async function rimuoviContattoDalCanale(source, contactId, roleKey) {
  const roleMeta = BOT_ROLE_META[roleKey] || BOT_ROLE_META.botCampo;
  const tb = _ensureTelegramContactsStore();
  let targetName = 'questo contatto';

  let notifiedCount = 0;
  if (source === 'personale') {
    const list = (typeof getPersonaleList === 'function') ? getPersonaleList() : _getPersonaleForInvites();
    const p = list.find(x => String(x.id) === String(contactId));
    if (!p) return;
    targetName = p.nome || targetName;
    const targetUser = _cleanTgHandle(p.telegramUsername || p.username || '');

    if (!confirm(`Vuoi rimuovere ${targetName}${targetUser ? ' (@' + targetUser + ')' : ''} dal ${roleMeta.shortLabel}?\n\nVerrà eliminato subito dalla lista e non potrà più usare questo canale finché non verrà riaggiunto e riattivato.`)) {
      return;
    }

    const remaining = list.filter(x => String(x.id) !== String(contactId));
    _recordChannelRevocation(tb, roleKey, p);
    const resData = await _syncPersonaleListToServer(remaining);
    notifiedCount = Array.isArray(resData?.notifiedRemoved) ? resData.notifiedRemoved.length : 0;
  } else {
    const c = tb.extraContacts.find(x => String(x.id) === String(contactId));
    if (!c) return;
    targetName = c.nome || targetName;
    const targetUser = _cleanTgHandle(c.username || '');

    if (!confirm(`Vuoi rimuovere ${targetName}${targetUser ? ' (@' + targetUser + ')' : ''} dal ${roleMeta.shortLabel}?`)) {
      return;
    }

    c.chatId = '';
    c.telegramChatId = '';
    _recordChannelRevocation(tb, roleKey, c);
    _persistPersonaleAfterChannelChange();
  }

  _refreshPopupContactsList();
  _refreshTelegramRoleCardBadges();

  if (typeof showToast === 'function') {
    showToast(`🗑️ ${targetName} rimosso dal ${roleMeta.shortLabel}.${notifiedCount > 0 ? ' (avviso inviato su Telegram)' : ''}`);
  }
}

function riabilitaContattoNelCanale(source, contactId, roleKey) {
  const roleMeta = BOT_ROLE_META[roleKey] || BOT_ROLE_META.botCampo;
  const tb = _ensureTelegramContactsStore();
  let targetName = 'Contatto';

  if (source === 'personale') {
    const list = (typeof getPersonaleList === 'function') ? getPersonaleList() : _getPersonaleForInvites();
    const p = list.find(x => String(x.id) === String(contactId));
    if (!p) return;
    targetName = p.nome || targetName;
    p.canaleRevocato = false;
    if (!p.telegramChatId && p.previousTelegramChatId) {
      p.telegramChatId = p.previousTelegramChatId;
    }
    window.personale = list;
  } else {
    const c = tb.extraContacts.find(x => String(x.id) === String(contactId));
    if (!c) return;
    targetName = c.nome || targetName;
    c.canaleRevocato = false;
    if (!c.chatId && c.previousChatId) {
      c.chatId = c.previousChatId;
    }
  }

  tb.revokedContacts = tb.revokedContacts.filter(r => !(String(r.contactId) === String(contactId) && (!r.roleKey || r.roleKey === roleKey)));

  _persistPersonaleAfterChannelChange();
  _refreshPopupContactsList();

  if (typeof showToast === 'function') {
    showToast(`✅ ${targetName} riabilitato nel ${roleMeta.shortLabel}!`);
  }
}

function eliminaContattoExtraRubrica(contactId) {
  const tb = _ensureTelegramContactsStore();
  const c = tb.extraContacts.find(x => String(x.id) === String(contactId));
  if (!c) return;
  if (!confirm(`Eliminare "${c.nome}" dalla tua rubrica contatti Telegram?`)) return;
  tb.extraContacts = tb.extraContacts.filter(x => String(x.id) !== String(contactId));
  tb.revokedContacts = tb.revokedContacts.filter(r => String(r.contactId) !== String(contactId));
  if (typeof saveHarvests === 'function') saveHarvests();
  _refreshPopupContactsList();
  if (typeof showToast === 'function') {
    showToast(`Contatto "${c.nome}" eliminato dalla rubrica.`);
  }
}

function chiudiPopupInvitiTelegram() {
  _closeFloatingContactDropdown();
  _stopWaStatusPolling();
  window._lockedInviteRoleKey = '';
  const modal = document.getElementById('telegramInvitesPopupModal');
  if (modal) modal.remove();
  if (window._tgPopupEscHandler) {
    document.removeEventListener('keydown', window._tgPopupEscHandler);
    window._tgPopupEscHandler = null;
  }
  _refreshTelegramRoleCardBadges();
  if (document.getElementById('telegramSetupContainer')) {
    _startTelegramActivationPolling(6000);
  } else {
    _stopTelegramActivationPolling();
  }
}

function salvaAccountTelegramTitolare() {
  const input = document.getElementById('tg_owner_username');
  const cleanHandle = _cleanTgHandle(input ? input.value : '');
  if (input) input.value = cleanHandle;

  if (!window.telegramBots) window.telegramBots = {};
  window.telegramBots.ownerTelegram = cleanHandle;

  if (typeof saveHarvests === 'function') {
    saveHarvests();
  }

  const badge = document.getElementById('ownerTelegramStatusBadge');
  if (badge) {
    if (cleanHandle) {
      badge.textContent = `🟢 Collegato: @${cleanHandle}`;
      badge.style.background = 'rgba(52,211,153,0.18)';
      badge.style.color = '#34D399';
      badge.style.border = '1px solid rgba(52,211,153,0.4)';
    } else {
      badge.textContent = '✈️ Pronto per inviare inviti';
      badge.style.background = 'rgba(56,189,248,0.16)';
      badge.style.color = '#38BDF8';
      badge.style.border = '1px solid rgba(56,189,248,0.35)';
    }
  }

  const headerPill = document.getElementById('headerOwnerTgPill');
  if (headerPill) {
    if (cleanHandle) {
      headerPill.textContent = `@${cleanHandle}`;
      headerPill.style.display = 'inline-block';
      headerPill.style.cssText = 'font-size:10.5px; background:rgba(6,20,13,0.45); color:#A7F3D0; border:1px solid rgba(52,211,153,0.45); padding:2px 7px; border-radius:6px; font-weight:800;';
    } else {
      headerPill.style.display = 'none';
      headerPill.textContent = '';
    }
  }

  if (typeof showToast === 'function') {
    showToast(cleanHandle ? `Account Telegram @${cleanHandle} collegato!` : 'Account Telegram aggiornato.');
  }
}

function apriMioTelegram() {
  const input = document.getElementById('tg_owner_username');
  const handle = _cleanTgHandle(input ? input.value : (window.telegramBots?.ownerTelegram || ''));
  const url = handle ? `https://t.me/${handle}` : 'https://web.telegram.org/';
  window.open(url, '_blank', 'noopener,noreferrer');
}

function apriBotSuTelegramSelezionato() {
  const sel = document.getElementById('tg_invite_role_select');
  const roleKey = sel ? sel.value : 'botCampo';
  const url = _getBotInviteUrl(roleKey, 'attiva');
  if (!url) {
    alert(`Inserisci prima lo username del bot (${BOT_ROLE_META[roleKey]?.label || roleKey}) per aprirlo su Telegram.`);
    const nameInput = document.getElementById('tg_name_' + roleKey);
    if (nameInput) nameInput.focus();
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function _getInviteTextForRole(roleKey) {
  const tb = _ensureTelegramContactsStore();
  const saved = tb.customInviteTexts && typeof tb.customInviteTexts === 'object'
    ? (tb.customInviteTexts[roleKey] || '').trim()
    : '';
  if (saved) return saved;
  const meta = BOT_ROLE_META[roleKey] || BOT_ROLE_META.botCampo;
  const handle = _getBotHandleForRole(roleKey);
  const companyName = _getCompanyDisplayName();
  return meta.defaultInvite(companyName, handle ? '@' + handle : meta.shortLabel);
}

function salvaTestoInvitoInMemoria() {
  const sel = document.getElementById('tg_invite_role_select');
  const msgArea = document.getElementById('tg_invite_message_text');
  const roleKey = sel ? sel.value : 'botCampo';
  const text = (msgArea ? msgArea.value : '').trim();
  if (!text) {
    alert('Inserisci il testo che vuoi salvare per accompagnare il link di invito.');
    if (msgArea) msgArea.focus();
    return;
  }
  const tb = _ensureTelegramContactsStore();
  if (!tb.customInviteTexts || typeof tb.customInviteTexts !== 'object') {
    tb.customInviteTexts = {};
  }
  tb.customInviteTexts[roleKey] = text;
  if (typeof saveHarvests === 'function') {
    saveHarvests();
  }
  const label = BOT_ROLE_META[roleKey]?.shortLabel || roleKey;
  _setWaDirectFeedback(`💾 Testo di invito salvato in memoria per <strong>${_escapeAttrTg(label)}</strong>!`, 'success');
  if (typeof showToast === 'function') {
    showToast(`💾 Testo invito salvato per ${label}!`);
  }
}
window.salvaTestoInvitoInMemoria = salvaTestoInvitoInMemoria;

function aggiornaAnteprimaInvitoTelegram() {
  const sel = document.getElementById('tg_invite_role_select');
  const msgArea = document.getElementById('tg_invite_message_text');
  if (!sel) return;

  // Aggiorna le etichette del dropdown in base agli username digitati (se presente come <select>)
  if (sel.options) {
    Array.from(sel.options).forEach(opt => {
      const rk = opt.value;
      const meta = BOT_ROLE_META[rk];
      if (!meta) return;
      const h = _getBotHandleForRole(rk);
      opt.textContent = `${meta.icon} ${meta.label}${h ? ` (@${h})` : ' (da configurare)'}`;
    });
  }

  const roleKey = sel.value;
  const campoWrap = document.getElementById('tg_invite_campo_wrap');
  if (campoWrap) campoWrap.style.display = (roleKey === 'botCampo') ? 'block' : 'none';

  if (msgArea && BOT_ROLE_META[roleKey]) {
    msgArea.value = _getInviteTextForRole(roleKey);
  }
}

function apriSelettoreContattiTelegram() {
  const sel = document.getElementById('tg_invite_role_select');
  const roleKey = sel ? sel.value : 'botCampo';
  const msgArea = document.getElementById('tg_invite_message_text');
  const customMsg = msgArea ? msgArea.value.trim() : '';
  inviaInvitoTelegramBot(roleKey, customMsg);
}

function inviaInvitoTelegramBot(roleKey, customText) {
  const url = _getBotInviteUrl(roleKey, 'attiva');
  if (!url) {
    const meta = BOT_ROLE_META[roleKey] || { label: roleKey };
    alert(`Inserisci prima il "Nome o Username Bot" per ${meta.label} (es. @RossiCampo_bot) per generare l'invito Telegram.`);
    const nameInput = document.getElementById('tg_name_' + roleKey);
    if (nameInput) nameInput.focus();
    return;
  }

  const handle = _getBotHandleForRole(roleKey);
  const meta = BOT_ROLE_META[roleKey] || BOT_ROLE_META.botCampo;
  const text = customText || meta.defaultInvite(_getCompanyDisplayName(), '@' + handle);

  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  window.open(shareUrl, '_blank', 'noopener,noreferrer');

  if (typeof showToast === 'function') {
    showToast(`Apertura Telegram per inviare l'invito a @${handle}...`);
  }
}

function invitaCollaboratoreTelegram(nome, username, roleKey) {
  let targetRole = roleKey;
  let url = _getBotInviteUrl(targetRole, 'attiva');
  if (!url) {
    // Fallback al primo bot configurato (es. botCampo)
    const fallbackKey = ['botCampo', 'botMagazzino', 'botCommerciale', 'botTitolare'].find(k => _getBotHandleForRole(k));
    if (!fallbackKey) {
      alert('Inserisci prima almeno uno Username Bot (es. @RossiCampo_bot) per inviare l\'invito.');
      return;
    }
    targetRole = fallbackKey;
    url = _getBotInviteUrl(targetRole, 'attiva');
  }

  const handle = _getBotHandleForRole(targetRole);
  const companyName = _getCompanyDisplayName();
  const inviteMsg = `Ciao ${nome}! Ti invito ad attivare il canale Bot Telegram @${handle} di ${companyName}. Clicca qui e premi AVVIA:\n${url}`;

  if (username) {
    // Copia il messaggio personalizzato e apre subito la chat Telegram diretta con il collaboratore
    _copyTextToClipboard(inviteMsg, `Invito copiato! Incolla nella chat Telegram di @${username}`);
    window.open(`https://t.me/${_cleanTgHandle(username)}`, '_blank', 'noopener,noreferrer');
  } else {
    // Apre il selettore contatti di Telegram
    const textOnly = `Ciao ${nome}! Ti invito ad attivare il canale Bot Telegram @${handle} di ${companyName}. Clicca sul link qui sotto e premi AVVIA:`;
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(textOnly)}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
  }
}

function copiaLinkInvitoBot(roleKey) {
  const url = _getBotInviteUrl(roleKey, 'attiva');
  if (!url) {
    alert('Inserisci prima il Nome o Username del Bot per copiare il link di invito.');
    const nameInput = document.getElementById('tg_name_' + roleKey);
    if (nameInput) nameInput.focus();
    return;
  }
  _copyTextToClipboard(url, `Link invito copiato: ${url}`);
}

function copiaLinkInvitoSelezionato() {
  const sel = document.getElementById('tg_invite_role_select');
  copiaLinkInvitoBot(sel ? sel.value : 'botCampo');
}

function copiaMessaggioCompletoInvito() {
  const sel = document.getElementById('tg_invite_role_select');
  const roleKey = sel ? sel.value : 'botCampo';
  const url = _getBotInviteUrl(roleKey, 'attiva');
  if (!url) {
    alert('Inserisci prima il Nome o Username del Bot per generare il messaggio di invito.');
    return;
  }
  const msgArea = document.getElementById('tg_invite_message_text');
  const text = (msgArea ? msgArea.value.trim() : '') + '\n' + url;
  _copyTextToClipboard(text, 'Messaggio di invito e link copiati negli appunti!');
}

function saveTelegramBotsConfig() {
  const existingStore = _ensureTelegramContactsStore();
  const existingOwner = _cleanTgHandle(
    document.getElementById('tg_owner_username')?.value ||
    existingStore.ownerTelegram ||
    ''
  );

  const readFieldPreserved = (elId, fallbackVal) => {
    const el = document.getElementById(elId);
    if (el) return (el.value || '').trim();
    return (fallbackVal || '').trim();
  };

  const buildBotObj = (key) => {
    const prev = existingStore[key] || {};
    const name = readFieldPreserved('tg_name_' + key, prev.name);
    const token = readFieldPreserved('tg_token_' + key, prev.token);
    const chatId = readFieldPreserved('tg_chat_' + key, prev.chatId);
    return {
      ...prev,
      name,
      token,
      chatId,
      active: token.length > 10
    };
  };

  const tb = {
    ...existingStore,
    ownerTelegram: existingOwner,
    extraContacts: existingStore.extraContacts || [],
    revokedContacts: existingStore.revokedContacts || [],
    botCentrale: buildBotObj('botCentrale'),
    botCampo: buildBotObj('botCampo'),
    botMagazzino: buildBotObj('botMagazzino'),
    botCommerciale: buildBotObj('botCommerciale'),
    botTitolare: buildBotObj('botTitolare')
  };

  window.telegramBots = tb;
  if (typeof saveHarvests === 'function') {
    saveHarvests();
  }
  updateTelegramBadge();
  aggiornaAnteprimaInvitoTelegram();
  if (typeof showToast === 'function') {
    showToast('Configurazione Bot Centrale Telegram salvata con successo!');
  }
}

window.renderTelegramSetupSection = renderTelegramSetupSection;
window.saveTelegramBotsConfig = saveTelegramBotsConfig;
window.updateTelegramBadge = updateTelegramBadge;
window.apriPopupInvitiTelegram = apriPopupInvitiTelegram;
window.chiudiPopupInvitiTelegram = chiudiPopupInvitiTelegram;
window._refreshPopupContactsList = _refreshPopupContactsList;
window.toggleAddTelegramContactForm = toggleAddTelegramContactForm;
window.salvaNuovoContattoTelegram = salvaNuovoContattoTelegram;
window.importaContattiDaFileTelegram = importaContattiDaFileTelegram;
window.rimuoviContattoDalCanale = rimuoviContattoDalCanale;
window.riabilitaContattoNelCanale = riabilitaContattoNelCanale;
window.eliminaContattoExtraRubrica = eliminaContattoExtraRubrica;
window.salvaAccountTelegramTitolare = salvaAccountTelegramTitolare;
window.apriMioTelegram = apriMioTelegram;
window.apriBotSuTelegramSelezionato = apriBotSuTelegramSelezionato;
window.aggiornaAnteprimaInvitoTelegram = aggiornaAnteprimaInvitoTelegram;
window.apriSelettoreContattiTelegram = apriSelettoreContattiTelegram;
window.inviaInvitoTelegramBot = inviaInvitoTelegramBot;
window.invitaCollaboratoreTelegram = invitaCollaboratoreTelegram;
window.copiaLinkInvitoBot = copiaLinkInvitoBot;
window.copiaLinkInvitoSelezionato = copiaLinkInvitoSelezionato;
window.copiaMessaggioCompletoInvito = copiaMessaggioCompletoInvito;

function _formatBrandingSummaryMsg(branding) {
  if (!branding || !branding.applied) return '';
  const parts = [];
  if (branding.photoOk) parts.push('Icona profilo');
  if (branding.nameOk) parts.push(`Nome ("${branding.displayName}")`);
  if (branding.descOk) parts.push('Descrizione');
  if (branding.shortDescOk) parts.push('Bio');
  if (parts.length === 0) return '';
  return `\n✨ Identità aggiornata su Telegram: ${parts.join(', ')}.`;
}

async function attivaWebhookBot(roleKey = 'botCentrale', btnEl) {
  const targetKey = roleKey || 'botCentrale';
  const modalTokenInput = document.getElementById('tg_modal_token');
  const legacyTokenInput = document.getElementById('tg_token_' + targetKey);
  const token = (
    (modalTokenInput ? modalTokenInput.value : '') ||
    (legacyTokenInput ? legacyTokenInput.value : '') ||
    (window.telegramBots?.[targetKey]?.token || '') ||
    (_getCentralBotConfig().token || '')
  ).trim();
  if (!token || token.length < 10) {
    alert("Inserisci prima un Token valido generato da @BotFather su Telegram!");
    return;
  }

  if (modalTokenInput) {
    salvaSingoloBotDaPopup(targetKey, true);
  } else {
    saveTelegramBotsConfig();
  }

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.prevHtml = btnEl.innerHTML;
    btnEl.textContent = '⏳ Attivazione webhook e identità...';
  }

  try {
    const res = await fetch('/api/telegram/attiva-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token, roleKey: targetKey, appUrl: window.location.origin })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      const store = _ensureTelegramContactsStore();
      if (!store[targetKey]) store[targetKey] = {};
      store[targetKey].webhookActive = true;
      store[targetKey].active = true;
      store[targetKey].token = token;
      if (typeof saveHarvests === 'function') saveHarvests();
      updateTelegramBadge();
      const brandLine = _formatBrandingSummaryMsg(data.branding);
      alert(`✅ Webhook Telegram collegato con successo!\nIl Bot Centrale è ora attivo e in ascolto multi-ruolo con Gemini.${brandLine}`);
      const badgeHtml = _getBotStatusBadgeHtml(store[targetKey]);
      const stEl = document.getElementById('status_' + targetKey);
      if (stEl) stEl.innerHTML = badgeHtml;
      const modalSt = document.getElementById('modal_status_' + targetKey);
      if (modalSt) modalSt.innerHTML = badgeHtml;
    } else {
      alert("❌ Errore attivazione Telegram: " + (data.error || data.detail || "Verifica che il token sia corretto"));
    }
  } catch (err) {
    alert("❌ Errore di connessione: " + err.message);
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.prevHtml || '🔗 Attiva Webhook &amp; Aggiorna Icona/Identità Bot';
    }
  }
}

async function applicaIdentitaBot(roleKey = 'botCentrale', btnEl) {
  const targetKey = roleKey || 'botCentrale';
  const modalTokenInput = document.getElementById('tg_modal_token');
  const token = (
    (modalTokenInput ? modalTokenInput.value : '') ||
    (window.telegramBots?.[targetKey]?.token || '') ||
    (_getCentralBotConfig().token || '')
  ).trim();
  if (!token || token.length < 10) {
    alert("Inserisci prima un Token valido generato da @BotFather su Telegram!");
    return;
  }

  if (modalTokenInput) {
    salvaSingoloBotDaPopup(targetKey, true);
  }

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.prevHtml = btnEl.innerHTML;
    btnEl.textContent = '⏳ Aggiornamento su Telegram...';
  }

  try {
    const res = await fetch('/api/telegram/applica-identita', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleKey: targetKey, token: token })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      const brandLine = _formatBrandingSummaryMsg(data.branding);
      if (typeof showToast === 'function') {
        showToast(`✨ Identità bot aggiornata su Telegram! (${data.branding?.displayName || ''})`);
      }
      alert(`✅ Profilo bot aggiornato su Telegram!${brandLine || ''}`);
    } else {
      const errs = (data.branding?.errors || []).join('\n');
      alert("❌ Impossibile aggiornare l'identità del bot: " + (data.detail || errs || 'Verifica il token.'));
    }
  } catch (err) {
    alert("❌ Errore di connessione: " + err.message);
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.prevHtml || '✨ Aggiorna Solo Icona, Nome e Descrizione su Telegram';
    }
  }
}

window.attivaWebhookBot = attivaWebhookBot;
window.applicaIdentitaBot = applicaIdentitaBot;
