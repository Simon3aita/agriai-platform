"""
AiGrario — Servizio Email SMTP (invii automatici da noreply@aigrario.it)
e lettura/gestione caselle @aigrario.it via IMAP per il pannello SuperAdmin.
"""
import email
from email.header import decode_header
from email.message import EmailMessage
from email.utils import formataddr
import html
import imaplib
import os
import smtplib
import ssl
from typing import Any, Dict, List, Optional, Tuple


def _get_smtp_config(mailbox: str = "noreply") -> Dict[str, Any]:
    host = os.environ.get("SMTP_HOST", "mailserver13.vhosting-it.com").strip()
    port = int(os.environ.get("SMTP_PORT", "465").strip() or "465")
    from_name = os.environ.get("SMTP_FROM_NAME", "AiGrario").strip()
    if mailbox == "info":
        user = os.environ.get("INFO_EMAIL_USER", "info@aigrario.it").strip()
        password = os.environ.get("INFO_EMAIL_PASSWORD", "").strip()
    else:
        user = os.environ.get("SMTP_USER", "noreply@aigrario.it").strip()
        password = os.environ.get("SMTP_PASSWORD", "").strip()
    return {
        "host": host,
        "port": port,
        "user": user,
        "password": password,
        "from_name": from_name,
    }


def get_admin_email() -> str:
    return os.environ.get("ADMIN_NOTIFICATION_EMAIL", "info@aigrario.it").strip()


def get_public_base_url() -> str:
    return os.environ.get("PUBLIC_BASE_URL", "https://app.aigrario.it").strip().rstrip("/")


def get_configured_mailboxes() -> List[Dict[str, Any]]:
    """Elenco caselle @aigrario.it configurate e consultabili dal SuperAdmin."""
    boxes = []
    info_u = os.environ.get("INFO_EMAIL_USER", "info@aigrario.it").strip()
    info_p = os.environ.get("INFO_EMAIL_PASSWORD", "").strip()
    noreply_u = os.environ.get("SMTP_USER", "noreply@aigrario.it").strip()
    noreply_p = os.environ.get("SMTP_PASSWORD", "").strip()

    boxes.append({
        "key": "info",
        "address": info_u,
        "label": "Amministrazione & Contatti (info@aigrario.it)",
        "configured": bool(info_u and info_p),
        "canSend": bool(info_u and info_p),
    })
    boxes.append({
        "key": "noreply",
        "address": noreply_u,
        "label": "Notifiche Automatiche di Sistema (noreply@aigrario.it)",
        "configured": bool(noreply_u and noreply_p),
        "canSend": bool(noreply_u and noreply_p),
    })
    return boxes


def _wrap_html_template(title: str, preheader: str, body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{html.escape(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#05110B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#F8FAFC;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">{html.escape(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#05110B;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#0E261B;border:1px solid #1E4E38;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;background-color:#081C12;border-bottom:1px solid #1E4E38;">
              <span style="font-size:22px;font-weight:800;color:#F8FAFC;letter-spacing:-0.02em;">
                🌾 <span style="color:#10B981;">Ai</span>Grario
              </span>
              <span style="float:right;font-size:12px;color:#94A3B8;padding-top:6px;">aigrario.it</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:15px;line-height:1.6;color:#E2E8F0;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#081C12;border-top:1px solid #1E4E38;font-size:12px;color:#94A3B8;text-align:center;">
              Questo è un messaggio inviato dalla piattaforma <strong>AiGrario</strong> (<a href="https://aigrario.it" style="color:#34D399;text-decoration:none;">aigrario.it</a>).<br>
              Per assistenza scrivi a <a href="mailto:info@aigrario.it" style="color:#34D399;text-decoration:none;">info@aigrario.it</a>.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_email(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    mailbox: str = "noreply",
    reply_to: Optional[str] = None,
) -> Tuple[bool, str]:
    """Invia un'email via SMTP (SSL 465 o STARTTLS 587)."""
    cfg = _get_smtp_config(mailbox=mailbox)
    if not cfg["user"] or not cfg["password"]:
        msg = f"SMTP non configurato per casella '{mailbox}' (mancano credenziali in .env)"
        print(f"[EMAIL] {msg}")
        return False, msg

    em = EmailMessage()
    em["Subject"] = subject
    em["From"] = formataddr((cfg["from_name"], cfg["user"]))
    em["To"] = to_email
    if reply_to:
        em["Reply-To"] = reply_to
    elif mailbox == "noreply":
        em["Reply-To"] = get_admin_email()

    em.set_content(text_body)
    em.add_alternative(html_body, subtype="html")

    try:
        context = ssl.create_default_context()
        if cfg["port"] == 465:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=20, context=context) as server:
                server.login(cfg["user"], cfg["password"])
                server.send_message(em)
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=20) as server:
                server.ehlo()
                server.starttls(context=context)
                server.ehlo()
                server.login(cfg["user"], cfg["password"])
                server.send_message(em)
        print(f"[EMAIL] Inviata con successo a {to_email} da {cfg['user']} | Oggetto: {subject}")
        return True, "OK"
    except Exception as e:
        err = f"Errore invio SMTP a {to_email}: {e}"
        print(f"[EMAIL] {err}")
        return False, err


def send_registration_received_to_user(profile: Dict[str, Any]) -> Tuple[bool, str]:
    to_email = (profile.get("email") or "").strip()
    rag = profile.get("ragioneSociale") or "Azienda Agricola"
    piva = profile.get("partitaIva") or "-"
    sdi = profile.get("codiceSdi") or "-"
    pec = profile.get("pec") or "-"

    subject = f"AiGrario — Richiesta di registrazione ricevuta ({rag})"
    body_html = f"""
      <h2 style="margin:0 0 14px;color:#34D399;font-size:20px;">Richiesta di Registrazione Ricevuta ✅</h2>
      <p>Gentile <strong>{html.escape(rag)}</strong>,</p>
      <p>abbiamo ricevuto correttamente la tua richiesta di registrazione alla piattaforma <strong>AiGrario</strong>.</p>
      <div style="background:#081C12;border:1px solid #1E4E38;border-radius:10px;padding:16px;margin:18px 0;font-size:13.5px;">
        <div style="margin-bottom:6px;"><strong>Ragione Sociale:</strong> {html.escape(rag)}</div>
        <div style="margin-bottom:6px;"><strong>Partita IVA:</strong> {html.escape(piva)}</div>
        <div style="margin-bottom:6px;"><strong>Codice SDI:</strong> {html.escape(sdi)}</div>
        <div style="margin-bottom:6px;"><strong>PEC:</strong> {html.escape(pec)}</div>
        <div><strong>Email di accesso:</strong> {html.escape(to_email)}</div>
      </div>
      <p style="background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.4);border-radius:10px;padding:14px;color:#FDE68A;font-size:14px;">
        ⏳ <strong>Stato account: In attesa di approvazione.</strong><br>
        Un amministratore di AiGrario verificherà i dati della tua azienda e attiverà l'account. Riceverai un'email di conferma non appena potrai accedere.
      </p>
      <p style="font-size:13px;color:#94A3B8;margin-top:18px;">
        Se non hai richiesto tu questa registrazione, ti preghiamo di ignorare questa email o scriverci a info@aigrario.it.
      </p>
    """
    text_body = (
        f"Gentile {rag},\n\n"
        f"abbiamo ricevuto la tua richiesta di registrazione su AiGrario.\n"
        f"Partita IVA: {piva} | SDI: {sdi} | PEC: {pec} | Email accesso: {to_email}\n\n"
        f"Stato account: IN ATTESA DI APPROVAZIONE.\n"
        f"Un amministratore verificherà i dati e ti invierà un'email di conferma appena l'account sarà attivo.\n\n"
        f"Team AiGrario — https://aigrario.it"
    )
    return send_email(
        to_email=to_email,
        subject=subject,
        html_body=_wrap_html_template(subject, "Richiesta di registrazione ricevuta su AiGrario", body_html),
        text_body=text_body,
        mailbox="noreply",
    )


def send_registration_alert_to_admin(azienda_id: str, profile: Dict[str, Any]) -> Tuple[bool, str]:
    admin_email = get_admin_email()
    base_url = get_public_base_url()
    rag = profile.get("ragioneSociale") or azienda_id
    rows = [
        ("ID Azienda", azienda_id),
        ("Ragione Sociale", rag),
        ("Forma Giuridica", profile.get("formaGiuridica") or "-"),
        ("Partita IVA", profile.get("partitaIva") or "-"),
        ("Codice Fiscale", profile.get("codiceFiscale") or "-"),
        ("Codice SDI", profile.get("codiceSdi") or "-"),
        ("PEC", profile.get("pec") or "-"),
        ("Email Accesso / Amm.", profile.get("email") or "-"),
        ("Telefono", profile.get("telefono") or "-"),
        ("Sede", f"{profile.get('indirizzo') or '-'}, {profile.get('cap') or ''} {profile.get('comune') or ''} ({profile.get('provincia') or ''})"),
        ("Codice ATECO", profile.get("ateco") or "-"),
        ("Regime Fiscale", profile.get("regimeFiscale") or "-"),
        ("Banca / IBAN", f"{profile.get('banca') or '-'} — {profile.get('iban') or '-'}"),
    ]
    rows_html = "".join(
        f"<tr><td style='padding:6px 10px;color:#94A3B8;border-bottom:1px solid #1E4E38;width:38%;'>{html.escape(k)}</td>"
        f"<td style='padding:6px 10px;color:#F8FAFC;border-bottom:1px solid #1E4E38;font-weight:600;'>{html.escape(str(v))}</td></tr>"
        for k, v in rows
    )
    subject = f"[AiGrario] Nuova richiesta attivazione account: {rag}"
    body_html = f"""
      <h2 style="margin:0 0 12px;color:#FBBF24;font-size:20px;">🔔 Nuova Richiesta di Attivazione Account</h2>
      <p>Una nuova azienda agricola si è registrata su <strong>AiGrario</strong> ed è in attesa della tua approvazione dal pannello SuperAdmin.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#081C12;border:1px solid #1E4E38;border-radius:10px;margin:16px 0;font-size:13px;">
        {rows_html}
      </table>
      <div style="text-align:center;margin:24px 0 8px;">
        <a href="{base_url}/superadmin" style="display:inline-block;background:#10B981;color:#04120B;font-weight:800;text-decoration:none;padding:13px 26px;border-radius:10px;font-size:15px;">
          🛡️ Apri Pannello SuperAdmin e Approva
        </a>
      </div>
    """
    text_body = (
        f"Nuova richiesta di attivazione account su AiGrario:\n\n"
        + "\n".join(f"- {k}: {v}" for k, v in rows)
        + f"\n\nApprova o rifiuta dal pannello SuperAdmin:\n{base_url}/superadmin\n"
    )
    return send_email(
        to_email=admin_email,
        subject=subject,
        html_body=_wrap_html_template(subject, f"Nuova richiesta di attivazione da {rag}", body_html),
        text_body=text_body,
        mailbox="noreply",
        reply_to=(profile.get("email") or None),
    )


def send_account_approved_to_user(to_email: str, ragione_sociale: str) -> Tuple[bool, str]:
    base_url = get_public_base_url()
    subject = f"AiGrario — Il tuo account è stato attivato! ({ragione_sociale})"
    body_html = f"""
      <h2 style="margin:0 0 14px;color:#34D399;font-size:21px;">🎉 Account Attivato con Successo!</h2>
      <p>Gentile <strong>{html.escape(ragione_sociale)}</strong>,</p>
      <p>la tua richiesta è stata approvata dall'amministratore. Il tuo ambiente isolato su <strong>AiGrario</strong> è pronto con i dati della tua Ragione Sociale già precompilati.</p>
      <div style="background:#081C12;border:1px solid #1E4E38;border-radius:10px;padding:14px 16px;margin:18px 0;font-size:14px;">
        <strong>Email di accesso:</strong> {html.escape(to_email)}<br>
        <strong>Password:</strong> quella scelta in fase di registrazione
      </div>
      <div style="text-align:center;margin:24px 0 8px;">
        <a href="{base_url}/login" style="display:inline-block;background:#10B981;color:#04120B;font-weight:800;text-decoration:none;padding:13px 28px;border-radius:10px;font-size:15px;">
          🚀 Accedi alla tua Dashboard AiGrario
        </a>
      </div>
    """
    text_body = (
        f"Gentile {ragione_sociale},\n\n"
        f"il tuo account AiGrario è stato attivato dall'amministratore!\n"
        f"Puoi accedere subito con la tua email ({to_email}) e la password scelta in registrazione:\n"
        f"{base_url}/login\n\n"
        f"Buon lavoro!\nTeam AiGrario"
    )
    return send_email(
        to_email=to_email,
        subject=subject,
        html_body=_wrap_html_template(subject, "Il tuo account AiGrario è attivo!", body_html),
        text_body=text_body,
        mailbox="noreply",
    )


def send_account_rejected_to_user(to_email: str, ragione_sociale: str, reason: str = "") -> Tuple[bool, str]:
    subject = f"AiGrario — Esito richiesta di registrazione ({ragione_sociale})"
    reason_block = (
        f"<p style='background:rgba(251,113,133,0.12);border:1px solid rgba(251,113,133,0.35);border-radius:10px;padding:12px 14px;color:#FECDD3;font-size:14px;'>"
        f"<strong>Nota dell'amministratore:</strong> {html.escape(reason)}</p>"
        if reason.strip() else ""
    )
    body_html = f"""
      <h2 style="margin:0 0 14px;color:#FB7185;font-size:20px;">Richiesta di Registrazione non Approvata</h2>
      <p>Gentile <strong>{html.escape(ragione_sociale)}</strong>,</p>
      <p>al momento non è stato possibile attivare il tuo account su <strong>AiGrario</strong>.</p>
      {reason_block}
      <p>Per chiarimenti o per completare l'attivazione puoi rispondere direttamente a <a href="mailto:info@aigrario.it" style="color:#34D399;">info@aigrario.it</a>.</p>
    """
    text_body = (
        f"Gentile {ragione_sociale},\n\n"
        f"al momento non è stato possibile attivare il tuo account su AiGrario.\n"
        + (f"Nota: {reason}\n\n" if reason.strip() else "\n")
        + "Per chiarimenti scrivi a info@aigrario.it.\nTeam AiGrario"
    )
    return send_email(
        to_email=to_email,
        subject=subject,
        html_body=_wrap_html_template(subject, "Aggiornamento sulla tua richiesta AiGrario", body_html),
        text_body=text_body,
        mailbox="noreply",
    )


def send_password_reset_email(to_email: str, ragione_sociale: str, reset_token: str) -> Tuple[bool, str]:
    base_url = get_public_base_url()
    reset_link = f"{base_url}/reset-password?token={reset_token}"
    subject = "AiGrario — Recupero Password"
    body_html = f"""
      <h2 style="margin:0 0 14px;color:#38BDF8;font-size:20px;">🔐 Reimposta la tua Password</h2>
      <p>Gentile <strong>{html.escape(ragione_sociale)}</strong>,</p>
      <p>abbiamo ricevuto una richiesta di recupero password per l'account associato a <strong>{html.escape(to_email)}</strong>.</p>
      <div style="text-align:center;margin:24px 0;">
        <a href="{reset_link}" style="display:inline-block;background:#10B981;color:#04120B;font-weight:800;text-decoration:none;padding:13px 28px;border-radius:10px;font-size:15px;">
          Imposta Nuova Password
        </a>
      </div>
      <p style="font-size:13px;color:#94A3B8;">
        Questo link è valido per <strong>30 minuti</strong> ed è utilizzabile una sola volta.<br>
        Se il pulsante non funziona, copia questo indirizzo nel browser:<br>
        <span style="word-break:break-all;color:#34D399;">{html.escape(reset_link)}</span>
      </p>
      <p style="font-size:12.5px;color:#94A3B8;margin-top:16px;">
        Se non hai richiesto il recupero password, puoi ignorare questa email: la tua password attuale resterà invariata.
      </p>
    """
    text_body = (
        f"Gentile {ragione_sociale},\n\n"
        f"clicca sul link seguente per impostare una nuova password su AiGrario (valido 30 minuti):\n"
        f"{reset_link}\n\n"
        f"Se non hai richiesto questa operazione, ignora questa email.\nTeam AiGrario"
    )
    return send_email(
        to_email=to_email,
        subject=subject,
        html_body=_wrap_html_template(subject, "Link per reimpostare la password AiGrario", body_html),
        text_body=text_body,
        mailbox="noreply",
    )


def send_test_email(to_email: Optional[str] = None) -> Tuple[bool, str]:
    target = (to_email or get_admin_email()).strip()
    subject = "AiGrario — Test Configurazione Email SMTP ✅"
    body_html = """
      <h2 style="margin:0 0 12px;color:#34D399;">Configurazione SMTP Operativa ✅</h2>
      <p>Questa è un'email di prova inviata automaticamente da <strong>noreply@aigrario.it</strong> tramite il pannello SuperAdmin di <strong>AiGrario</strong>.</p>
      <p>Le notifiche di registrazione, approvazione account e recupero password sono pronte.</p>
    """
    text_body = "Test configurazione SMTP AiGrario riuscito! Le notifiche automatiche sono attive."
    return send_email(
        to_email=target,
        subject=subject,
        html_body=_wrap_html_template(subject, "Test SMTP AiGrario riuscito", body_html),
        text_body=text_body,
        mailbox="noreply",
    )


# ============================================================
# LETTURA CASELLE EMAIL @aigrario.it VIA IMAP (PER SUPERADMIN)
# ============================================================

def _decode_mime_header(raw_val: Optional[str]) -> str:
    if not raw_val:
        return ""
    parts = decode_header(raw_val)
    decoded = []
    for chunk, charset in parts:
        if isinstance(chunk, bytes):
            decoded.append(chunk.decode(charset or "utf-8", errors="replace"))
        else:
            decoded.append(str(chunk))
    return "".join(decoded).strip()


def _extract_email_body(msg: email.message.Message) -> Tuple[str, str]:
    plain_parts: List[str] = []
    html_parts: List[str] = []
    if msg.is_multipart():
        for part in msg.walk():
            ctype = part.get_content_type()
            disp = str(part.get("Content-Disposition") or "").lower()
            if "attachment" in disp:
                continue
            payload = part.get_payload(decode=True)
            if payload is None:
                continue
            charset = part.get_content_charset() or "utf-8"
            text = payload.decode(charset, errors="replace")
            if ctype == "text/plain":
                plain_parts.append(text)
            elif ctype == "text/html":
                html_parts.append(text)
    else:
        payload = msg.get_payload(decode=True)
        if payload is not None:
            charset = msg.get_content_charset() or "utf-8"
            text = payload.decode(charset, errors="replace")
            if msg.get_content_type() == "text/html":
                html_parts.append(text)
            else:
                plain_parts.append(text)
    return "\n".join(plain_parts).strip(), "\n".join(html_parts).strip()


def _get_imap_creds(mailbox: str) -> Tuple[str, int, str, str]:
    host = os.environ.get("IMAP_HOST", "mailserver13.vhosting-it.com").strip()
    port = int(os.environ.get("IMAP_PORT", "993").strip() or "993")
    if mailbox == "noreply":
        user = os.environ.get("SMTP_USER", "noreply@aigrario.it").strip()
        password = os.environ.get("SMTP_PASSWORD", "").strip()
    else:
        user = os.environ.get("INFO_EMAIL_USER", "info@aigrario.it").strip()
        password = os.environ.get("INFO_EMAIL_PASSWORD", "").strip()
    return host, port, user, password


def fetch_mailbox_messages(mailbox: str = "info", folder: str = "INBOX", limit: int = 20) -> Dict[str, Any]:
    """Recupera gli ultimi messaggi della casella selezionata (info o noreply) via IMAP SSL."""
    host, port, user, password = _get_imap_creds(mailbox)
    if not user or not password:
        return {"ok": False, "error": f"Credenziali IMAP mancanti per '{mailbox}'", "messages": []}

    imap = None
    try:
        imap = imaplib.IMAP4_SSL(host, port)
        imap.login(user, password)
        status, _ = imap.select(folder, readonly=True)
        if status != "OK":
            return {"ok": False, "error": f"Cartella '{folder}' non trovata", "messages": []}

        status, data = imap.uid("search", None, "ALL")
        if status != "OK":
            return {"ok": True, "mailbox": user, "total": 0, "messages": []}

        uids = data[0].split() if data and data[0] else []
        total = len(uids)
        recent_uids = list(reversed(uids[-limit:]))

        messages = []
        for uid_b in recent_uids:
            uid_s = uid_b.decode("ascii", errors="ignore")
            st, msg_data = imap.uid("fetch", uid_b, "(FLAGS BODY.PEEK[HEADER.FIELDS (SUBJECT FROM TO DATE)])")
            if st != "OK" or not msg_data:
                continue
            raw_hdr = b""
            flags_str = ""
            for item in msg_data:
                if isinstance(item, tuple):
                    flags_str = item[0].decode("utf-8", errors="ignore")
                    raw_hdr = item[1]
            parsed = email.message_from_bytes(raw_hdr)
            is_seen = "\\Seen" in flags_str
            messages.append({
                "uid": uid_s,
                "subject": _decode_mime_header(parsed.get("Subject")) or "(Nessun oggetto)",
                "from": _decode_mime_header(parsed.get("From")),
                "to": _decode_mime_header(parsed.get("To")),
                "date": _decode_mime_header(parsed.get("Date")),
                "seen": is_seen,
            })

        return {"ok": True, "mailbox": user, "folder": folder, "total": total, "messages": messages}
    except Exception as e:
        return {"ok": False, "error": f"Errore IMAP: {e}", "messages": []}
    finally:
        if imap:
            try:
                imap.logout()
            except Exception:
                pass


def fetch_mailbox_message_detail(mailbox: str, uid: str, folder: str = "INBOX") -> Dict[str, Any]:
    """Legge il contenuto completo di un singolo messaggio email tramite UID IMAP."""
    host, port, user, password = _get_imap_creds(mailbox)
    if not user or not password:
        return {"ok": False, "error": f"Credenziali IMAP mancanti per '{mailbox}'"}

    imap = None
    try:
        imap = imaplib.IMAP4_SSL(host, port)
        imap.login(user, password)
        status, _ = imap.select(folder, readonly=False)
        if status != "OK":
            return {"ok": False, "error": f"Cartella '{folder}' non accessibile"}

        st, msg_data = imap.uid("fetch", uid.encode("ascii"), "(RFC822)")
        if st != "OK" or not msg_data:
            return {"ok": False, "error": "Messaggio non trovato"}

        raw_msg = b""
        for item in msg_data:
            if isinstance(item, tuple):
                raw_msg = item[1]
                break
        if not raw_msg:
            return {"ok": False, "error": "Contenuto messaggio vuoto"}

        parsed = email.message_from_bytes(raw_msg)
        plain_body, html_body = _extract_email_body(parsed)
        return {
            "ok": True,
            "uid": uid,
            "mailbox": user,
            "subject": _decode_mime_header(parsed.get("Subject")) or "(Nessun oggetto)",
            "from": _decode_mime_header(parsed.get("From")),
            "to": _decode_mime_header(parsed.get("To")),
            "date": _decode_mime_header(parsed.get("Date")),
            "text": plain_body,
            "html": html_body,
        }
    except Exception as e:
        return {"ok": False, "error": f"Errore lettura messaggio IMAP: {e}"}
    finally:
        if imap:
            try:
                imap.logout()
            except Exception:
                pass
