"""
AiGrario — Modulo Database Persistente per Raccolta nei Campi & Telegram
Supporta sia SQLite locale che PostgreSQL (Render / Supabase / Neon via DATABASE_URL).
Garantisce la conservazione di tutti i carichi, messaggi e note vocali anche dopo il riavvio o il redeploy.
"""

import os
import json
import sqlite3
from datetime import datetime
from typing import List, Dict, Any, Optional

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "agriai_harvest.db")
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()

def get_db_connection():
    """
    Ritorna una connessione al database.
    Se DATABASE_URL è presente (es. Render Postgres), connette Postgres; altrimenti SQLite.
    """
    if DATABASE_URL:
        try:
            import psycopg2
            from psycopg2.extras import RealDictCursor
            url = DATABASE_URL
            if url.startswith("postgres://"):
                url = url.replace("postgres://", "postgresql://", 1)
            conn = psycopg2.connect(url)
            return conn, "postgres"
        except Exception as e:
            print(f"[DB] Avviso: Connessione PostgreSQL fallita ({e}), uso fallback SQLite locale.")
    
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn, "sqlite"

def init_db():
    """Crea le tabelle se non esistono già"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    
    if db_type == "postgres":
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS carichi_raccolta (
                id VARCHAR(64) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL,
                timestamp VARCHAR(64),
                campo VARCHAR(128),
                coltura VARCHAR(128),
                unita INTEGER DEFAULT 0,
                contenitore VARCHAR(64) DEFAULT 'casse',
                kg_stimati NUMERIC DEFAULT 0,
                stato VARCHAR(64) DEFAULT 'In Viaggio Verso Magazzino',
                operaio VARCHAR(128),
                username VARCHAR(128),
                tipo_canale VARCHAR(32) DEFAULT 'text',
                testo_trascritto TEXT,
                note TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS telegram_messaggi (
                id VARCHAR(64) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL,
                timestamp VARCHAR(64),
                role VARCHAR(32),
                sender VARCHAR(128),
                username VARCHAR(128),
                type VARCHAR(32),
                text TEXT,
                ai_summary TEXT,
                intent VARCHAR(64),
                reply TEXT,
                campo VARCHAR(128),
                prodotto VARCHAR(128),
                quantita VARCHAR(64),
                kg NUMERIC DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS password_reset_tokens (
                token_hash VARCHAR(128) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL,
                email VARCHAR(255) NOT NULL,
                expires_at VARCHAR(64) NOT NULL,
                used INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS telegram_invites (
                code VARCHAR(64) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL,
                role_key VARCHAR(32) NOT NULL,
                contact_id VARCHAR(128) DEFAULT '',
                contact_source VARCHAR(32) DEFAULT 'personale',
                nome VARCHAR(128) NOT NULL,
                telefono VARCHAR(64) DEFAULT '',
                ruolo VARCHAR(128) DEFAULT '',
                campo_assegnato VARCHAR(128) DEFAULT '',
                created_by VARCHAR(128) DEFAULT '',
                used INTEGER DEFAULT 0,
                used_by_chat_id VARCHAR(64) DEFAULT '',
                expires_at VARCHAR(64) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        """)
    else:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS carichi_raccolta (
                id TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL,
                timestamp TEXT,
                campo TEXT,
                coltura TEXT,
                unita INTEGER DEFAULT 0,
                contenitore TEXT DEFAULT 'casse',
                kg_stimati REAL DEFAULT 0,
                stato TEXT DEFAULT 'In Viaggio Verso Magazzino',
                operaio TEXT,
                username TEXT,
                tipo_canale TEXT DEFAULT 'text',
                testo_trascritto TEXT,
                note TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS telegram_messaggi (
                id TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL,
                timestamp TEXT,
                role TEXT,
                sender TEXT,
                username TEXT,
                type TEXT,
                text TEXT,
                ai_summary TEXT,
                intent TEXT,
                reply TEXT,
                campo TEXT,
                prodotto TEXT,
                quantita TEXT,
                kg REAL DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
        # Migrazione sicura: rimuove la colonna legacy lotto_id da telegram_messaggi se presente
        try:
            cols = [row[1] for row in cursor.execute("PRAGMA table_info(telegram_messaggi)").fetchall()]
            if "lotto_id" in cols:
                cursor.execute("ALTER TABLE telegram_messaggi DROP COLUMN lotto_id")
        except Exception as e:
            print(f"[DB] Nota migrazione rimozione lotto_id: {e}")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS password_reset_tokens (
                token_hash TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL,
                email TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS telegram_invites (
                code TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL,
                role_key TEXT NOT NULL,
                contact_id TEXT DEFAULT '',
                contact_source TEXT DEFAULT 'personale',
                nome TEXT NOT NULL,
                telefono TEXT DEFAULT '',
                ruolo TEXT DEFAULT '',
                campo_assegnato TEXT DEFAULT '',
                created_by TEXT DEFAULT '',
                used INTEGER DEFAULT 0,
                used_by_chat_id TEXT DEFAULT '',
                expires_at TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
    
    conn.commit()
    conn.close()
    print("[DB] Database tabelle inizializzate con successo.")

def save_harvest_lot(lot: Dict[str, Any], azienda_id: str = "rossi") -> bool:
    """Salva o aggiorna un lotto di raccolta"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    
    lot_id = lot.get("id") or f"car_{datetime.now().strftime('%y%m%d%H%M%S')}"
    ph = "%s" if db_type == "postgres" else "?"
    
    sql = f"""
        INSERT INTO carichi_raccolta (
            id, azienda_id, timestamp, campo, coltura, unita, contenitore, 
            kg_stimati, stato, operaio, username, tipo_canale, testo_trascritto, note
        ) VALUES ({','.join([ph]*14)})
        ON CONFLICT(id) DO UPDATE SET
            unita = EXCLUDED.unita,
            contenitore = EXCLUDED.contenitore,
            kg_stimati = EXCLUDED.kg_stimati,
            note = EXCLUDED.note,
            stato = EXCLUDED.stato;
    """
    
    params = (
        lot_id,
        azienda_id,
        lot.get("timestamp") or datetime.now().isoformat(),
        lot.get("campo", "Campo 1"),
        lot.get("coltura", "Coltura"),
        int(lot.get("unita", 0)),
        lot.get("contenitore", "casse"),
        float(lot.get("kgStimati", lot.get("kg_stimati", 0))),
        lot.get("stato", "In Viaggio Verso Magazzino"),
        lot.get("operaio", "Caposquadra"),
        lot.get("username", ""),
        lot.get("tipoCanale", lot.get("tipo_canale", "text")),
        lot.get("testoTrascritto", lot.get("testo_trascritto", "")),
        lot.get("note", "")
    )
    
    cursor.execute(sql, params)
    conn.commit()
    conn.close()
    return True

def get_harvest_lots(azienda_id: str = "rossi") -> List[Dict[str, Any]]:
    """Recupera tutti i carichi registrati per l'azienda ordinati dal più recente"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    
    ph = "%s" if db_type == "postgres" else "?"
    sql = f"SELECT * FROM carichi_raccolta WHERE azienda_id = {ph} ORDER BY timestamp DESC, created_at DESC"
    cursor.execute(sql, (azienda_id,))
    
    rows = cursor.fetchall()
    lots = []
    for r in rows:
        d = dict(r)
        lots.append({
            "id": d["id"],
            "timestamp": d["timestamp"],
            "campo": d["campo"],
            "coltura": d["coltura"],
            "unita": d["unita"],
            "contenitore": d["contenitore"],
            "kgStimati": float(d["kg_stimati"] or 0),
            "stato": d["stato"],
            "operaio": d["operaio"],
            "username": d["username"],
            "tipoCanale": d["tipo_canale"],
            "testoTrascritto": d["testo_trascritto"],
            "note": d["note"]
        })
    conn.close()
    return lots

def update_harvest_lot(lot_id: str, updates: Dict[str, Any], azienda_id: str = "rossi") -> bool:
    """Modifica i valori registrati di un lotto esistente"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    unita = updates.get("unita")
    contenitore = updates.get("contenitore")
    kg_stimati = updates.get("kgStimati", updates.get("kg_stimati"))
    note = updates.get("note")
    
    sql = f"""
        UPDATE carichi_raccolta 
        SET unita = COALESCE({ph}, unita),
            contenitore = COALESCE({ph}, contenitore),
            kg_stimati = COALESCE({ph}, kg_stimati),
            note = COALESCE({ph}, note)
        WHERE id = {ph} AND azienda_id = {ph}
    """
    cursor.execute(sql, (unita, contenitore, kg_stimati, note, lot_id, azienda_id))
    conn.commit()
    affected = cursor.rowcount > 0
    conn.close()
    return affected

def delete_harvest_lot(lot_id: str, azienda_id: str = "rossi") -> bool:
    """Elimina definitivamente un singolo carico registrato"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    cursor.execute(f"DELETE FROM carichi_raccolta WHERE id = {ph} AND azienda_id = {ph}", (lot_id, azienda_id))
    conn.commit()
    affected = cursor.rowcount > 0
    conn.close()
    return affected

def clear_all_harvest_lots(azienda_id: str = "rossi") -> bool:
    """Cancella tutti i lotti registrati dell'azienda"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    cursor.execute(f"DELETE FROM carichi_raccolta WHERE azienda_id = {ph}", (azienda_id,))
    cursor.execute(f"DELETE FROM telegram_messaggi WHERE azienda_id = {ph}", (azienda_id,))
    conn.commit()
    conn.close()
    return True


def clear_harvest_lots_for_field(
    campo: str,
    azienda_id: str = "rossi",
    lot_ids: Optional[List[str]] = None,
) -> int:
    """Cancella tutti i lotti registrati per uno specifico campo dell'azienda."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    deleted = 0

    campo_norm = (campo or "").strip().lower().replace(" ", "").lstrip("@")
    if campo_norm:
        cursor.execute(
            f"DELETE FROM carichi_raccolta WHERE azienda_id = {ph} AND LOWER(REPLACE(REPLACE(TRIM(campo), ' ', ''), '@', '')) = {ph}",
            (azienda_id, campo_norm),
        )
        deleted += max(0, cursor.rowcount or 0)

    clean_ids = [str(x).strip() for x in (lot_ids or []) if str(x or "").strip()]
    if clean_ids:
        placeholders = ",".join([ph] * len(clean_ids))
        cursor.execute(
            f"DELETE FROM carichi_raccolta WHERE azienda_id = {ph} AND id IN ({placeholders})",
            tuple([azienda_id] + clean_ids),
        )
        deleted += max(0, cursor.rowcount or 0)

    conn.commit()
    conn.close()
    return deleted


def clear_telegram_feed_messages(
    azienda_id: str = "rossi",
    msg_ids: Optional[List[str]] = None,
    campo: str = "",
) -> int:
    """Cancella i messaggi della chat Telegram dal database (filtrati per id/campo o tutti se non specificato)."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    deleted = 0

    clean_ids = [str(x).strip() for x in (msg_ids or []) if str(x or "").strip()]
    campo_norm = (campo or "").strip().lower().replace(" ", "").lstrip("@")

    if clean_ids:
        placeholders = ",".join([ph] * len(clean_ids))
        cursor.execute(
            f"DELETE FROM telegram_messaggi WHERE azienda_id = {ph} AND id IN ({placeholders})",
            tuple([azienda_id] + clean_ids),
        )
        deleted += max(0, cursor.rowcount or 0)

    if campo_norm:
        cursor.execute(
            f"DELETE FROM telegram_messaggi WHERE azienda_id = {ph} AND LOWER(REPLACE(REPLACE(TRIM(campo), ' ', ''), '@', '')) = {ph}",
            (azienda_id, campo_norm),
        )
        deleted += max(0, cursor.rowcount or 0)

    if not clean_ids and not campo_norm:
        cursor.execute(f"DELETE FROM telegram_messaggi WHERE azienda_id = {ph}", (azienda_id,))
        deleted += max(0, cursor.rowcount or 0)

    conn.commit()
    conn.close()
    return deleted

def save_telegram_feed_message(m: Dict[str, Any], azienda_id: str = "rossi") -> bool:
    """Salva un messaggio o nota vocale nel log persistente"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    msg_id = m.get("id") or f"tg_{int(datetime.now().timestamp()*1000)}"
    sql = f"""
        INSERT INTO telegram_messaggi (
            id, azienda_id, timestamp, role, sender, username, type,
            text, ai_summary, intent, reply, campo, prodotto, quantita, kg
        ) VALUES ({','.join([ph]*15)})
        ON CONFLICT(id) DO NOTHING;
    """
    params = (
        msg_id,
        azienda_id,
        m.get("timestamp") or datetime.now().isoformat(),
        m.get("role", "campo"),
        m.get("sender", "Operaio"),
        m.get("username", ""),
        m.get("type", "text"),
        m.get("text", ""),
        m.get("aiSummary", m.get("ai_summary", "")),
        m.get("intent", "info"),
        m.get("reply", ""),
        m.get("campo", ""),
        m.get("prodotto", ""),
        m.get("quantita", ""),
        float(m.get("kg", 0))
    )
    cursor.execute(sql, params)
    conn.commit()
    conn.close()
    return True

def get_telegram_feed_messages(azienda_id: str = "rossi", limit: int = 150) -> List[Dict[str, Any]]:
    """Recupera lo storico dei messaggi salvati nel DB"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    sql = f"SELECT * FROM telegram_messaggi WHERE azienda_id = {ph} ORDER BY created_at DESC LIMIT {limit}"
    cursor.execute(sql, (azienda_id,))
    rows = cursor.fetchall()
    
    feed = []
    for r in rows:
        d = dict(r)
        feed.append({
            "id": d["id"],
            "timestamp": d["timestamp"],
            "role": d["role"],
            "sender": d["sender"],
            "username": d["username"],
            "type": d["type"],
            "text": d["text"],
            "aiSummary": d["ai_summary"],
            "intent": d["intent"],
            "reply": d["reply"],
            "campo": d["campo"],
            "prodotto": d["prodotto"],
            "quantita": d["quantita"],
            "kg": float(d["kg"] or 0)
        })
    conn.close()
    return feed


def create_password_reset_token(token_hash: str, azienda_id: str, email: str, expires_at_iso: str) -> bool:
    """Salva l'hash SHA-256 di un token di reset password monouso."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    # Invalida eventuali token precedenti non usati della stessa azienda
    cursor.execute(f"UPDATE password_reset_tokens SET used = 1 WHERE azienda_id = {ph} AND used = 0", (azienda_id,))
    cursor.execute(
        f"INSERT INTO password_reset_tokens (token_hash, azienda_id, email, expires_at, used) VALUES ({ph}, {ph}, {ph}, {ph}, 0)",
        (token_hash, azienda_id, email.lower().strip(), expires_at_iso),
    )
    conn.commit()
    conn.close()
    return True


def verify_password_reset_token(token_hash: str) -> Optional[Dict[str, Any]]:
    """Verifica se il token di reset esiste, non è usato e non è scaduto."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    if db_type == "postgres":
        from psycopg2.extras import RealDictCursor
        cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        f"SELECT token_hash, azienda_id, email, expires_at, used FROM password_reset_tokens WHERE token_hash = {ph}",
        (token_hash,),
    )
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    rec = dict(row)
    if int(rec.get("used") or 0) != 0:
        return None
    try:
        exp = datetime.fromisoformat(rec["expires_at"])
        if datetime.utcnow() > exp:
            return None
    except Exception:
        return None
    return rec


def consume_password_reset_token(token_hash: str) -> bool:
    """Marca il token come utilizzato."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cursor.execute(f"UPDATE password_reset_tokens SET used = 1 WHERE token_hash = {ph}", (token_hash,))
    conn.commit()
    conn.close()
    return True


def create_telegram_invite(
    code: str,
    azienda_id: str,
    role_key: str,
    nome: str,
    telefono: str = "",
    ruolo: str = "",
    campo_assegnato: str = "",
    contact_id: str = "",
    contact_source: str = "personale",
    created_by: str = "",
    expires_at_iso: str = "",
) -> bool:
    """Salva un invito personale monouso per Telegram (collegato a canale/campo/telefono)."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cursor.execute(
        f"""
        INSERT INTO telegram_invites (
            code, azienda_id, role_key, contact_id, contact_source,
            nome, telefono, ruolo, campo_assegnato, created_by, used, expires_at
        ) VALUES ({','.join([ph]*12)})
        """,
        (
            code, azienda_id, role_key, contact_id or "", contact_source or "personale",
            nome, telefono or "", ruolo or "", campo_assegnato or "", created_by or "", 0, expires_at_iso
        ),
    )
    conn.commit()
    conn.close()
    return True


def get_telegram_invite(code: str) -> Optional[Dict[str, Any]]:
    """Recupera un invito Telegram se valido, non usato e non scaduto."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    if db_type == "postgres":
        from psycopg2.extras import RealDictCursor
        cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(f"SELECT * FROM telegram_invites WHERE code = {ph}", (code.strip(),))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    rec = dict(row)
    if int(rec.get("used") or 0) != 0:
        return None
    try:
        if rec.get("expires_at") and datetime.utcnow() > datetime.fromisoformat(rec["expires_at"]):
            return None
    except Exception:
        return None
    return rec


def consume_telegram_invite(code: str, chat_id: str) -> bool:
    """Marca un invito Telegram come utilizzato da uno specifico chat_id."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cursor.execute(
        f"UPDATE telegram_invites SET used = 1, used_by_chat_id = {ph} WHERE code = {ph}",
        (str(chat_id), code.strip()),
    )
    conn.commit()
    conn.close()
    return True


def delete_harvest_lot(lot_id: str, azienda_id: str = "rossi") -> bool:
    """Elimina un singolo lotto di raccolta dal database (es. annullamento ultimo carico)."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cursor.execute(
        f"DELETE FROM carichi_raccolta WHERE id = {ph} AND azienda_id = {ph}",
        (lot_id, azienda_id),
    )
    conn.commit()
    conn.close()
    return True


def get_daily_harvest_summary(azienda_id: str, date_prefix: str, campo: Optional[str] = None) -> Dict[str, Any]:
    """Calcola il totale giornaliero (contenitori, kg, numero carichi) dalla tabella carichi_raccolta."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    if db_type == "postgres":
        from psycopg2.extras import RealDictCursor
        cursor = conn.cursor(cursor_factory=RealDictCursor)

    cursor.execute(
        f"SELECT id, campo, coltura, unita, contenitore, kg_stimati, timestamp FROM carichi_raccolta WHERE azienda_id = {ph} AND timestamp LIKE {ph}",
        (azienda_id, f"{date_prefix}%"),
    )
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()

    total_units = 0
    total_kg = 0.0
    total_loads = len(rows)
    field_units = 0
    field_kg = 0.0
    field_loads = 0
    by_container: Dict[str, int] = {}
    field_by_container: Dict[str, int] = {}

    campo_low = (campo or "").strip().lower()
    for r in rows:
        u = int(r.get("unita") or 0)
        kg = float(r.get("kg_stimati") or 0.0)
        cont = (r.get("contenitore") or "casse").strip()
        total_units += u
        total_kg += kg
        by_container[cont] = by_container.get(cont, 0) + u
        if campo_low and str(r.get("campo") or "").strip().lower() == campo_low:
            field_units += u
            field_kg += kg
            field_loads += 1
            field_by_container[cont] = field_by_container.get(cont, 0) + u

    return {
        "date": date_prefix,
        "total_units": total_units,
        "total_kg": round(total_kg, 1),
        "total_loads": total_loads,
        "by_container": by_container,
        "field_units": field_units,
        "field_kg": round(field_kg, 1),
        "field_loads": field_loads,
        "field_by_container": field_by_container,
    }
