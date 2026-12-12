import asyncio
import hashlib
import json
import math
import os
import re
import secrets
import shutil
import time
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
from fastapi import FastAPI, Request, Response, HTTPException, Depends, Header, BackgroundTasks
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import bcrypt
from jose import jwt, JWTError

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Carica eventuali variabili dal file .env locale se non già presenti nell'ambiente
_env_path = os.path.join(BASE_DIR, ".env")
if os.path.exists(_env_path):
    with open(_env_path, "r", encoding="utf-8") as _ef:
        for _line in _ef:
            _line = _line.strip()
            if not _line or _line.startswith("#") or "=" not in _line:
                continue
            _k, _v = _line.split("=", 1)
            _k = _k.strip()
            _v = _v.strip().strip('"').strip("'")
            if _k and _k not in os.environ:
                os.environ[_k] = _v

import database
import email_service

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(password: str, pwd_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), pwd_hash.encode("utf-8"))
    except Exception:
        return False

AZIENDE_DATA_DIR = os.path.join(BASE_DIR, "aziende_data")
REGISTRY_PATH = os.path.join(BASE_DIR, "aziende_registry.json")

# Variabili d'ambiente configurabili (file .env o systemd)
SECRET_KEY = os.environ.get("SECRET_KEY", "agriai_super_secret_jwt_key_2026_enterprise")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30
SUPERADMIN_PASSWORD = os.environ.get("SUPERADMIN_PASSWORD", "AdminSicuro2026!")

os.makedirs(AZIENDE_DATA_DIR, exist_ok=True)

# Schema dati di base da replicare per le nuove aziende
TEMPLATE_STATE_PATH = os.path.join(BASE_DIR, "dati_azienda_agriagent.json")
TEMPLATE_PLANTING_PATH = os.path.join(BASE_DIR, "parametri_piantumazione.json")

def load_registry() -> dict:
    if os.path.exists(REGISTRY_PATH):
        try:
            with open(REGISTRY_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {"aziende": {}}
    # Inizializza con l'azienda principale demo
    default_registry = {
        "aziende": {
            "rossi": {
                "id": "rossi",
                "nome": "Azienda Agricola Rossi",
                "username": "rossi@agricola.it",
                "password_hash": hash_password("rossi2026"),
                "createdAt": datetime.now().strftime("%Y-%m-%d %H:%M"),
                "botCentraleToken": "",
                "botCampoToken": "",
                "botMagazzinoToken": ""
            }
        }
    }
    save_registry(default_registry)
    # Copia dati iniziali per rossi
    rossi_dir = os.path.join(AZIENDE_DATA_DIR, "rossi")
    os.makedirs(rossi_dir, exist_ok=True)
    if os.path.exists(TEMPLATE_STATE_PATH):
        shutil.copy(TEMPLATE_STATE_PATH, os.path.join(rossi_dir, "dati_azienda_agriagent.json"))
    if os.path.exists(TEMPLATE_PLANTING_PATH):
        shutil.copy(TEMPLATE_PLANTING_PATH, os.path.join(rossi_dir, "parametri_piantumazione.json"))
    return default_registry

def save_registry(reg: dict):
    with open(REGISTRY_PATH, "w", encoding="utf-8") as f:
        json.dump(reg, f, indent=2, ensure_ascii=False)

def build_empty_company_state(company_profile: Optional[dict] = None, nome_azienda: str = "", email_azienda: str = "") -> dict:
    """Costruisce uno stato gestionale completamente pulito/vuoto con la Ragione Sociale precompilata."""
    cp = dict(company_profile or {})
    rag = cp.get("ragioneSociale") or nome_azienda or "Nuova Azienda Agricola"
    now_iso = datetime.now().astimezone().isoformat(timespec="seconds")
    today_str = datetime.now().strftime("%Y-%m-%d")

    full_profile = {
        "ragioneSociale": rag,
        "formaGiuridica": cp.get("formaGiuridica", ""),
        "partitaIva": cp.get("partitaIva", ""),
        "codiceFiscale": cp.get("codiceFiscale", ""),
        "codiceSdi": cp.get("codiceSdi", ""),
        "pec": cp.get("pec", ""),
        "indirizzo": cp.get("indirizzo", ""),
        "cap": cp.get("cap", ""),
        "comune": cp.get("comune", ""),
        "provincia": cp.get("provincia", ""),
        "telefono": cp.get("telefono", ""),
        "email": cp.get("email") or email_azienda or "",
        "ateco": cp.get("ateco", ""),
        "regimeFiscale": cp.get("regimeFiscale", ""),
        "banca": cp.get("banca", ""),
        "iban": cp.get("iban", ""),
        "bicSwift": cp.get("bicSwift", ""),
        "fatturazioneIngresso": {
            "canaleRicezione": "SDI & PEC Integrata",
            "pagamentoPredefinito": "Bonifico Bancario 30/60 gg d.f.f.m.",
            "splitPayment": False,
            "centroCostoAuto": True,
            "fornitoriPrincipali": []
        },
        "fatturazioneUscita": {
            "sezionale": "1/AGRI",
            "formatoXml": "FatturaPA B2B XML (FPR12)",
            "aliquotaPredefinita": "4% (Tab. A, Parte II, DPR 633/72 - Ortaggi Freschi)",
            "normativaDeperibili": "Termini ex D.Lgs. 198/2021 (30 giorni merci deperibili)",
            "terminiPagamentoDeperibili": "30 giorni data fattura",
            "terminiNonDeperibili": "60 giorni fine mese",
            "allegatoDdtObbligatorio": True,
            "clientiPrincipali": []
        }
    }

    return {
        "schemaVersion": 1,
        "updatedAt": now_iso,
        "refDate": today_str,
        "isEmptyInitialized": True,
        "companyProfile": full_profile,
        "farmFields": [],
        "harvests": [],
        "dismissedAlerts": [],
        "trucks": {},
        "telegramBots": {
            "botCentrale": {"name": "", "token": "", "chatId": "", "active": False, "webhookActive": False},
            "botCampo": {"name": "", "token": "", "chatId": "", "active": False},
            "botMagazzino": {"name": "", "token": "", "chatId": "", "active": False},
            "botCommerciale": {"name": "", "token": "", "chatId": "", "active": False},
            "botTitolare": {"name": "", "token": "", "chatId": "", "active": False},
            "ownerTelegram": "",
            "extraContacts": [],
            "revokedContacts": []
        },
        "lottiRaccolto": [],
        "telegramFeed": [],
        "personale": [],
        "capisquadra": []
    }


def init_empty_company_files(azienda_id: str, company_profile: Optional[dict] = None, nome_azienda: str = "", email_azienda: str = ""):
    """Inizializza la cartella isolata di una nuova azienda con stato vuoto + Ragione Sociale precompilata."""
    cdir = os.path.join(AZIENDE_DATA_DIR, azienda_id)
    os.makedirs(cdir, exist_ok=True)
    state_file = os.path.join(cdir, "dati_azienda_agriagent.json")
    planting_file = os.path.join(cdir, "parametri_piantumazione.json")
    empty_state = build_empty_company_state(company_profile, nome_azienda=nome_azienda, email_azienda=email_azienda)
    with open(state_file, "w", encoding="utf-8") as f:
        json.dump(empty_state, f, indent=2, ensure_ascii=False)
    with open(planting_file, "w", encoding="utf-8") as f:
        json.dump({"schemaVersion": 1, "updatedAt": empty_state["updatedAt"], "refDate": empty_state["refDate"], "crops": []}, f, indent=2, ensure_ascii=False)
    return state_file, planting_file


def generate_unique_company_id(ragione_sociale: str, reg: dict) -> str:
    """Genera un ID azienda alfanumerico univoco a partire dalla Ragione Sociale."""
    base = re.sub(r"[^a-z0-9]+", "", (ragione_sociale or "").lower())[:18]
    if not base or len(base) < 3:
        base = "azienda"
    aziende = reg.get("aziende", {})
    if base not in aziende:
        return base
    idx = 2
    while f"{base}{idx}" in aziende:
        idx += 1
    return f"{base}{idx}"


def get_company_paths(azienda_id: str):
    cdir = os.path.join(AZIENDE_DATA_DIR, azienda_id)
    os.makedirs(cdir, exist_ok=True)
    state_file = os.path.join(cdir, "dati_azienda_agriagent.json")
    planting_file = os.path.join(cdir, "parametri_piantumazione.json")
    if not os.path.exists(state_file):
        if azienda_id == "rossi" and os.path.exists(TEMPLATE_STATE_PATH):
            shutil.copy(TEMPLATE_STATE_PATH, state_file)
        else:
            reg = load_registry()
            az = reg.get("aziende", {}).get(azienda_id, {})
            init_empty_company_files(
                azienda_id,
                company_profile=az.get("companyProfile"),
                nome_azienda=az.get("nome", ""),
                email_azienda=az.get("username", ""),
            )
    if not os.path.exists(planting_file):
        if azienda_id == "rossi" and os.path.exists(TEMPLATE_PLANTING_PATH):
            shutil.copy(TEMPLATE_PLANTING_PATH, planting_file)
        else:
            with open(planting_file, "w", encoding="utf-8") as f:
                json.dump({"schemaVersion": 1, "updatedAt": datetime.now().isoformat(), "crops": []}, f, indent=2, ensure_ascii=False)
    return state_file, planting_file

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def get_current_company(request: Request) -> Optional[dict]:
    token = request.cookies.get("agriai_session")
    if not token:
        # Controlla eventuale header Authorization
        auth_hdr = request.headers.get("Authorization")
        if auth_hdr and auth_hdr.startswith("Bearer "):
            token = auth_hdr.split(" ")[1]
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        azienda_id = payload.get("sub")
        if not azienda_id:
            return None
        reg = load_registry()
        az = reg.get("aziende", {}).get(azienda_id)
        if not az:
            return None
        # Permette anteprima/collaudo dal SuperAdmin anche su aziende in stato 'pending'
        if az.get("status", "active") != "active" and not payload.get("impersonated_by_superadmin"):
            return None
        return az
    except JWTError:
        return None

app = FastAPI(title="AiGrario Enterprise Platform")

# Versione asset dinamica (cambia automaticamente a ogni deploy su Render o riavvio)
APP_ASSET_VERSION = (os.environ.get("RENDER_GIT_COMMIT") or str(int(datetime.utcnow().timestamp())))[:12]

@app.middleware("http")
async def add_no_cache_for_assets(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/settori_dashboard/"):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response

# Monta file statici per le cartelle della dashboard e avatar bot
if os.path.exists(os.path.join(BASE_DIR, "settori_dashboard")):
    app.mount("/settori_dashboard", StaticFiles(directory=os.path.join(BASE_DIR, "settori_dashboard")), name="settori")
if os.path.exists(os.path.join(BASE_DIR, "bot_avatars")):
    app.mount("/bot_avatars", StaticFiles(directory=os.path.join(BASE_DIR, "bot_avatars")), name="bot_avatars")

@app.get("/favicon.ico", include_in_schema=False)
async def serve_favicon():
    ico_path = os.path.join(BASE_DIR, "bot_avatars", "favicon.ico")
    if os.path.exists(ico_path):
        return FileResponse(ico_path, media_type="image/x-icon")
    png_path = os.path.join(BASE_DIR, "bot_avatars", "favicon_aigrario.png")
    if os.path.exists(png_path):
        return FileResponse(png_path, media_type="image/png")
    raise HTTPException(status_code=404, detail="Favicon non trovata")

@app.on_event("startup")
def on_startup():
    try:
        database.init_db()
    except Exception as e:
        print(f"[STARTUP] Inizializzazione DB: {e}")
    try:
        _run_startup_rbac_sanitization()
    except Exception as e:
        print(f"[STARTUP] Bonifica RBAC iniziale: {e}")

class LoginRequest(BaseModel):
    username: str
    password: str

class RegisterCompanyRequest(BaseModel):
    # 1. Dati Anagrafici & Ragione Sociale
    ragioneSociale: str
    formaGiuridica: Optional[str] = ""
    partitaIva: str
    codiceFiscale: Optional[str] = ""
    # 2. Recapiti Telematici & Fatturazione Elettronica
    codiceSdi: str
    pec: str
    email: str
    telefono: Optional[str] = ""
    # 3. Sede Legale & Operativa
    indirizzo: str
    cap: Optional[str] = ""
    comune: Optional[str] = ""
    provincia: Optional[str] = ""
    # 4. Inquadramento Fiscale & Coordinate Bancarie
    ateco: Optional[str] = ""
    regimeFiscale: Optional[str] = ""
    banca: Optional[str] = ""
    iban: Optional[str] = ""
    # 5. Credenziali di Accesso
    password: str
    confermaPassword: Optional[str] = None

class PasswordResetRequestModel(BaseModel):
    email: str

class PasswordResetConfirmModel(BaseModel):
    token: str
    newPassword: str
    confirmPassword: Optional[str] = None

class RejectCompanyRequest(BaseModel):
    reason: Optional[str] = ""
    sendEmail: Optional[bool] = True

class UpdateCompanyStatusRequest(BaseModel):
    status: str  # "active" | "suspended"

class SendAdminEmailRequest(BaseModel):
    mailbox: Optional[str] = "info"
    toEmail: str
    subject: str
    body: str

class CreateCompanyRequest(BaseModel):
    id: str
    nome: str
    username: str
    password: str
    botCentraleToken: Optional[str] = ""
    botCampoToken: Optional[str] = ""
    botMagazzinoToken: Optional[str] = ""

def require_superadmin(x_master_key: Optional[str]):
    if not x_master_key or x_master_key != SUPERADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Password SuperAdmin non valida")

# --- ROTTE PAGINE WEB ---

@app.get("/", response_class=HTMLResponse)
@app.get("/dashboard", response_class=HTMLResponse)
@app.get("/dashboard_titolare.html", response_class=HTMLResponse)
async def serve_dashboard(request: Request):
    user = get_current_company(request)
    if not user:
        return RedirectResponse(url="/login")
    dash_path = os.path.join(BASE_DIR, "dashboard_titolare.html")
    if os.path.exists(dash_path):
        with open(dash_path, "r", encoding="utf-8") as f:
            html = f.read()
        html = re.sub(
            r'(settori_dashboard/[^"\'\s?]+\.js)(?:\?v=[^"\'\s]*)?',
            rf'\1?v={APP_ASSET_VERSION}',
            html,
        )
        return HTMLResponse(
            content=html,
            headers={"Cache-Control": "no-store, no-cache, must-revalidate"},
        )
    return HTMLResponse("<h1>Dashboard non trovata</h1>", status_code=404)

@app.get("/login", response_class=HTMLResponse)
async def serve_login(request: Request):
    user = get_current_company(request)
    if user:
        return RedirectResponse(url="/")
    login_path = os.path.join(BASE_DIR, "login.html")
    with open(login_path, "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read(), headers={"Cache-Control": "no-store"})

@app.get("/registrazione", response_class=HTMLResponse)
async def serve_register(request: Request):
    user = get_current_company(request)
    if user:
        return RedirectResponse(url="/")
    reg_path = os.path.join(BASE_DIR, "register.html")
    with open(reg_path, "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read(), headers={"Cache-Control": "no-store"})

@app.get("/recupera-password", response_class=HTMLResponse)
@app.get("/reset-password", response_class=HTMLResponse)
async def serve_reset_password():
    rp_path = os.path.join(BASE_DIR, "reset_password.html")
    with open(rp_path, "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read(), headers={"Cache-Control": "no-store"})

@app.get("/superadmin", response_class=HTMLResponse)
async def serve_superadmin():
    sa_path = os.path.join(BASE_DIR, "superadmin.html")
    with open(sa_path, "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read(), headers={"Cache-Control": "no-store"})

@app.get("/organigramma_produttivo.html", response_class=HTMLResponse)
@app.get("/organigramma-produttivo", response_class=HTMLResponse)
async def serve_organigramma_produttivo():
    org_path = os.path.join(BASE_DIR, "organigramma_produttivo.html")
    if os.path.exists(org_path):
        with open(org_path, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read(), headers={"Cache-Control": "no-store"})
    return HTMLResponse("<h1>Organigramma non trovato</h1>", status_code=404)

# --- API AUTENTICAZIONE, REGISTRAZIONE & RECUPERO PASSWORD ---

@app.post("/api/login")
async def api_login(data: LoginRequest, response: Response):
    reg = load_registry()
    username = data.username.strip().lower()
    found_az = None
    for az_id, az in reg.get("aziende", {}).items():
        if az.get("username", "").strip().lower() == username or az.get("id", "").strip().lower() == username:
            found_az = az
            break
    
    if not found_az:
        raise HTTPException(status_code=401, detail="Nome utente o password errati")
    
    # Verifica password
    pwd_hash = found_az.get("password_hash")
    if not verify_password(data.password, pwd_hash):
        raise HTTPException(status_code=401, detail="Nome utente o password errati")

    # Verifica stato di approvazione account
    status = found_az.get("status", "active")
    if status == "pending":
        raise HTTPException(
            status_code=403,
            detail="Il tuo account è in attesa di approvazione da parte dell'amministratore AiGrario. Riceverai un'email non appena verrà attivato."
        )
    if status == "rejected":
        raise HTTPException(
            status_code=403,
            detail="La richiesta di attivazione di questo account non è stata approvata. Contatta info@aigrario.it per assistenza."
        )
    if status == "suspended":
        raise HTTPException(
            status_code=403,
            detail="Questo account è temporaneamente sospeso. Contatta info@aigrario.it."
        )
    
    token = create_access_token({"sub": found_az["id"], "name": found_az["nome"]})
    res = JSONResponse(content={"success": True, "azienda": found_az["nome"], "id": found_az["id"]})
    res.set_cookie(
        key="agriai_session",
        value=token,
        max_age=60 * 60 * 24 * ACCESS_TOKEN_EXPIRE_DAYS,
        httponly=True,
        samesite="lax",
        secure=False
    )
    return res

@app.post("/api/register")
async def api_register(data: RegisterCompanyRequest, background_tasks: BackgroundTasks):
    rag = data.ragioneSociale.strip()
    piva = data.partitaIva.strip().upper()
    sdi = data.codiceSdi.strip().upper()
    pec = data.pec.strip().lower()
    email_addr = data.email.strip().lower()
    indirizzo = data.indirizzo.strip()
    password = data.password or ""

    if not rag or len(rag) < 2:
        raise HTTPException(status_code=400, detail="Inserisci la Ragione Sociale dell'azienda agricola")
    if not piva or len(piva) < 11:
        raise HTTPException(status_code=400, detail="Inserisci una Partita IVA valida")
    if not sdi or len(sdi) != 7:
        raise HTTPException(status_code=400, detail="Il Codice Destinatario SDI deve essere di 7 caratteri (es. M5UXCR1 o 0000000)")
    if not pec or "@" not in pec:
        raise HTTPException(status_code=400, detail="Inserisci un indirizzo PEC valido")
    if not email_addr or "@" not in email_addr or "." not in email_addr.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Inserisci un'email aziendale valida per l'accesso")
    if not indirizzo:
        raise HTTPException(status_code=400, detail="Inserisci l'indirizzo della sede")
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="La password deve contenere almeno 8 caratteri")
    if data.confermaPassword is not None and password != data.confermaPassword:
        raise HTTPException(status_code=400, detail="Le due password non coincidono")

    reg = load_registry()
    for existing in reg.get("aziende", {}).values():
        if (existing.get("username") or "").strip().lower() == email_addr:
            raise HTTPException(status_code=400, detail="Esiste già un account o una richiesta registrata con questa email")
        ex_piva = (existing.get("companyProfile") or {}).get("partitaIva", "").strip().upper()
        if ex_piva and ex_piva == piva:
            raise HTTPException(status_code=400, detail="Esiste già un account o una richiesta registrata con questa Partita IVA")

    cid = generate_unique_company_id(rag, reg)
    profile = {
        "ragioneSociale": rag,
        "formaGiuridica": (data.formaGiuridica or "").strip(),
        "partitaIva": piva,
        "codiceFiscale": (data.codiceFiscale or "").strip().upper(),
        "codiceSdi": sdi,
        "pec": pec,
        "email": email_addr,
        "telefono": (data.telefono or "").strip(),
        "indirizzo": indirizzo,
        "cap": (data.cap or "").strip(),
        "comune": (data.comune or "").strip(),
        "provincia": (data.provincia or "").strip().upper()[:2],
        "ateco": (data.ateco or "").strip(),
        "regimeFiscale": (data.regimeFiscale or "").strip(),
        "banca": (data.banca or "").strip(),
        "iban": (data.iban or "").strip().upper().replace(" ", ""),
    }

    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    reg.setdefault("aziende", {})[cid] = {
        "id": cid,
        "nome": rag,
        "username": email_addr,
        "password_hash": hash_password(password),
        "status": "pending",
        "companyProfile": profile,
        "botCentraleToken": "",
        "botCampoToken": "",
        "botMagazzinoToken": "",
        "createdAt": now_str,
        "approvedAt": None,
    }
    save_registry(reg)

    # Invio contestuale in background: (1) conferma all'utente + (2) notifica all'amministratore
    background_tasks.add_task(email_service.send_registration_received_to_user, profile)
    background_tasks.add_task(email_service.send_registration_alert_to_admin, cid, profile)

    return {
        "success": True,
        "id": cid,
        "status": "pending",
        "message": "Richiesta di registrazione inviata! Controlla la tua email: l'account verrà attivato dopo la verifica dell'amministratore."
    }

@app.post("/api/password-reset/request")
async def api_password_reset_request(data: PasswordResetRequestModel, background_tasks: BackgroundTasks):
    target_email = (data.email or "").strip().lower()
    neutral_msg = "Se l'indirizzo email è registrato su AiGrario, riceverai entro pochi minuti un link per reimpostare la password."
    if not target_email or "@" not in target_email:
        return {"success": True, "message": neutral_msg}

    reg = load_registry()
    found_az = None
    for az in reg.get("aziende", {}).values():
        u = (az.get("username") or "").strip().lower()
        cp_mail = ((az.get("companyProfile") or {}).get("email") or "").strip().lower()
        if target_email in (u, cp_mail):
            found_az = az
            break

    if found_az:
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        expires_at = (datetime.utcnow() + timedelta(minutes=30)).isoformat()
        database.create_password_reset_token(token_hash, found_az["id"], target_email, expires_at)
        send_to = (found_az.get("username") or target_email).strip().lower()
        background_tasks.add_task(
            email_service.send_password_reset_email,
            send_to,
            found_az.get("nome", "Azienda Agricola"),
            raw_token,
        )

    return {"success": True, "message": neutral_msg}

@app.get("/api/password-reset/verify")
async def api_password_reset_verify(token: str = ""):
    raw_token = (token or "").strip()
    if not raw_token:
        return {"valid": False, "detail": "Token mancante"}
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    rec = database.verify_password_reset_token(token_hash)
    if not rec:
        return {"valid": False, "detail": "Il link di recupero è scaduto o già stato utilizzato."}
    return {"valid": True, "email": rec["email"]}

@app.post("/api/password-reset/confirm")
async def api_password_reset_confirm(data: PasswordResetConfirmModel):
    raw_token = (data.token or "").strip()
    new_pwd = data.newPassword or ""
    if len(new_pwd) < 8:
        raise HTTPException(status_code=400, detail="La nuova password deve contenere almeno 8 caratteri")
    if data.confirmPassword is not None and new_pwd != data.confirmPassword:
        raise HTTPException(status_code=400, detail="Le due password non coincidono")

    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    rec = database.verify_password_reset_token(token_hash)
    if not rec:
        raise HTTPException(status_code=400, detail="Link non valido, scaduto o già utilizzato. Richiedi un nuovo recupero password.")

    reg = load_registry()
    az = reg.get("aziende", {}).get(rec["azienda_id"])
    if not az:
        raise HTTPException(status_code=404, detail="Account non trovato")

    az["password_hash"] = hash_password(new_pwd)
    save_registry(reg)
    database.consume_password_reset_token(token_hash)
    return {"success": True, "message": "Password aggiornata con successo! Ora puoi accedere con la nuova password."}

@app.post("/api/logout")
async def api_logout(response: Response):
    res = JSONResponse(content={"success": True})
    res.delete_cookie("agriai_session")
    return res

@app.get("/api/current-user")
async def api_current_user(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    return {"id": user["id"], "nome": user["nome"], "username": user["username"]}

# --- API SUPERADMIN ---

@app.get("/api/superadmin/aziende")
async def api_superadmin_list(x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    reg = load_registry()
    aziende_list = []
    for az_id, az in reg.get("aziende", {}).items():
        # Calcola contatori rapidi di configurazione dallo stato dell'azienda (se esiste)
        fields_cnt = 0
        crops_cnt = 0
        staff_cnt = 0
        bots_cnt = 0
        st_path = os.path.join(AZIENDE_DATA_DIR, az_id, "dati_azienda_agriagent.json")
        if os.path.exists(st_path):
            try:
                with open(st_path, "r", encoding="utf-8") as sf:
                    st_data = json.load(sf)
                fields_cnt = len(st_data.get("farmFields") or [])
                crops_cnt = len(st_data.get("harvests") or [])
                staff_cnt = len(st_data.get("personale") or [])
                tb = st_data.get("telegramBots") or {}
                has_central = any(
                    isinstance(tb.get(k), dict) and (tb[k].get("token") or "").strip()
                    for k in ("botCentrale", "botCampo", "botMagazzino", "botCommerciale", "botTitolare")
                )
                bots_cnt = 1 if has_central else 0
            except Exception:
                pass
        aziende_list.append({
            "id": az["id"],
            "nome": az["nome"],
            "username": az["username"],
            "status": az.get("status", "active"),
            "companyProfile": az.get("companyProfile") or {},
            "createdAt": az.get("createdAt", "-"),
            "approvedAt": az.get("approvedAt"),
            "rejectedReason": az.get("rejectedReason", ""),
            "summary": {
                "fields": fields_cnt,
                "crops": crops_cnt,
                "staff": staff_cnt,
                "bots": bots_cnt,
            }
        })
    # Ordina: prima pending, poi active, poi resto
    order = {"pending": 0, "active": 1, "suspended": 2, "rejected": 3}
    aziende_list.sort(key=lambda x: (order.get(x["status"], 9), x["createdAt"]), reverse=False)
    return {"aziende": aziende_list}

@app.post("/api/superadmin/crea-azienda")
async def api_superadmin_create(data: CreateCompanyRequest, x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    reg = load_registry()
    cid = data.id.strip().lower()
    if not cid or not cid.isalnum():
        raise HTTPException(status_code=400, detail="L'ID azienda deve contenere solo caratteri alfanumerici senza spazi")
    if cid in reg.get("aziende", {}):
        raise HTTPException(status_code=400, detail=f"L'azienda con ID '{cid}' esiste già")

    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    central_tok = (data.botCentraleToken or data.botCampoToken or "").strip()
    new_az = {
        "id": cid,
        "nome": data.nome.strip(),
        "username": data.username.strip().lower(),
        "password_hash": hash_password(data.password),
        "status": "active",
        "companyProfile": {
            "ragioneSociale": data.nome.strip(),
            "email": data.username.strip().lower(),
        },
        "botCentraleToken": central_tok,
        "botCampoToken": data.botCampoToken.strip() if data.botCampoToken else "",
        "botMagazzinoToken": data.botMagazzinoToken.strip() if data.botMagazzinoToken else "",
        "createdAt": now_str,
        "approvedAt": now_str,
    }
    reg["aziende"][cid] = new_az
    save_registry(reg)
    # Inizializza pannello vuoto isolato con Ragione Sociale precompilata
    state_file, _ = init_empty_company_files(cid, company_profile=new_az["companyProfile"], nome_azienda=new_az["nome"], email_azienda=new_az["username"])
    if central_tok and os.path.exists(state_file):
        try:
            with open(state_file, "r", encoding="utf-8") as sf:
                st_init = json.load(sf)
            st_init.setdefault("telegramBots", {}).setdefault("botCentrale", {})["token"] = central_tok
            st_init["telegramBots"]["botCentrale"]["active"] = True
            with open(state_file, "w", encoding="utf-8") as sf:
                json.dump(st_init, sf, indent=2, ensure_ascii=False)
        except Exception:
            pass
    return {"success": True, "azienda": new_az["nome"], "id": cid}

@app.post("/api/superadmin/aziende/{azienda_id}/approva")
async def api_superadmin_approve(azienda_id: str, background_tasks: BackgroundTasks, x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    reg = load_registry()
    az = reg.get("aziende", {}).get(azienda_id)
    if not az:
        raise HTTPException(status_code=404, detail="Azienda non trovata")

    az["status"] = "active"
    az["approvedAt"] = datetime.now().strftime("%Y-%m-%d %H:%M")
    az.pop("rejectedReason", None)
    save_registry(reg)

    # Crea/inizializza lo spazio isolato VUOTO con i 16 campi Ragione Sociale già precompilati
    state_file = os.path.join(AZIENDE_DATA_DIR, azienda_id, "dati_azienda_agriagent.json")
    if not os.path.exists(state_file):
        init_empty_company_files(
            azienda_id,
            company_profile=az.get("companyProfile"),
            nome_azienda=az.get("nome", ""),
            email_azienda=az.get("username", ""),
        )

    background_tasks.add_task(
        email_service.send_account_approved_to_user,
        az["username"],
        az.get("nome", azienda_id),
    )
    return {"success": True, "id": azienda_id, "status": "active", "message": f"Account '{az['nome']}' approvato e attivato! Email di conferma inviata."}

@app.post("/api/superadmin/aziende/{azienda_id}/rifiuta")
async def api_superadmin_reject(azienda_id: str, body: RejectCompanyRequest, background_tasks: BackgroundTasks, x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    reg = load_registry()
    az = reg.get("aziende", {}).get(azienda_id)
    if not az:
        raise HTTPException(status_code=404, detail="Azienda non trovata")

    az["status"] = "rejected"
    az["rejectedReason"] = (body.reason or "").strip()
    save_registry(reg)

    if body.sendEmail:
        background_tasks.add_task(
            email_service.send_account_rejected_to_user,
            az["username"],
            az.get("nome", azienda_id),
            az["rejectedReason"],
        )
    return {"success": True, "id": azienda_id, "status": "rejected", "message": f"Richiesta di '{az['nome']}' rifiutata."}

@app.post("/api/superadmin/aziende/{azienda_id}/stato")
async def api_superadmin_set_status(azienda_id: str, body: UpdateCompanyStatusRequest, x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    if body.status not in ("active", "suspended"):
        raise HTTPException(status_code=400, detail="Stato non valido (usa 'active' o 'suspended')")
    reg = load_registry()
    az = reg.get("aziende", {}).get(azienda_id)
    if not az:
        raise HTTPException(status_code=404, detail="Azienda non trovata")
    az["status"] = body.status
    save_registry(reg)
    return {"success": True, "id": azienda_id, "status": body.status}

@app.post("/api/superadmin/test-email")
async def api_superadmin_test_email(x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    ok, msg = email_service.send_test_email()
    if not ok:
        raise HTTPException(status_code=500, detail=msg)
    return {"success": True, "message": f"Email di test inviata con successo a {email_service.get_admin_email()}!"}

# --- API SUPERADMIN: CONFIGURATORE STRUTTURA AZIENDA & ANTEPRIMA CLIENTE ---

@app.get("/api/superadmin/catalogo-colture")
async def api_superadmin_crop_catalog(x_master_key: Optional[str] = Header(None)):
    """Restituisce il catalogo colture master (sesti, contenitori, pesi, prezzi) dal template."""
    require_superadmin(x_master_key)
    crops = []
    if os.path.exists(TEMPLATE_STATE_PATH):
        try:
            with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
                tpl = json.load(f)
            for h in tpl.get("harvests") or []:
                item = dict(h)
                item["fields"] = []  # Rimuove eventuali assegnazioni di Rossi
                crops.append(item)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Errore lettura catalogo colture: {e}")
    return {"crops": crops}


@app.get("/api/superadmin/aziende/{azienda_id}/config")
async def api_superadmin_get_company_config(azienda_id: str, x_master_key: Optional[str] = Header(None)):
    """Carica lo stato completo di un'azienda (anche se 'pending') per il Configuratore SuperAdmin."""
    require_superadmin(x_master_key)
    reg = load_registry()
    az = reg.get("aziende", {}).get(azienda_id)
    if not az:
        raise HTTPException(status_code=404, detail="Azienda non trovata")

    state_file, _ = get_company_paths(azienda_id)
    with open(state_file, "r", encoding="utf-8") as f:
        st = json.load(f)

    # Garantisce che la struttura companyProfile abbia i dati del registry se mancanti
    if not st.get("companyProfile") and az.get("companyProfile"):
        st["companyProfile"] = az["companyProfile"]

    return {
        "azienda": {
            "id": az["id"],
            "nome": az["nome"],
            "username": az["username"],
            "status": az.get("status", "active"),
            "createdAt": az.get("createdAt", "-"),
            "approvedAt": az.get("approvedAt"),
        },
        "state": st,
    }


@app.put("/api/superadmin/aziende/{azienda_id}/config")
async def api_superadmin_save_company_config(azienda_id: str, request: Request, x_master_key: Optional[str] = Header(None)):
    """Salva la configurazione completa dell'azienda (Colture, Campi, Personale, Bot Telegram, Ragione Sociale)."""
    require_superadmin(x_master_key)
    reg = load_registry()
    az = reg.get("aziende", {}).get(azienda_id)
    if not az:
        raise HTTPException(status_code=404, detail="Azienda non trovata")

    body = await request.json()
    state_file, planting_file = get_company_paths(azienda_id)
    with open(state_file, "r", encoding="utf-8") as f:
        st = json.load(f)

    # Aggiorna solo le sezioni fornite preservando lotti/feed esistenti dell'azienda
    if isinstance(body.get("companyProfile"), dict):
        merged_cp = dict(st.get("companyProfile") or {})
        merged_cp.update(body["companyProfile"])
        st["companyProfile"] = merged_cp
        az["companyProfile"] = {
            k: merged_cp.get(k, "")
            for k in (
                "ragioneSociale", "formaGiuridica", "partitaIva", "codiceFiscale",
                "codiceSdi", "pec", "email", "telefono", "indirizzo", "cap",
                "comune", "provincia", "ateco", "regimeFiscale", "banca", "iban"
            )
        }
        _old_rag = str(az.get("nome") or "").strip()
        if merged_cp.get("ragioneSociale"):
            _new_rag = merged_cp["ragioneSociale"].strip()
            az["nome"] = _new_rag
            if _new_rag and _new_rag != _old_rag:
                _tb = st.get("telegramBots") if isinstance(st.get("telegramBots"), dict) else {}
                _tok_b = str((_tb.get("botCampo") or {}).get("token") or (_tb.get("botMagazzino") or {}).get("token") or "").strip()
                if _tok_b:
                    try:
                        asyncio.create_task(sync_telegram_bot_branding(_tok_b, "botCampo", _new_rag))
                    except Exception:
                        pass

    if isinstance(body.get("harvests"), list):
        st["harvests"] = body["harvests"]

    if isinstance(body.get("farmFields"), list):
        st["farmFields"] = body["farmFields"]

    # Ri-indicizza harvests[].fields a partire da farmFields[].harvestCycles
    if isinstance(st.get("harvests"), list) and isinstance(st.get("farmFields"), list):
        by_crop = {c.get("id"): c for c in st["harvests"] if isinstance(c, dict)}
        for c in st["harvests"]:
            if isinstance(c, dict):
                c["fields"] = []
        for ff in st["farmFields"]:
            if not isinstance(ff, dict):
                continue
            for cy in ff.get("harvestCycles") or []:
                cid = cy.get("cropId")
                if cid in by_crop:
                    by_crop[cid]["fields"].append({
                        "fieldId": ff.get("id"),
                        "name": ff.get("name"),
                        "type": ff.get("type", "Pieno Campo"),
                        "sqm": ff.get("sqm", 0),
                        "cycleId": cy.get("id"),
                        "startDate": cy.get("startDate", ""),
                        "harvestWeeks": cy.get("harvestWeeks", 8),
                        "endDate": cy.get("endDate", ""),
                    })

    if isinstance(body.get("personale"), list):
        clean_pers = [p for p in body["personale"] if isinstance(p, dict) and not ("personale" in p and "nome" not in p)]
        st["personale"] = clean_pers
        # Sincronizza capisquadra con il personale di reparto 'campo'
        st["capisquadra"] = [p for p in clean_pers if p.get("reparto") == "campo"]

    if isinstance(body.get("telegramBots"), dict):
        merged_tb = dict(st.get("telegramBots") or {})
        merged_tb.update(body["telegramBots"])
        st["telegramBots"] = merged_tb
        # Sincronizza il token centrale (e i legacy) nel registry per il routing dei webhook
        bcent = merged_tb.get("botCentrale") or {}
        bc = merged_tb.get("botCampo") or {}
        bm = merged_tb.get("botMagazzino") or {}
        bcom = merged_tb.get("botCommerciale") or {}
        bt = merged_tb.get("botTitolare") or {}
        az["botCentraleToken"] = (bcent.get("token") or bc.get("token") or "").strip()
        az["botCampoToken"] = (bc.get("token") or "").strip()
        az["botMagazzinoToken"] = (bm.get("token") or "").strip()
        az["botCommercialeToken"] = (bcom.get("token") or "").strip()
        az["botTitolareToken"] = (bt.get("token") or "").strip()

    if isinstance(body.get("magazzinoSetup"), dict):
        st["magazzinoSetup"] = body["magazzinoSetup"]

    now_iso = datetime.now().astimezone().isoformat(timespec="seconds")
    st["updatedAt"] = now_iso
    st["isEmptyInitialized"] = True

    with open(state_file, "w", encoding="utf-8") as f:
        json.dump(st, f, indent=2, ensure_ascii=False)

    try:
        from server_agriagent import extract_planting_payload
        planting_payload = extract_planting_payload(st)
        with open(planting_file, "w", encoding="utf-8") as pf:
            json.dump(planting_payload, pf, indent=2, ensure_ascii=False)
    except Exception:
        pass

    save_registry(reg)
    return {"success": True, "updatedAt": now_iso, "message": f"Configurazione di '{az['nome']}' salvata e sincronizzata!"}


@app.post("/api/superadmin/aziende/{azienda_id}/attiva-webhook")
async def api_superadmin_activate_webhook(azienda_id: str, request: Request, x_master_key: Optional[str] = Header(None)):
    """Attiva un Webhook Telegram su https://app.aigrario.it per un bot di una specifica azienda direttamente dal SuperAdmin."""
    require_superadmin(x_master_key)
    reg = load_registry()
    az = reg.get("aziende", {}).get(azienda_id)
    if not az:
        raise HTTPException(status_code=404, detail="Azienda non trovata")

    body = await request.json()
    role_key = (body.get("roleKey") or "botCentrale").strip()
    token = (body.get("token") or "").strip()
    bot_name = (body.get("name") or "").strip()
    if role_key not in ("botCentrale", "botCampo", "botMagazzino", "botCommerciale", "botTitolare"):
        raise HTTPException(status_code=400, detail="Canale bot non valido")
    if not token or ":" not in token:
        raise HTTPException(status_code=400, detail="Token Telegram non valido (deve contenere ':')")

    # Salva subito il token nello stato dell'azienda e nel registry
    state_file, _ = get_company_paths(azienda_id)
    with open(state_file, "r", encoding="utf-8") as f:
        st = json.load(f)
    tb = st.setdefault("telegramBots", {})
    bot_cfg = dict(tb.get(role_key) or {})
    bot_cfg["token"] = token
    if bot_name:
        bot_cfg["name"] = bot_name
    bot_cfg["active"] = True
    bot_cfg["webhookActive"] = True
    tb[role_key] = bot_cfg
    with open(state_file, "w", encoding="utf-8") as f:
        json.dump(st, f, indent=2, ensure_ascii=False)

    az[f"{role_key}Token"] = token
    if role_key == "botCentrale":
        az["botCentraleToken"] = token
    save_registry(reg)

    base_url = email_service.get_public_base_url()
    webhook_url = f"{base_url}/api/webhook/telegram/{token}"
    set_url = f"https://api.telegram.org/bot{token}/setWebhook?url={webhook_url}"
    me_url = f"https://api.telegram.org/bot{token}/getMe"

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            res = await client.get(set_url)
            data = res.json()
            bot_username = bot_name
            try:
                me_res = await client.get(me_url)
                me_data = me_res.json()
                if me_data.get("ok") and me_data.get("result", {}).get("username"):
                    bot_username = "@" + me_data["result"]["username"]
                    tb[role_key]["name"] = bot_username
                    with open(state_file, "w", encoding="utf-8") as f:
                        json.dump(st, f, indent=2, ensure_ascii=False)
            except Exception:
                pass
            if data.get("ok"):
                company_name = _resolve_company_brand_name(azienda_id, az)
                branding = await sync_telegram_bot_branding(token, role_key, company_name)
                return {
                    "success": True,
                    "webhook_url": webhook_url,
                    "botUsername": bot_username,
                    "branding": branding,
                    "message": f"Webhook e identità bot ({branding.get('displayName') or role_key}) attivati su {base_url}!",
                }
            return {"success": False, "error": data.get("description", "Errore impostazione webhook")}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore di connessione a Telegram: {e}")


@app.post("/api/superadmin/aziende/{azienda_id}/impersona")
async def api_superadmin_impersonate(azienda_id: str, x_master_key: Optional[str] = Header(None)):
    """Crea una sessione temporanea (4h) per aprire la Dashboard reale dell'azienda in anteprima dal SuperAdmin."""
    require_superadmin(x_master_key)
    reg = load_registry()
    az = reg.get("aziende", {}).get(azienda_id)
    if not az:
        raise HTTPException(status_code=404, detail="Azienda non trovata")

    # Assicura che i file di stato dell'azienda esistano
    get_company_paths(azienda_id)

    expire = datetime.utcnow() + timedelta(hours=4)
    token = jwt.encode(
        {
            "sub": az["id"],
            "name": az["nome"],
            "impersonated_by_superadmin": True,
            "exp": expire,
        },
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    res = JSONResponse(content={"success": True, "azienda": az["nome"], "id": az["id"], "redirect": "/"})
    res.set_cookie(
        key="agriai_session",
        value=token,
        max_age=60 * 60 * 4,
        httponly=True,
        samesite="lax",
        secure=False,
    )
    return res


@app.post("/api/superadmin/aziende/{azienda_id}/reset-password-manuale")
async def api_superadmin_manual_password(azienda_id: str, request: Request, x_master_key: Optional[str] = Header(None)):
    """Consente al SuperAdmin di reimpostare manualmente la password di un'azienda."""
    require_superadmin(x_master_key)
    body = await request.json()
    new_pwd = (body.get("newPassword") or "").strip()
    if len(new_pwd) < 8:
        raise HTTPException(status_code=400, detail="La password deve contenere almeno 8 caratteri")
    reg = load_registry()
    az = reg.get("aziende", {}).get(azienda_id)
    if not az:
        raise HTTPException(status_code=404, detail="Azienda non trovata")
    az["password_hash"] = hash_password(new_pwd)
    save_registry(reg)
    return {"success": True, "message": f"Password aggiornata per '{az['nome']}'!"}

# --- API SUPERADMIN: ACCESSO CASELLE EMAIL @aigrario.it ---

@app.get("/api/superadmin/emails/mailboxes")
async def api_superadmin_mailboxes(x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    return {
        "mailboxes": email_service.get_configured_mailboxes(),
        "webmailUrl": "https://mailserver13.vhosting-it.com:2222/evo/roundcube",
        "directAdminUrl": "https://mailserver13.vhosting-it.com:2222/evo/email/accounts",
        "adminNotificationEmail": email_service.get_admin_email(),
    }

@app.get("/api/superadmin/emails/inbox")
async def api_superadmin_inbox(mailbox: str = "info", limit: int = 20, x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    if mailbox not in ("info", "noreply"):
        raise HTTPException(status_code=400, detail="Casella non valida")
    return email_service.fetch_mailbox_messages(mailbox=mailbox, limit=min(max(limit, 1), 50))

@app.get("/api/superadmin/emails/message")
async def api_superadmin_email_detail(mailbox: str = "info", uid: str = "", x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    if mailbox not in ("info", "noreply") or not uid.strip().isdigit():
        raise HTTPException(status_code=400, detail="Parametri messaggio non validi")
    return email_service.fetch_mailbox_message_detail(mailbox=mailbox, uid=uid.strip())

@app.post("/api/superadmin/emails/send")
async def api_superadmin_send_email(data: SendAdminEmailRequest, x_master_key: Optional[str] = Header(None)):
    require_superadmin(x_master_key)
    mb = data.mailbox if data.mailbox in ("info", "noreply") else "info"
    to_e = data.toEmail.strip()
    if not to_e or "@" not in to_e:
        raise HTTPException(status_code=400, detail="Destinatario email non valido")
    if not data.subject.strip() or not data.body.strip():
        raise HTTPException(status_code=400, detail="Oggetto e messaggio sono obbligatori")
    import html as _html
    body_html = "<p>" + _html.escape(data.body.strip()).replace("\n", "<br>") + "</p>"
    wrapped = email_service._wrap_html_template(data.subject.strip(), data.subject.strip(), body_html)
    ok, msg = email_service.send_email(
        to_email=to_e,
        subject=data.subject.strip(),
        html_body=wrapped,
        text_body=data.body.strip(),
        mailbox=mb,
        reply_to="info@aigrario.it",
    )
    if not ok:
        raise HTTPException(status_code=500, detail=msg)
    return {"success": True, "message": f"Email inviata da {mb}@aigrario.it a {to_e}!"}

# --- API STATO GESTIONALE ISOLATO PER AZIENDA ---

@app.get("/api/state")
async def get_state(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    state_file, _ = get_company_paths(user["id"])
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            st = json.load(f)
        st["aziendaId"] = user["id"]
        return JSONResponse(content=st)
    return JSONResponse(content={"aziendaId": user["id"]})

@app.post("/api/state")
async def update_state(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    
    state_file, planting_file = get_company_paths(user["id"])
    body = await request.json()
    now_iso = datetime.now().astimezone().isoformat(timespec="seconds")
    body["updatedAt"] = now_iso
    body.pop("isInitialSeed", None)

    # Scrittura atomica
    tmp_path = state_file + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(body, f, indent=2, ensure_ascii=False)
    os.replace(tmp_path, state_file)

    # Aggiorna anche planting_file se presenti raccolti
    try:
        from server_agriagent import extract_planting_payload
        planting_payload = extract_planting_payload(body, now_iso)
        p_tmp = planting_file + ".tmp"
        with open(p_tmp, "w", encoding="utf-8") as f:
            json.dump(planting_payload, f, indent=2, ensure_ascii=False)
        os.replace(p_tmp, planting_file)
    except Exception:
        pass

    return JSONResponse(content={"ok": True, "updatedAt": now_iso})

@app.get("/api/planting-params")
async def get_planting_params(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    _, planting_file = get_company_paths(user["id"])
    if os.path.exists(planting_file):
        with open(planting_file, "r", encoding="utf-8") as f:
            return JSONResponse(content=json.load(f))
    return JSONResponse(content={})

import httpx
from ai_engine import (
    process_user_input,
    contains_weight_mention,
    contains_non_harvest_order_intent,
    extract_harvest_fallback,
    ROLE_CAMPO,
    ROLE_MAGAZZINO,
    ROLE_COMMERCIALE,
    ROLE_TITOLARE
)

# --- UTILITY TELEGRAM & CROSS-BOT MESSAGING ---

OPERATOR_FIELD_SELECTIONS: Dict[str, dict] = {}
CAMPO_QTY_SESSIONS: Dict[str, dict] = {}

async def send_telegram_message(token: str, chat_id: Any, text: str, reply_markup: Optional[dict] = None):
    if not token or not chat_id:
        return
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = {"chat_id": str(chat_id), "text": text, "parse_mode": "HTML"}
    if reply_markup:
        payload["reply_markup"] = reply_markup
    try:
        async with httpx.AsyncClient(verify=False, timeout=10.0) as client:
            await client.post(url, json=payload)
    except Exception as e:
        print(f"[TELEGRAM] Errore invio messaggio su bot: {e}")


async def _notify_telegram_role_removed(state: dict, removed_records: list, forced_reparto: Optional[str] = None) -> list:
    import html as _html
    token = get_central_bot_token(state)
    if not token or not removed_records:
        return []
    company_name = (state.get("companyProfile") or {}).get("ragioneSociale") or "AiGrario"
    tb = state.get("telegramBots") if isinstance(state.get("telegramBots"), dict) else {}

    def _chat_has_remaining_active_role(cid: str) -> bool:
        for p in state.get("personale", []) if isinstance(state.get("personale"), list) else []:
            if not isinstance(p, dict):
                continue
            if p.get("attivo") is False or p.get("canaleRevocato") is True:
                continue
            if str(p.get("telegramChatId") or p.get("chatId") or "").strip() == cid:
                return True
        for s in tb.get("supervisori", []) if isinstance(tb.get("supervisori"), list) else []:
            if not isinstance(s, dict):
                continue
            if s.get("attivo") is False:
                continue
            if str(s.get("telegramChatId") or s.get("chatId") or "").strip() == cid:
                return True
        return False

    notified = []
    for rec in removed_records:
        if not isinstance(rec, dict):
            continue
        cid = str(rec.get("telegramChatId") or rec.get("chatId") or "").strip()
        if not cid:
            continue
        nome = (rec.get("nome") or "Operatore").strip()
        rep = (forced_reparto or rec.get("reparto") or "").strip().lower()
        ruolo_raw = (rec.get("ruolo") or "").strip()
        campo = (rec.get("campoAssegnato") or rec.get("assegnazione") or "").strip()

        if rep == "campo":
            clean_campi = [c.strip() for c in str(campo or "").split(",") if c.strip() and c.strip().lower() != "caposquadra"]
            campo_clean = ", ".join(clean_campi)
            role_desc = f"🌾 Caposquadra — {campo_clean}" if campo_clean else "🌾 Caposquadra"
        elif rep == "magazzino":
            role_desc = f"📦 Magazzino — {ruolo_raw or 'Addetto Magazzino'}"
        elif rep in ("ordini", "commerciale", "spedizioni"):
            role_desc = f"💼 Commerciale & Spedizioni — {ruolo_raw or 'Addetto Commerciale'}"
        elif rep in ("supervisore", "titolare", "direzione"):
            role_desc = f"👑 Direzione / Supervisore — {ruolo_raw}" if ruolo_raw else "👑 Direzione / Supervisore"
        else:
            role_desc = ruolo_raw or "Operatore"

        nome_short = _format_short_person_name(nome)
        msg = (
            f"ℹ️ <b>Aggiornamento Ruolo — {_html.escape(company_name)}</b>\n\n"
            f"Ciao <b>{_html.escape(nome_short)}</b>,\n"
            f"non sei più assegnato al ruolo:\n"
            f"• <b>{_html.escape(role_desc)}</b>"
        )
        await send_telegram_message(token, cid, msg)
        print(f"[TELEGRAM] Notifica rimozione ruolo inviata a {nome} (chat_id={cid}, ruolo={role_desc})")
        notified.append({"nome": nome, "chatId": cid, "ruolo": role_desc})
    return notified

async def answer_telegram_callback_query(token: str, callback_query_id: str, text: Optional[str] = None, show_alert: bool = False):
    url = f"https://api.telegram.org/bot{token}/answerCallbackQuery"
    body = {"callback_query_id": callback_query_id}
    if text:
        body["text"] = text
    if show_alert:
        body["show_alert"] = True
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(url, json=body)
    except Exception as e:
        print(f"[TELEGRAM] Errore answerCallbackQuery: {e}")


async def edit_telegram_message_text(
    token: str,
    chat_id: Any,
    message_id: Any,
    text: str,
    reply_markup: Optional[dict] = None,
):
    if not token or not chat_id or not message_id:
        return
    url = f"https://api.telegram.org/bot{token}/editMessageText"
    body = {
        "chat_id": str(chat_id),
        "message_id": int(message_id),
        "text": text,
        "parse_mode": "HTML",
    }
    if reply_markup is not None:
        body["reply_markup"] = reply_markup
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=body)
            if resp.status_code == 200 and resp.json().get("ok"):
                return True
            print(f"[TELEGRAM] editMessageText non ok: {resp.status_code} {resp.text[:200]}")
            return False
    except Exception as e:
        print(f"[TELEGRAM] Errore editMessageText: {e}")
        return False


# ============================================================================
# FLUSSO ORDINI DI LAVORAZIONE (Ragioniere -> Responsabile Linea Trasformazione -> Logistica)
# ============================================================================

TELEGRAM_ORDER_SESSIONS: Dict[tuple, Dict[str, Any]] = {}
ORDER_SESSION_TTL_SECONDS = 900  # 15 minuti


def _get_order_session(azienda_id: str, chat_id: str) -> Optional[Dict[str, Any]]:
    key = (str(azienda_id), str(chat_id))
    sess = TELEGRAM_ORDER_SESSIONS.get(key)
    if not sess:
        return None
    if time.time() - float(sess.get("ts") or 0) > ORDER_SESSION_TTL_SECONDS:
        TELEGRAM_ORDER_SESSIONS.pop(key, None)
        return None
    return sess


def _set_order_session(azienda_id: str, chat_id: str, data: Dict[str, Any]):
    data["ts"] = time.time()
    TELEGRAM_ORDER_SESSIONS[(str(azienda_id), str(chat_id))] = data


def _clear_order_session(azienda_id: str, chat_id: str):
    TELEGRAM_ORDER_SESSIONS.pop((str(azienda_id), str(chat_id)), None)


def _classify_person_order_roles(person: Optional[dict], mansione_label: str = "") -> set:
    """Classifica i ruoli RBAC dell'utente sul flusso Ordini di Lavorazione."""
    roles = set()
    if not isinstance(person, dict):
        return roles
    raw = " ".join([
        str(person.get("ruolo") or ""),
        str(person.get("assegnazione") or ""),
        str(person.get("reparto") or ""),
        str(mansione_label or ""),
    ]).lower()
    if person.get("isOwner") or "titolare" in raw:
        roles.update({"TITOLARE", "RAGIONIERE"})
    if "ragionier" in raw or "amministr" in raw:
        roles.add("RAGIONIERE")
    if "linea" in raw or "trasformazion" in raw or "filiera" in raw or "confezion" in raw or "magazzinier" in raw:
        roles.add("RESPONSABILE_LINEA")
    if "mulett" in raw or "magazzinier" in raw or "logistic" in raw:
        roles.add("LOGISTICA")
    return roles


def _get_order_role_recipients(company_state: dict, target_role: str) -> List[Dict[str, str]]:
    """
    Interroga company_state['personale'] e restituisce SOLO i chat_id attivi
    con il ruolo richiesto (RESPONSABILE_LINEA, LOGISTICA, RAGIONIERE).
    Garantisce che nessun altro ruolo (es. Caposquadra) riceva la notifica.
    """
    personale = company_state.get("personale")
    if not isinstance(personale, list):
        return []
    recipients = []
    seen_chats = set()
    for p in personale:
        if not isinstance(p, dict):
            continue
        cid = str(p.get("telegramChatId") or p.get("chatId") or "").strip()
        if not cid or cid in seen_chats:
            continue
        raw = " ".join([
            str(p.get("ruolo") or ""),
            str(p.get("assegnazione") or ""),
            str(p.get("reparto") or ""),
        ]).lower()
        matched = False
        if target_role == "RESPONSABILE_LINEA":
            matched = ("linea" in raw or "trasformazion" in raw or "filiera" in raw or "magazzinier" in raw)
        elif target_role == "LOGISTICA":
            matched = ("mulett" in raw or "magazzinier" in raw or "logistic" in raw)
        elif target_role == "RAGIONIERE":
            matched = ("ragionier" in raw or "amministr" in raw)
        if matched:
            seen_chats.add(cid)
            recipients.append({
                "chat_id": cid,
                "nome": str(p.get("nome") or "Operatore").strip(),
                "id": str(p.get("id") or cid),
            })
    return recipients


def _format_order_card_text(ordine: Dict[str, Any], header_prefix: str = "📦 <b>ORDINE DI LAVORAZIONE</b>") -> str:
    stato = str(ordine.get("stato") or "DA_LAVORARE")
    stato_map = {
        "DA_LAVORARE": "🟠 <b>DA LAVORARE</b>",
        "IN_LAVORAZIONE": "🟡 <b>IN LAVORAZIONE</b>",
        "PRONTO_PER_SPEDIZIONE": "🟢 <b>PRONTO PER SPEDIZIONE</b>",
        "BLOCCATO": "🔴 <b>BLOCCATO</b>",
    }
    stato_lbl = stato_map.get(stato, f"<b>{stato}</b>")
    resp_short = _format_short_person_name(ordine.get("responsabile_nome") or "")
    rag_short = _format_short_person_name(ordine.get("ragioniere_nome") or "")
    resp_line = f"\n👷 <b>Magazziniere:</b> {resp_short}" if resp_short else ""
    rag_line = f"\n🧾 <b>Inviato da:</b> {rag_short}" if rag_short else ""
    lotto_line = f"\n🪵 <b>Pedane / Lotto:</b> {ordine.get('pedane_o_lotto')}" if ordine.get("pedane_o_lotto") else ""
    prob_line = f"\n⚠️ <b>Problema segnalato:</b> {ordine.get('note_problema')}" if ordine.get("note_problema") else ""
    raw_qty = str(ordine.get("quantita") or "").strip()
    formato = str(ordine.get("formato_confezione") or "").strip()
    m_conf = re.match(r"^(\d+\s*conf\.?)", raw_qty, flags=re.IGNORECASE)
    m_ped = re.search(r"(\d+\s*pedan[ae])", raw_qty, flags=re.IGNORECASE)
    qty_display = f"{m_conf.group(1)} {formato}".strip() if m_conf else f"{raw_qty} {formato}".strip()
    stoccaggio_line = f"\n🔢 <b>Stoccaggio:</b> {m_ped.group(1)}" if m_ped else ""
    return (
        f"{header_prefix}\n"
        f"📌 <b>Stato:</b> {stato_lbl}\n"
        f"🥬 <b>Prodotto:</b> {ordine.get('prodotto')}\n"
        f"📦 <b>Quantità:</b> {qty_display}"
        f"{stoccaggio_line}"
        f"{rag_line}{resp_line}{lotto_line}{prob_line}"
    )


async def _notify_responsabili_linea_nuovo_ordine(bot_token: str, company_state: dict, ordine: Dict[str, Any]) -> int:
    """Invia notifica push con Inline Keyboard SOLO ai Magazzinieri / Responsabili Linea, e sola comunicazione informativa al Titolare."""
    if not bot_token:
        return 0
    recipients = _get_order_role_recipients(company_state, "RESPONSABILE_LINEA")
    titolari = _get_order_role_recipients(company_state, "TITOLARE")
    id_ord = ordine["id_ordine"]
    text = _format_order_card_text(ordine, header_prefix="🔔 <b>NUOVO ORDINE DI LAVORAZIONE</b>")
    markup = {
        "inline_keyboard": [[
            {"text": "✅ Prendi in carico", "callback_data": f"take_order:{id_ord}"},
            {"text": "⚠️ Segnala Problema", "callback_data": f"report_issue:{id_ord}"},
        ]]
    }
    sent = 0
    sent_cids = set()
    for rec in recipients:
        cid = str(rec.get("chat_id") or "").strip()
        if not cid or cid in sent_cids:
            continue
        await send_telegram_message(bot_token, cid, text, reply_markup=markup)
        sent_cids.add(cid)
        sent += 1
    for tit in titolari:
        cid = str(tit.get("chat_id") or "").strip()
        if not cid or cid in sent_cids:
            continue
        # Al Titolare arriva SOLO la comunicazione informativa, senza pulsanti operativi
        await send_telegram_message(bot_token, cid, text, reply_markup=None)
        sent_cids.add(cid)
        sent += 1
    return sent


async def _finalize_order_completion_and_notify(
    bot_token: str,
    azienda_id: str,
    company_state: dict,
    ordine: Dict[str, Any],
    resp_chat_id: Optional[str] = None,
    resp_msg_id: Optional[int] = None,
):
    """Aggiorna il messaggio del Responsabile Linea Trasformazione e notifica Ragioniere + Logistica/Magazziniere."""
    done_text = _format_order_card_text(ordine, header_prefix="✅ <b>LAVORAZIONE COMPLETATA</b>")
    if resp_chat_id and resp_msg_id:
        await edit_telegram_message_text(bot_token, resp_chat_id, resp_msg_id, done_text, reply_markup={"inline_keyboard": []})
    elif resp_chat_id:
        await send_telegram_message(bot_token, resp_chat_id, done_text)

    push_text = _format_order_card_text(
        ordine,
        header_prefix="🚚 <b>ORDINE PRONTO IN CELLA FRIGORIFERA PER IL CARICO</b>",
    )
    notified_chats = set()
    rag_cid = str(ordine.get("ragioniere_chat_id") or "").strip()
    if rag_cid and rag_cid != str(resp_chat_id or ""):
        await send_telegram_message(bot_token, rag_cid, push_text)
        notified_chats.add(rag_cid)

    for rec in _get_order_role_recipients(company_state, "LOGISTICA"):
        cid = rec["chat_id"]
        if cid not in notified_chats and cid != str(resp_chat_id or ""):
            await send_telegram_message(bot_token, cid, push_text)
            notified_chats.add(cid)

async def edit_telegram_reply_markup(token: str, chat_id: Any, message_id: Any, reply_markup: Optional[dict] = None):
    if not token or not chat_id or not message_id:
        return
    url = f"https://api.telegram.org/bot{token}/editMessageReplyMarkup"
    body = {
        "chat_id": str(chat_id),
        "message_id": int(message_id),
        "reply_markup": reply_markup if reply_markup is not None else {"inline_keyboard": []},
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(url, json=body)
    except Exception as e:
        print(f"[TELEGRAM] Errore editMessageReplyMarkup: {e}")

def normalize_field_name(c_nome: str, company_state: dict) -> str:
    if not c_nome:
        return "Campo 1"
    c_clean = str(c_nome).lower().replace("@", "").replace("campo", "").replace(" ", "").strip()
    for f in company_state.get("farmFields", []):
        f_clean = f.get("name", "").lower().replace("campo", "").replace(" ", "").strip()
        if c_clean == f_clean or str(c_nome).lower().strip() == f.get("name", "").lower().strip() or str(c_nome).lower().strip() == f.get("id", "").lower().strip():
            return f.get("name", c_nome)
    return str(c_nome).title()

def get_crop_for_field(c_nome: str, company_state: dict, fallback_crop: str = "Pomodori") -> str:
    crops_map = {h.get("id"): h.get("name", h.get("id")) for h in company_state.get("harvests", [])}
    for f in company_state.get("farmFields", []):
        if f.get("name", "").lower() == str(c_nome).lower() or f.get("id", "").lower() == str(c_nome).lower():
            dest = str(f.get("raccoltoDestinato") or "").strip()
            if dest:
                return dest
            cycles = f.get("harvestCycles", [])
            if cycles and cycles[0].get("cropId"):
                return crops_map.get(cycles[0].get("cropId"), fallback_crop)
    return fallback_crop

def resolve_field_crop_info(c_nome: str, company_state: dict) -> tuple:
    cn = str(c_nome).lower()
    crops_map = {h.get("id"): h for h in company_state.get("harvests", [])}
    crops_by_name = {str(h.get("name") or "").strip().lower(): h for h in company_state.get("harvests", [])}
    for f in company_state.get("farmFields", []) + company_state.get("campi", []):
        if str(f.get("name", "")).lower() == cn or str(f.get("id", "")).lower() == cn:
            dest = str(f.get("raccoltoDestinato") or "").strip()
            if dest:
                h_match = crops_by_name.get(dest.lower(), {})
                return (dest, h_match.get("icon", "🍅" if "pomodor" in dest.lower() else "🌱"))
            cycles = f.get("harvestCycles", [])
            if cycles and cycles[0].get("cropId"):
                cid = cycles[0].get("cropId")
                h = crops_map.get(cid, {})
                return (h.get("name", cid.title()), h.get("icon", "🌱"))
    if "campo 1" in cn or "fragol" in cn:
        return ("Fragole", "🍓")
    elif "campo 2" in cn or "datterin" in cn or "ciliegin" in cn:
        return ("Pomodoro Datterino / Ciliegino", "🍅")
    elif "campo 3" in cn or "tavola" in cn:
        return ("Pomodoro Normale / da Tavola", "🍅")
    elif "campo 4" in cn or "fagiolin" in cn:
        return ("Fagiolini", "🌱")
    elif "campo 5" in cn or "zucchin" in cn:
        return ("Zucchine", "🥒")
    return ("Ortaggi di stagione", "🌱")

def resolve_magazzino_tare_breakdown(p_info: dict, company_state: dict, prodotto_nome: str = "") -> dict:
    """
    Calcola in modo deterministico le tare sui 3 livelli del Magazzino:
      1) Mezzo di trasporto base (Pedana in EPAL, Pedana Leggera, Bin)
      2) Cassetta o Cartone caricati su Pedana in EPAL o Pedana Leggera (0 su Bin)
      3) Peso Netto Prodotto = Peso Lordo - (Tara Liv. 1 + Tara Liv. 2)
    """
    mag_setup = company_state.get("magazzinoSetup") or {}
    mezzi = mag_setup.get("mezziTrasporto") or [
        {"id": "pedana_epal", "categoria": "pedana_epal", "nome": "Pedana in EPAL", "pesoTaraKg": 25.0, "supportaImballi": True},
        {"id": "pedana_leggera", "categoria": "pedana_leggera", "nome": "Pedana Leggera", "pesoTaraKg": 12.0, "supportaImballi": True},
        {"id": "bin", "categoria": "bin", "nome": "Bin (Cassone)", "pesoTaraKg": 35.0, "supportaImballi": False},
    ]
    imballi = mag_setup.get("imballiPedana") or [
        {"id": "cassetta_plastica", "tipo": "cassetta", "nome": "Cassetta Plastica (CPR / IFCO)", "pesoTaraKg": 1.5},
        {"id": "cassetta_legno", "tipo": "cassetta", "nome": "Cassetta Legno", "pesoTaraKg": 0.9},
        {"id": "cartone_30x40", "tipo": "cartone", "nome": "Cartone 30×40 (Platoncino)", "pesoTaraKg": 0.45},
        {"id": "cartone_40x60", "tipo": "cartone", "nome": "Cartone 40×60", "pesoTaraKg": 0.7},
    ]
    prod_setup = mag_setup.get("prodottiSetup") or {}

    def _to_float(v):
        if v is None or v == "":
            return None
        try:
            return float(str(v).replace(",", "."))
        except Exception:
            return None

    def _to_int(v):
        if v is None or v == "":
            return None
        try:
            return int(float(str(v).replace(",", ".")))
        except Exception:
            return None

    p_lordo = _to_float(p_info.get("peso_lordo_kg"))
    p_tara_ai = _to_float(p_info.get("tara_kg"))
    p_tara_mezzo_ai = _to_float(p_info.get("tara_mezzo_kg"))
    p_tara_imb_ai = _to_float(p_info.get("tara_imballi_kg"))
    p_netto_ai = _to_float(p_info.get("peso_netto_kg"))
    unita_pes = _to_int(p_info.get("unita"))
    cont_pes = str(p_info.get("contenitore") or "").strip()
    mezzo_raw = str(p_info.get("mezzo_trasporto") or "").strip()
    num_mezzi = _to_int(p_info.get("numero_mezzi"))

    # Priorità 0: Setup Tare Contenitori per il Trasporto (magazzinoSetup.tareRighe)
    tare_righe = mag_setup.get("tareRighe") if isinstance(mag_setup.get("tareRighe"), list) else []
    prod_low = (prodotto_nome or "").strip().lower()
    is_bin_req = ("bin" in mezzo_raw.lower() or "casson" in mezzo_raw.lower() or "bns" in mezzo_raw.lower() or "bnz" in mezzo_raw.lower()
                  or "bin" in cont_pes.lower() or "casson" in cont_pes.lower() or "bns" in cont_pes.lower() or "bnz" in cont_pes.lower())
    if tare_righe and prod_low:
        matched_riga = None
        for r in tare_righe:
            if not isinstance(r, dict):
                continue
            r_prod = str(r.get("prodotto") or "").strip().lower()
            _same_prod = bool(r_prod) and (
                r_prod == prod_low
                or prod_low in r_prod
                or r_prod in prod_low
                or (len(r_prod) >= 4 and len(prod_low) >= 4 and r_prod[:-1] == prod_low[:-1])
            )
            if not _same_prod:
                continue
            r_cont = str(r.get("contenitoreTipo") or r.get("contenitore") or "").strip().lower()
            r_mezzo = str(r.get("mezzoTipo") or r.get("mezzo") or "").strip().lower()
            r_is_bin = ("bns" in r_cont or "bnz" in r_cont or "bin" in r_cont or "casson" in r_cont or "bin" in r_mezzo)
            if r_is_bin == is_bin_req:
                matched_riga = r
                break
        if matched_riga:
            t_cont_u = _to_float(matched_riga.get("taraContenitoreKg")) or 0.0
            t_mez_u = _to_float(matched_riga.get("taraMezzoKg")) or 0.0
            if is_bin_req:
                n_b = num_mezzi or unita_pes or 1
                tara_mezzo_val = round(n_b * t_cont_u, 2)
                tara_imb_val = 0.0
                tara_tot_val = tara_mezzo_val
                netto_val = round(max(0.0, p_lordo - tara_tot_val), 2) if p_lordo is not None else p_netto_ai
                return {
                    "mezzo_nome": str(matched_riga.get("contenitoreTipo") or matched_riga.get("contenitore") or "Bins"),
                    "numero_mezzi": n_b,
                    "contenitore_nome": str(matched_riga.get("contenitoreTipo") or matched_riga.get("contenitore") or "Bins"),
                    "unita": n_b,
                    "tara_mezzo": tara_mezzo_val,
                    "tara_imballi": tara_imb_val,
                    "tara_totale": tara_tot_val,
                    "peso_netto_kg": netto_val,
                }
            else:
                n_m = num_mezzi or 1
                n_c = unita_pes or 0
                tara_mezzo_val = round(n_m * t_mez_u, 2)
                tara_imb_val = round(n_c * t_cont_u, 2)
                tara_tot_val = round(tara_mezzo_val + tara_imb_val, 2)
                netto_val = round(max(0.0, p_lordo - tara_tot_val), 2) if p_lordo is not None else p_netto_ai
                return {
                    "mezzo_nome": str(matched_riga.get("mezzo") or "Pedana"),
                    "numero_mezzi": n_m,
                    "contenitore_nome": str(matched_riga.get("contenitore") or cont_pes or "Cassa"),
                    "unita": n_c,
                    "tara_mezzo": tara_mezzo_val,
                    "tara_imballi": tara_imb_val,
                    "tara_totale": tara_tot_val,
                    "peso_netto_kg": netto_val,
                }

    # Match eventuale prodotto nel setup Livello 3
    prod_cfg = None
    prod_low = (prodotto_nome or "").strip().lower()
    if prod_low:
        for h in company_state.get("harvests", []):
            hid = str(h.get("id") or "")
            hname = str(h.get("name") or "").lower()
            if hid.lower() == prod_low or (hname and (prod_low in hname or hname in prod_low)):
                if hid in prod_setup:
                    prod_cfg = prod_setup[hid]
                break

    # 1. Risoluzione Mezzo di Trasporto (Livello 1)
    matched_mezzo = None
    m_low = mezzo_raw.lower()
    if m_low:
        for m in mezzi:
            if m_low == str(m.get("id", "")).lower() or m_low in str(m.get("nome", "")).lower() or str(m.get("nome", "")).lower() in m_low:
                matched_mezzo = m
                break
        if not matched_mezzo:
            if "bin" in m_low or "casson" in m_low:
                matched_mezzo = next((m for m in mezzi if not m.get("supportaImballi", True)), None)
            elif "legger" in m_low or "perdere" in m_low:
                matched_mezzo = next((m for m in mezzi if m.get("categoria") == "pedana_leggera" or "legger" in str(m.get("nome", "")).lower()), None)
            elif "epal" in m_low or "pedan" in m_low or "pallet" in m_low or "bancal" in m_low:
                matched_mezzo = next((m for m in mezzi if m.get("categoria") == "pedana_epal" or "epal" in str(m.get("nome", "")).lower()), None)
    elif prod_cfg and p_lordo is not None:
        matched_mezzo = next((m for m in mezzi if m.get("id") == prod_cfg.get("mezzoId")), None)

    if matched_mezzo and not num_mezzi:
        num_mezzi = 1

    supporta_imballi = bool(matched_mezzo.get("supportaImballi", True)) if matched_mezzo else True

    # 2. Risoluzione Cassetta / Cartone (Livello 2 — solo se supporto pedana)
    matched_imb = None
    c_low = cont_pes.lower()
    if supporta_imballi:
        if c_low:
            for imb in imballi:
                inm = str(imb.get("nome", "")).lower()
                if c_low == str(imb.get("id", "")).lower() or c_low in inm or inm in c_low:
                    matched_imb = imb
                    break
            if not matched_imb:
                if "carton" in c_low or "plat" in c_low:
                    if prod_cfg and prod_cfg.get("imballoId"):
                        cand = next((i for i in imballi if i.get("id") == prod_cfg.get("imballoId") and i.get("tipo") == "cartone"), None)
                        matched_imb = cand
                    if not matched_imb:
                        matched_imb = next((i for i in imballi if i.get("tipo") == "cartone"), None)
                elif "cass" in c_low or "crat" in c_low or "box" in c_low:
                    if prod_cfg and prod_cfg.get("imballoId"):
                        cand = next((i for i in imballi if i.get("id") == prod_cfg.get("imballoId") and i.get("tipo") == "cassetta"), None)
                        matched_imb = cand
                    if not matched_imb:
                        matched_imb = next((i for i in imballi if i.get("tipo") == "cassetta"), None)
        elif prod_cfg and prod_cfg.get("imballoId") and unita_pes:
            matched_imb = next((i for i in imballi if i.get("id") == prod_cfg.get("imballoId")), None)

    # 3. Calcolo deterministico Tare & Peso Netto Prodotto
    # Priorità assoluta a mag_setup.tareRighe (Setup Pesi & Tare Magazzino configurato dall'utente)
    tare_righe = (mag_setup.get("tareRighe") or []) if isinstance(mag_setup, dict) else []
    tare_row_match = None
    if tare_righe and prod_low:
        tare_row_match = next(
            (r for r in tare_righe if isinstance(r, dict) and str(r.get("prodotto") or "").strip().lower() == prod_low),
            None
        )
        if tare_row_match is None:
            tare_row_match = next(
                (r for r in tare_righe if isinstance(r, dict) and str(r.get("prodotto") or "").strip().lower() and (
                    str(r.get("prodotto") or "").strip().lower() in prod_low or prod_low in str(r.get("prodotto") or "").strip().lower()
                )),
                None
            )

    tara_mezzo = None
    tara_imballi = None
    tara_tot = p_tara_ai

    if tare_row_match is not None and tare_row_match.get("taraMezzoKg") is not None:
        tara_mezzo = round(float(num_mezzi or 1) * float(tare_row_match.get("taraMezzoKg") or 0), 2)
    elif matched_mezzo:
        tara_mezzo = round(float(num_mezzi or 1) * float(matched_mezzo.get("pesoTaraKg") or 0), 2)
    elif p_tara_mezzo_ai is not None:
        tara_mezzo = round(p_tara_mezzo_ai, 2)

    if not supporta_imballi:
        tara_imballi = 0.0
    elif tare_row_match is not None and tare_row_match.get("taraContenitoreKg") is not None and unita_pes and unita_pes > 0:
        tara_imballi = round(float(unita_pes) * float(tare_row_match.get("taraContenitoreKg") or 0), 2)
    elif matched_imb and unita_pes and unita_pes > 0:
        tara_imballi = round(float(unita_pes) * float(matched_imb.get("pesoTaraKg") or 0), 2)
    elif p_tara_imb_ai is not None:
        tara_imballi = round(p_tara_imb_ai, 2)

    if tara_mezzo is not None or tara_imballi is not None:
        computed_tara = round(float(tara_mezzo or 0) + float(tara_imballi or 0), 2)
        if p_lordo is not None:
            tara_tot = computed_tara
        elif tara_tot is None:
            tara_tot = computed_tara

    p_netto = p_netto_ai
    if p_lordo is not None:
        if tara_tot is not None:
            p_netto = round(max(0.0, float(p_lordo) - float(tara_tot)), 1)
        elif p_netto is None:
            p_netto = round(float(p_lordo), 1)

    return {
        "mezzo_trasporto": (matched_mezzo.get("nome") if matched_mezzo else (mezzo_raw or None)),
        "numero_mezzi": num_mezzi,
        "contenitore": (matched_imb.get("nome") if matched_imb else ("" if not supporta_imballi else cont_pes)),
        "unita": (None if not supporta_imballi else unita_pes),
        "peso_lordo_kg": p_lordo,
        "tara_mezzo_kg": tara_mezzo,
        "tara_imballi_kg": tara_imballi,
        "tara_kg": tara_tot,
        "peso_netto_kg": p_netto,
    }


def _format_short_person_name(full_name: str) -> str:
    """Formatta un nome come 'Nome I.' (es. 'Aldo Gagliardo' -> 'Aldo G.')."""
    raw = str(full_name or "").strip()
    if not raw or raw.lower() == "da assegnare" or raw == "—":
        return raw
    parts = [p for p in raw.split() if p]
    if len(parts) <= 1:
        return parts[0] if parts else raw
    return f"{parts[0]} {parts[-1][0].upper()}."


def build_fields_keyboard(company_state: dict) -> dict:
    """Rimuove qualsiasi tastiera predefinita per lasciare l'interfaccia pulita."""
    return {"remove_keyboard": True}


def _get_caposquadra_field_container(company_state: dict, campo_name: str) -> tuple:
    """Restituisce (icona, nome_contenitore) configurato per il campo del Caposquadra."""
    target = str(campo_name or "").strip().lower()
    cont_name = ""
    dest_crop = ""
    if isinstance(company_state, dict):
        for ff in (company_state.get("farmFields") or []):
            if not isinstance(ff, dict):
                continue
            if str(ff.get("name") or "").strip().lower() == target:
                cont_name = str(ff.get("contenitoreRaccolta") or "").strip()
                dest_crop = str(ff.get("raccoltoDestinato") or "").strip()
                break
        if not cont_name and dest_crop:
            for h in reversed(company_state.get("harvests") or []):
                if isinstance(h, dict) and str(h.get("name") or "").strip().lower() == dest_crop.lower():
                    c = str(h.get("harvestContainer") or "").strip()
                    if c:
                        cont_name = c
                        break
    if not cont_name:
        cont_name = "Cassa"
    low = cont_name.lower()
    if "platonc" in low:
        icon = "🧺"
    elif "bin" in low or "casson" in low:
        icon = "📥"
    elif "carton" in low:
        icon = "📦"
    else:
        icon = "🗃️"
    return icon, cont_name


def build_campo_container_keyboard(company_state: dict, campo_name: str) -> dict:
    """Tastiera Telegram con il solo bottone del contenitore configurato per il campo del Caposquadra."""
    icon, cont_name = _get_caposquadra_field_container(company_state, campo_name)
    return {
        "keyboard": [[{"text": f"{icon} Carica {cont_name}"}]],
        "resize_keyboard": True,
        "one_time_keyboard": False,
        "is_persistent": True,
        "input_field_placeholder": f"Scrivi il numero di {cont_name} (es. 120)",
    }

async def setup_telegram_bot_commands(token: str):
    """Configura il menu di navigazione predefinito del bot su Telegram"""
    url = f"https://api.telegram.org/bot{token}/setMyCommands"
    commands = [
        {"command": "start", "description": "Avvia il bot e collega la tua postazione"}
    ]
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(url, json={"commands": commands})
    except Exception as e:
        print(f"[TELEGRAM] Errore setMyCommands: {e}")

async def download_telegram_voice_file(token: str, file_id: str) -> Optional[bytes]:
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.get(f"https://api.telegram.org/bot{token}/getFile?file_id={file_id}")
            if res.status_code != 200:
                return None
            data = res.json()
            file_path = data.get("result", {}).get("file_path")
            if not file_path:
                return None
            down_res = await client.get(f"https://api.telegram.org/file/bot{token}/{file_path}")
            if down_res.status_code == 200:
                return down_res.content
    except Exception as e:
        print(f"[TELEGRAM] Errore download file audio: {e}")
    return None

def get_central_bot_config(company_state: Optional[dict]) -> dict:
    """Restituisce la configurazione del Bot Centrale aziendale (con fallback ai bot legacy)."""
    if not isinstance(company_state, dict):
        return {}
    tb = company_state.get("telegramBots") if isinstance(company_state.get("telegramBots"), dict) else {}
    bc_central = tb.get("botCentrale") if isinstance(tb.get("botCentrale"), dict) else {}
    if (bc_central.get("token") or "").strip() or (bc_central.get("name") or "").strip():
        return bc_central
    for legacy_key in ("botCampo", "botTitolare", "botMagazzino", "botCommerciale"):
        cfg = tb.get(legacy_key)
        if isinstance(cfg, dict) and ((cfg.get("token") or "").strip() or (cfg.get("name") or "").strip()):
            return cfg
    return bc_central


def get_central_bot_token(company_state: Optional[dict]) -> str:
    return str(get_central_bot_config(company_state).get("token") or "").strip()


def get_central_bot_handle(company_state: Optional[dict]) -> str:
    return str(get_central_bot_config(company_state).get("name") or "").strip().lstrip("@")


def resolve_company_by_bot_token(bot_token: str):
    """Risolve azienda_id e stato aziendale a partire dal token del Bot Telegram (nessun fallback su altre aziende)."""
    bot_token = (bot_token or "").strip()
    if not bot_token:
        return None, None
    if os.path.exists(AZIENDE_DATA_DIR):
        for az_id in sorted(os.listdir(AZIENDE_DATA_DIR)):
            st_path = os.path.join(AZIENDE_DATA_DIR, az_id, "dati_azienda_agriagent.json")
            if os.path.exists(st_path):
                try:
                    with open(st_path, "r", encoding="utf-8") as f:
                        data = json.load(f)
                    tb = data.get("telegramBots") or {}
                    for key in ("botCentrale", "botCampo", "botMagazzino", "botCommerciale", "botTitolare"):
                        if isinstance(tb.get(key), dict) and str(tb[key].get("token") or "").strip() == bot_token:
                            return az_id, data
                except Exception:
                    pass

    reg = load_registry()
    for az_id, az in (reg.get("aziende") or {}).items():
        if not isinstance(az, dict):
            continue
        for reg_key in ("botCentraleToken", "botCampoToken", "botMagazzinoToken", "botCommercialeToken", "botTitolareToken"):
            if str(az.get(reg_key) or "").strip() == bot_token:
                st_path = os.path.join(AZIENDE_DATA_DIR, az_id, "dati_azienda_agriagent.json")
                if os.path.exists(st_path):
                    try:
                        with open(st_path, "r", encoding="utf-8") as f:
                            return az_id, json.load(f)
                    except Exception:
                        pass
                return az_id, {}
    return None, None


def save_company_state_file(azienda_id: str, state_data: dict):
    state_file, planting_file = get_company_paths(azienda_id)
    tmp_path = state_file + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(state_data, f, indent=2, ensure_ascii=False)
    os.replace(tmp_path, state_file)

# --- CONTROLLO ABILITAZIONE, MANSIONE E SALUTO PERSONALIZZATO TELEGRAM ---

ROLE_TO_BOT_KEY = {
    ROLE_CAMPO: "botCampo",
    ROLE_MAGAZZINO: "botMagazzino",
    ROLE_COMMERCIALE: "botCommerciale",
    ROLE_TITOLARE: "botTitolare",
}

BOT_KEY_TO_ROLE = {
    "botCampo": ROLE_CAMPO,
    "botMagazzino": ROLE_MAGAZZINO,
    "botCommerciale": ROLE_COMMERCIALE,
    "botTitolare": ROLE_TITOLARE,
}

ROLE_CHANNEL_NAMES = {
    ROLE_CAMPO: "Campo & Raccolta",
    ROLE_MAGAZZINO: "Magazzino & Bilancia",
    ROLE_COMMERCIALE: "Commerciale & Ordini",
    ROLE_TITOLARE: "Direzione & Titolare (Accesso Completo)",
}

ROLE_ALLOWED_INTENTS = {
    ROLE_CAMPO: {"raccolto", "modifica_ultimo_carico", "problema_campo"},
    ROLE_MAGAZZINO: {"pesatura_stoccaggio", "lavorazione_ordine", "richiesta_giacenza", "generico"},
    ROLE_COMMERCIALE: {"nuovo_ordine", "lavorazione_ordine", "controllo_giacenze", "generico"},
    ROLE_TITOLARE: {
        "raccolto", "modifica_ultimo_carico", "problema_campo", "chiacchiera",
        "pesatura_stoccaggio", "lavorazione_ordine", "richiesta_giacenza",
        "nuovo_ordine", "controllo_giacenze",
        "analisi_direzionale", "riepilogo", "generico",
    },
}


def infer_role_from_person(person: Optional[dict]) -> str:
    """Deduce il ruolo operativo dal profilo anagrafico del collaboratore."""
    if not isinstance(person, dict):
        return ROLE_CAMPO
    if person.get("isOwner") or person.get("isSupervisor"):
        return ROLE_TITOLARE
    rep = str(person.get("reparto") or "").strip().lower()
    rk = str(person.get("roleKey") or "").strip()
    if rep in ("supervisore", "titolare", "direzione") or rk == "botTitolare":
        return ROLE_TITOLARE
    if rep == "magazzino" or rk == "botMagazzino":
        return ROLE_MAGAZZINO
    if rep in ("commerciale", "ordini", "spedizioni") or rk == "botCommerciale":
        return ROLE_COMMERCIALE
    if rep == "campo" or rk == "botCampo":
        return ROLE_CAMPO
    return ROLE_CAMPO


def get_channel_display_name(role: str) -> str:
    return ROLE_CHANNEL_NAMES.get(role, "Bot Centrale Aziendale")


def get_mansione_label(person: Optional[dict], role: str) -> str:
    """Restituisce una qualifica pulita per il saluto (es. Caposquadra, Magazziniere, Addetto Spedizioni)."""
    if person:
        if person.get("isOwner"):
            return "Titolare"
        reparto = str(person.get("reparto") or "").strip().lower()
        role_key = str(person.get("roleKey") or "").strip()
        ruolo_raw = str(person.get("ruolo") or "").strip()
        ruolo_low = ruolo_raw.lower()

        if reparto == "campo" or role_key == "botCampo":
            if "caposquadra" in ruolo_low:
                return "Caposquadra"
            if "responsabile" in ruolo_low:
                return "Responsabile Campo"
            if "bracciante" in ruolo_low:
                return "Bracciante"
            if "operaio" in ruolo_low:
                return "Operaio"
            return "Caposquadra"

        if reparto == "magazzino" or role_key == "botMagazzino":
            if "mulettist" in ruolo_low:
                return "Mulettista"
            if "trasformaz" in ruolo_low or "linea" in ruolo_low:
                return "Magazziniere"
            if "carrellista" in ruolo_low:
                return "Carrellista"
            return "Magazziniere"

        if reparto in ("commerciale", "ordini", "spedizioni") or role_key == "botCommerciale":
            if "spedizion" in ruolo_low:
                return "Addetto Spedizioni"
            if "confezion" in ruolo_low:
                return "Addetto Confezionamento"
            return "Addetto Commerciale"

        if reparto in ("titolare", "direzione") or role_key == "botTitolare":
            if "ragionier" in ruolo_low:
                return "Ragioniere"
            return "Titolare"

    if role == ROLE_CAMPO:
        return "Caposquadra"
    if role == ROLE_MAGAZZINO:
        return "Magazziniere"
    if role == ROLE_COMMERCIALE:
        return "Addetto Commerciale"
    if role == ROLE_TITOLARE:
        return "Titolare"
    return "Collaboratore"


# Mappa in-memory di inviti pendenti in attesa di conferma numero telefono via request_contact
PENDING_PHONE_INVITES: Dict[str, str] = {}
# Mappa lingua preferita/rilevata per chat_id e modifica pendente sull'ultimo carico
USER_LAST_LANG: Dict[str, str] = {}
PENDING_LOT_EDIT: Dict[str, str] = {}
PENDING_HARVEST_FIELD: Dict[str, dict] = {}
PENDING_HARVEST_CONTAINER: Dict[str, dict] = {}
CAPOSQUADRA_LOAD_SESSIONS: Dict[str, dict] = {}


def build_caposquadra_persistent_keyboard() -> dict:
    """Menu persistente compatto per il Caposquadra (flusso guidato 4 step in chat)."""
    return {
        "keyboard": [[{"text": "🗺️ Registra Carico"}]],
        "resize_keyboard": True,
        "is_persistent": True,
    }


def _get_assigned_harvesting_fields_for_capo(company_state: dict, matched_cs: Optional[dict]) -> list:
    """Restituisce i campi in raccolta assegnati al Caposquadra: lista di (nome_campo, prodotto)."""
    raw_ass = ""
    if isinstance(matched_cs, dict):
        raw_ass = str(matched_cs.get("campoAssegnato") or matched_cs.get("assegnazione") or "").strip()
    assigned_low = {" ".join(x.split()).lower() for x in raw_ass.split(",") if x.strip() and x.strip().lower() != "caposquadra"}
    out = []
    for f in (company_state.get("farmFields") or []):
        if not isinstance(f, dict):
            continue
        name = " ".join(str(f.get("name") or "").split())
        crop = str(f.get("raccoltoDestinato") or "").strip()
        if not name or not crop:
            continue
        if assigned_low and name.lower() not in assigned_low:
            continue
        out.append((name, crop))
    return out


def _cc_cancel_kb() -> dict:
    return {"inline_keyboard": [[{"text": "❌ Annulla", "callback_data": "cc_cancel"}]]}


def _cc_step1_kb(fields: list) -> dict:
    rows = []
    row = []
    for name, _ in fields:
        row.append({"text": f"🗺️ {name}", "callback_data": f"cc_field:{name[:48]}"})
        if len(row) == 2:
            rows.append(row)
            row = []
    if row:
        rows.append(row)
    rows.append([{"text": "❌ Annulla", "callback_data": "cc_cancel"}])
    return {"inline_keyboard": rows}


def _cc_step2_kb(containers: list) -> dict:
    rows = []
    for idx, c in enumerate(containers):
        ico = "📥" if "bin" in c.lower() else ("🧺" if "platon" in c.lower() else "📦")
        rows.append([{"text": f"{ico} {c}", "callback_data": f"cc_cont:{idx}"}])
    rows.append([{"text": "❌ Annulla", "callback_data": "cc_cancel"}])
    return {"inline_keyboard": rows}


def _cc_step4_kb() -> dict:
    return {
        "inline_keyboard": [
            [{"text": "✅ Conferma Carico", "callback_data": "cc_confirm"}],
            [{"text": "❌ Annulla", "callback_data": "cc_cancel"}],
        ]
    }


def _get_configured_containers_for_fields(company_state: dict, field_names: list) -> list:
    """Restituisce l'elenco deduplicato dei contenitori configurati per i campi indicati."""
    target_low = {" ".join(str(n or "").split()).lower() for n in (field_names or []) if str(n or "").strip()}
    out = []
    seen = set()
    for ff in (company_state.get("farmFields") or []):
        if not isinstance(ff, dict):
            continue
        fname = " ".join(str(ff.get("name") or "").split()).lower()
        if target_low and fname not in target_low:
            continue
        raw_list = ff.get("contenitoriRaccolta") if isinstance(ff.get("contenitoriRaccolta"), list) else []
        if not raw_list and ff.get("contenitoreRaccolta"):
            raw_list = [x.strip() for x in str(ff.get("contenitoreRaccolta")).split(",") if x.strip()]
        for c in raw_list:
            cs = str(c or "").strip()
            if cs and cs.lower() not in seen:
                seen.add(cs.lower())
                out.append(cs)
    return out
MULETTISTA_WEIGH_SESSIONS: Dict[str, dict] = {}
MAGAZZINIERE_FLOW_SESSIONS: Dict[str, dict] = {}
LOT_EDIT_WINDOW_MINUTES = 5


def _is_mulettista_person(person: Optional[dict], mansione_label: str = "") -> bool:
    """Restituisce True solo se il collaboratore ha mansione/ruolo Mulettista (esclude il Magazziniere)."""
    parts = [str(mansione_label or "")]
    if isinstance(person, dict):
        parts.extend([
            str(person.get("ruolo") or ""),
            str(person.get("mansione") or ""),
            str(person.get("qualifica") or ""),
        ])
    joined = " ".join(parts).lower()
    return "mulett" in joined


def _is_magazziniere_person(person: Optional[dict], mansione_label: str = "") -> bool:
    """Restituisce True solo per il personale Magazzino che NON è Mulettista."""
    if _is_mulettista_person(person, mansione_label):
        return False
    parts = [str(mansione_label or "")]
    if isinstance(person, dict):
        parts.extend([
            str(person.get("ruolo") or ""),
            str(person.get("mansione") or ""),
            str(person.get("qualifica") or ""),
        ])
    joined = " ".join(parts).lower()
    return any(k in joined for k in ("magazzin", "trasform", "filiera", "cella", "linea", "stoccagg")) or bool(person)


def build_magazziniere_persistent_keyboard() -> dict:
    """Menu persistente per il Magazziniere (distinto dal Mulettista)."""
    return {
        "keyboard": [
            [{"text": "📋 Lavorazioni Non Gestite"}],
            [{"text": "📊 Stato Avanzamento"}],
        ],
        "resize_keyboard": True,
        "is_persistent": True,
    }


def _mg_cancel_kb() -> dict:
    return {"inline_keyboard": [[{"text": "❌ Annulla", "callback_data": "mg_cancel"}]]}


def _get_magazziniere_linee(company_state: dict) -> list:
    """Restituisce l'elenco delle linee di lavorazione configurate (default: Linea 1..3)."""
    setup = company_state.get("magazzinoSetup") or {}
    cfg = setup.get("lineeLavorazione") or setup.get("linee") or company_state.get("lineeLavorazione") or []
    linee = []
    if isinstance(cfg, list):
        for item in cfg:
            if isinstance(item, dict):
                nm = str(item.get("nome") or item.get("name") or "").strip()
            else:
                nm = str(item or "").strip()
            if nm and nm not in linee:
                linee.append(nm)
    return linee or ["Linea 1", "Linea 2", "Linea 3"]


def _get_product_emoji(prodotto: str) -> str:
    """Restituisce l'emoji corrispondente al prodotto reale, oppure stringa vuota se non mappato."""
    p = str(prodotto or "").strip().lower()
    if not p:
        return ""
    mapping = [
        (("pomodor", "datterin", "ciliegin", "san marzano", "piccadilly"), "🍅"),
        (("fragol",), "🍓"),
        (("peperon", "peperonc"), "🫑"),
        (("melanzan",), "🍆"),
        (("zucchin", "cetriol"), "🥒"),
        (("insalat", "lattug", "rucol", "spinac", "biet", "cavol", "verza", "finocchi"), "🥬"),
        (("carot",), "🥕"),
        (("patat",), "🥔"),
        (("cipoll",), "🧅"),
        (("aglio",), "🧄"),
        (("broccol", "cavolfior"), "🥦"),
        (("mais",), "🌽"),
        (("mela", "mele"), "🍎"),
        (("pera", "pere"), "🍐"),
        (("aranc", "mandarin", "clementin"), "🍊"),
        (("limon",), "🍋"),
        (("pesca", "pesche", "nettarin"), "🍑"),
        (("cilieg",), "🍒"),
        (("uva",), "🍇"),
        (("anguri", "cocomer"), "🍉"),
        (("melon",), "🍈"),
        (("kiwi",), "🥝"),
        (("oliv",), "🫒"),
        (("fagiol", "pisell", "fave"), "🫛"),
    ]
    for keys, ico in mapping:
        if any(k in p for k in keys):
            return ico
    return ""


def _get_order_display_num(all_orders: list, id_ordine: str) -> str:
    """Restituisce il numero progressivo dell'ordine identico alla dashboard (es. '#2')."""
    if isinstance(all_orders, list):
        total = len(all_orders)
        for idx, o in enumerate(all_orders):
            if isinstance(o, dict) and str(o.get("id_ordine") or "").strip() == str(id_ordine or "").strip():
                return f"#{total - idx}"
    return str(id_ordine or "")


def _estimate_theoretical_pedane(quantita_str: str) -> int:
    """Stima il fabbisogno teorico di pedane dalla quantità indicata dal Ragioniere."""
    txt = str(quantita_str or "").lower().strip().replace(",", ".")
    # 1) Se il testo indica già esplicitamente le pedane (es. '4 pedane'), usa quel numero esatto
    m_ped = re.search(r"(\d+(?:\.\d+)?)\s*(?:pedan\w*|pallet\w*|bins?)", txt)
    if m_ped:
        return max(1, int(math.ceil(float(m_ped.group(1)))))
    m = re.search(r"(\d+(?:\.\d+)?)", txt)
    if not m:
        return 1
    val = float(m.group(1))
    if val <= 0:
        return 1
    if any(k in txt for k in ("q.li", "qli", "quintal")):
        return max(1, int(math.ceil(val / 5.0)))
    if "kg" in txt or "chili" in txt:
        return max(1, int(math.ceil(val / 500.0)))
    if any(k in txt for k in ("coll", "cass", "vaschett", "carton", "conf")):
        return max(1, int(math.ceil(val / 60.0)))
    return max(1, int(math.ceil(val)))


def _get_warehouse_stock_summary(company_state: dict, prodotto: str, quantita_str: str = "", active_orders: Optional[list] = None) -> dict:
    """Calcola in tempo reale Q.li netti e pedane/bins disponibili in Cella Frigorifera per prodotto + fabbisogno teorico."""
    prod_norm = str(prodotto or "").strip().lower()
    kg_tot = 0.0
    pedane_tot = 0
    for p in (company_state.get("pesateMagazzino") or []):
        if not isinstance(p, dict):
            continue
        p_prod = str(p.get("prodotto") or "").strip().lower()
        if prod_norm and p_prod and (prod_norm in p_prod or p_prod in prod_norm):
            try:
                kg_tot += float(p.get("pesoNetto") or p.get("pesoLordo") or 0)
            except Exception:
                pass
            try:
                pedane_tot += int(p.get("numeroMezzi") or 1)
            except Exception:
                pedane_tot += 1
    pedane_impegnate = 0
    for o in (active_orders or []):
        if not isinstance(o, dict):
            continue
        o_prod = str(o.get("prodotto") or "").strip().lower()
        if o.get("stato") in ("IN_LAVORAZIONE", "PRONTO_PER_SPEDIZIONE", "SPEDITO"):
            if prod_norm and o_prod and (prod_norm in o_prod or o_prod in prod_norm):
                try:
                    pedane_impegnate += int(o.get("pedane_assegnate") or 0)
                except Exception:
                    pass
    pedane_disp = max(0, pedane_tot - pedane_impegnate)
    qli_disp = max(0.0, kg_tot / 100.0)
    fabbisogno = _estimate_theoretical_pedane(quantita_str)
    return {
        "qli_disp": round(qli_disp, 3),
        "qli_fmt": f"{qli_disp:.3f}".replace(".", ","),
        "pedane_disp": pedane_disp,
        "fabbisogno_pedane": fabbisogno,
    }


def _get_mulettista_chat_ids(company_state: dict) -> list:
    """Restituisce i chat_id attivi dei soli Mulettisti per le notifiche di movimentazione pedane."""
    out = []
    seen = set()
    for p in (company_state.get("personale") or []):
        if not isinstance(p, dict):
            continue
        cid = str(p.get("telegramChatId") or "").strip()
        if not cid or cid in seen:
            continue
        if _is_mulettista_person(p, str(p.get("mansione") or p.get("ruolo") or "")):
            seen.add(cid)
            out.append({"chat_id": cid, "nome": _format_short_person_name(p.get("nome") or "Mulettista")})
    return out


def build_mulettista_persistent_keyboard(azienda_id: str = "", chat_id: str = "") -> dict:
    """Menu persistente compatto per il Mulettista (Pesate + Ordini da Movimentare)."""
    return {
        "keyboard": [
            [{"text": "⚖️ Registra Pesata"}],
            [{"text": "🚜 Ordini da Movimentare"}],
        ],
        "resize_keyboard": True,
        "is_persistent": True,
    }


def _get_harvesting_fields_for_weighing(company_state: dict) -> list:
    """Restituisce i campi attualmente in raccolta (con raccoltoDestinato valorizzato)."""
    out = []
    for f in (company_state.get("farmFields") or []):
        if not isinstance(f, dict):
            continue
        name = str(f.get("name") or "").strip()
        crop = str(f.get("raccoltoDestinato") or "").strip()
        if name and crop:
            out.append((name, crop))
    return out


def _mw_cancel_kb() -> dict:
    return {"inline_keyboard": [[{"text": "❌ Annulla", "callback_data": "mw_cancel"}]]}


def _mw_step1_kb(fields: list) -> dict:
    rows = []
    row = []
    for name, _ in fields:
        row.append({"text": f"🌱 {name}", "callback_data": f"mw_field:{name[:48]}"})
        if len(row) == 2:
            rows.append(row)
            row = []
    if row:
        rows.append(row)
    rows.append([{"text": "❌ Annulla", "callback_data": "mw_cancel"}])
    return {"inline_keyboard": rows}


def _mw_step2_kb() -> dict:
    return {
        "inline_keyboard": [
            [{"text": "🪵 1 Pedana", "callback_data": "mw_sup:pedana_1"}],
            [
                {"text": "📦 1 Bin", "callback_data": "mw_sup:bin_1"},
                {"text": "📦 2 Bins", "callback_data": "mw_sup:bin_2"},
                {"text": "📦 3 Bins", "callback_data": "mw_sup:bin_3"},
            ],
            [{"text": "❌ Annulla", "callback_data": "mw_cancel"}],
        ]
    }


def _mw_step5_kb() -> dict:
    return {
        "inline_keyboard": [
            [
                {"text": "✅ Conferma Pesata", "callback_data": "mw_confirm"},
                {"text": "❌ Annulla", "callback_data": "mw_cancel"},
            ],
        ]
    }


def _is_lot_within_edit_window(lot_obj: Optional[dict], max_minutes: int = LOT_EDIT_WINDOW_MINUTES) -> bool:
    """Consente modifica/annullamento di un carico solo entro max_minutes (default 5) dall'invio."""
    if not isinstance(lot_obj, dict):
        return False
    ts_raw = str(lot_obj.get("timestamp") or lot_obj.get("created_at") or "").strip()
    if not ts_raw:
        return True
    try:
        dt = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
        if dt.tzinfo is not None:
            dt = dt.replace(tzinfo=None)
        return (datetime.now() - dt).total_seconds() <= max_minutes * 60
    except Exception:
        return True


def _lot_edit_expired_msg(lang_code: str = "it") -> str:
    m = {
        "en": f"⏱️ Time expired: a load can only be edited or cancelled within <b>{LOT_EDIT_WINDOW_MINUTES} minutes</b> of submission.",
        "ro": f"⏱️ Timp expirat: o încărcătură poate fi modificată sau anulată doar în termen de <b>{LOT_EDIT_WINDOW_MINUTES} minute</b> de la trimitere.",
        "es": f"⏱️ Tiempo agotado: una carga solo puede modificarse o anularse dentro de los <b>{LOT_EDIT_WINDOW_MINUTES} minutos</b> posteriores al envío.",
        "fr": f"⏱️ Délai expiré : un chargement ne peut être modifié ou annulé que dans les <b>{LOT_EDIT_WINDOW_MINUTES} minutes</b> suivant l'envoi.",
        "ar": f"⏱️ انتهى الوقت: يمكن تعديل أو إلغاء الحمولة خلال <b>{LOT_EDIT_WINDOW_MINUTES} دقائق</b> فقط من الإرسال.",
    }
    return m.get(
        (lang_code or "it").lower(),
        f"⏱️ Tempo scaduto: un carico può essere modificato o annullato solo entro <b>{LOT_EDIT_WINDOW_MINUTES} minuti</b> dall'invio.",
    )

BOT_I18N: Dict[str, Dict[str, str]] = {
    "it": {
        "ok_load": "✅ <b>OK! Carico registrato</b>",
        "ok_updated": "✅ <b>OK! Ultimo carico aggiornato</b>",
        "ok_cancelled": "🗑️ <b>Ultimo carico annullato</b>",
        "qty": "Quantità",
        "field": "Campo",
        "lot": "Lotto",
        "before_after": "Modifica",
        "daily_field": "📊 <b>Totale oggi ({date}) — {field}:</b> <b>{units} {cont}</b> (~{kg} kg • {loads} {loads_word})",
        "daily_all": "📦 <b>Totale azienda oggi:</b> <b>{units} contenitori</b> (~{kg} kg • {loads} {loads_word})",
        "daily_empty": "📊 <b>Totale oggi ({date}) — {field}:</b> <b>0</b> (nessun carico registrato oggi)",
        "load_sg": "carico",
        "load_pl": "carichi",
        "btn_edit": "✏️ Modifica ultimo carico",
        "btn_cancel": "🗑️ Annulla carico",
        "edit_prompt": (
            "✏️ <b>Modifica ultimo carico</b> (attuale: <b>{units} {cont}</b> su {field}).\n\n"
            "Invia ora (testo o vocale 🎙️):\n"
            "• Il <b>numero esatto</b> (es. <code>174</code>)\n"
            "• Oppure <b>+10</b> per aggiungere / <b>-10</b> per togliere la differenza."
        ),
        "no_last_lot": "⚠️ Non ho trovato un carico recente da modificare.",
        "cancelled_detail": "Carico rimosso ({units} {cont} su {field}).",
        "welcome_field": (
            "👋 <b>Ciao {name}!</b>\n"
            "📡 <b>Canale attivo:</b> Canale Campo & Raccolta\n"
            "📍 <b>Campo assegnato:</b> <b>{field}</b> ({crop})\n\n"
            "🎙️ Invia una <b>nota vocale</b> o scrivi i carichi effettuati: ti confermerò subito quantità e totale giornaliero."
        ),
    },
    "en": {
        "ok_load": "✅ <b>OK! Load recorded</b>",
        "ok_updated": "✅ <b>OK! Last load updated</b>",
        "ok_cancelled": "🗑️ <b>Last load cancelled</b>",
        "qty": "Quantity",
        "field": "Field",
        "lot": "Lot",
        "before_after": "Change",
        "daily_field": "📊 <b>Today's total ({date}) — {field}:</b> <b>{units} {cont}</b> (~{kg} kg • {loads} {loads_word})",
        "daily_all": "📦 <b>Company total today:</b> <b>{units} units</b> (~{kg} kg • {loads} {loads_word})",
        "daily_empty": "📊 <b>Today's total ({date}) — {field}:</b> <b>0</b> (no loads recorded today)",
        "load_sg": "load",
        "load_pl": "loads",
        "btn_edit": "✏️ Edit last load",
        "btn_cancel": "🗑️ Cancel load",
        "edit_prompt": (
            "✏️ <b>Edit last load</b> (current: <b>{units} {cont}</b> in {field}).\n\n"
            "Send now (text or voice 🎙️):\n"
            "• The <b>exact new number</b> (e.g. <code>174</code>)\n"
            "• Or <b>+10</b> to add / <b>-10</b> to subtract the difference."
        ),
        "no_last_lot": "⚠️ No recent load found to edit.",
        "cancelled_detail": "Removed load ({units} {cont} in {field}).",
        "welcome_field": (
            "👋 <b>Hello {name}!</b>\n"
            "📡 <b>Active channel:</b> Field & Harvest Channel\n"
            "📍 <b>Assigned field:</b> <b>{field}</b> ({crop})\n\n"
            "🎙️ Send a <b>voice note</b> or type the boxes/crates loaded: I will confirm the load and your daily total right away."
        ),
    },
    "ro": {
        "ok_load": "✅ <b>OK! Încărcare înregistrată</b>",
        "ok_updated": "✅ <b>OK! Ultima încărcare actualizată</b>",
        "ok_cancelled": "🗑️ <b>Ultima încărcare anulată</b>",
        "qty": "Cantitate",
        "field": "Câmp",
        "lot": "Lot",
        "before_after": "Modificare",
        "daily_field": "📊 <b>Total astăzi ({date}) — {field}:</b> <b>{units} {cont}</b> (~{kg} kg • {loads} {loads_word})",
        "daily_all": "📦 <b>Total fermă astăzi:</b> <b>{units} unități</b> (~{kg} kg • {loads} {loads_word})",
        "daily_empty": "📊 <b>Total astăzi ({date}) — {field}:</b> <b>0</b>",
        "load_sg": "încărcare",
        "load_pl": "încărcări",
        "btn_edit": "✏️ Modifică ultima încărcare",
        "btn_cancel": "🗑️ Anulează",
        "edit_prompt": "✏️ <b>Modifică ultima încărcare</b> (actual: <b>{units} {cont}</b>).\nTrimite numărul exact (ex. <code>174</code>) sau <b>+10</b> / <b>-10</b>.",
        "no_last_lot": "⚠️ Nu am găsit o încărcare recentă de modificat.",
        "cancelled_detail": "Încărcare ștearsă ({units} {cont}).",
        "welcome_field": "👋 <b>Salut {name}!</b>\n📍 <b>Câmp:</b> <b>{field}</b> ({crop})\n🎙️ Trimite un mesaj vocal sau text cu cantitățile recoltate.",
    },
    "sq": {
        "ok_load": "✅ <b>OK! Ngarkesa u regjistrua</b>",
        "ok_updated": "✅ <b>OK! Ngarkesa e fundit u përditësua</b>",
        "ok_cancelled": "🗑️ <b>Ngarkesa e fundit u anulua</b>",
        "qty": "Sasia",
        "field": "Fusha",
        "lot": "Lot",
        "before_after": "Ndryshimi",
        "daily_field": "📊 <b>Totali sot ({date}) — {field}:</b> <b>{units} {cont}</b> (~{kg} kg • {loads} {loads_word})",
        "daily_all": "📦 <b>Totali i fermës sot:</b> <b>{units} njësi</b> (~{kg} kg • {loads} {loads_word})",
        "daily_empty": "📊 <b>Totali sot ({date}) — {field}:</b> <b>0</b>",
        "load_sg": "ngarkesë",
        "load_pl": "ngarkesa",
        "btn_edit": "✏️ Ndrysho ngarkesën",
        "btn_cancel": "🗑️ Anulo",
        "edit_prompt": "✏️ <b>Ndrysho ngarkesën</b> (aktualisht: <b>{units} {cont}</b>).\nDërgo numrin e saktë (p.sh. <code>174</code>) ose <b>+10</b> / <b>-10</b>.",
        "no_last_lot": "⚠️ Nuk u gjet asnjë ngarkesë e fundit për ta ndryshuar.",
        "cancelled_detail": "Ngarkesa u fshi ({units} {cont}).",
        "welcome_field": "👋 <b>Përshëndetje {name}!</b>\n📍 <b>Fusha:</b> <b>{field}</b> ({crop})\n🎙️ Dërgo një mesazh zanor ose tekst me ngarkesat.",
    },
    "es": {
        "ok_load": "✅ <b>¡OK! Carga registrada</b>",
        "ok_updated": "✅ <b>¡OK! Última carga actualizada</b>",
        "ok_cancelled": "🗑️ <b>Última carga cancelada</b>",
        "qty": "Cantidad",
        "field": "Campo",
        "lot": "Lote",
        "before_after": "Cambio",
        "daily_field": "📊 <b>Total hoy ({date}) — {field}:</b> <b>{units} {cont}</b> (~{kg} kg • {loads} {loads_word})",
        "daily_all": "📦 <b>Total empresa hoy:</b> <b>{units} unidades</b> (~{kg} kg • {loads} {loads_word})",
        "daily_empty": "📊 <b>Total hoy ({date}) — {field}:</b> <b>0</b>",
        "load_sg": "carga",
        "load_pl": "cargas",
        "btn_edit": "✏️ Editar última carga",
        "btn_cancel": "🗑️ Cancelar",
        "edit_prompt": "✏️ <b>Editar última carga</b> (actual: <b>{units} {cont}</b>).\nEnvía el número exacto (ej. <code>174</code>) o <b>+10</b> / <b>-10</b>.",
        "no_last_lot": "⚠️ No se encontró una carga reciente para modificar.",
        "cancelled_detail": "Carga eliminada ({units} {cont}).",
        "welcome_field": "👋 <b>¡Hola {name}!</b>\n📍 <b>Campo:</b> <b>{field}</b> ({crop})\n🎙️ Envía una nota de voz o mensaje con las cajas cargadas.",
    },
    "fr": {
        "ok_load": "✅ <b>OK ! Chargement enregistré</b>",
        "ok_updated": "✅ <b>OK ! Dernier chargement mis à jour</b>",
        "ok_cancelled": "🗑️ <b>Dernier chargement annulé</b>",
        "qty": "Quantité",
        "field": "Champ",
        "lot": "Lot",
        "before_after": "Modification",
        "daily_field": "📊 <b>Total aujourd'hui ({date}) — {field} :</b> <b>{units} {cont}</b> (~{kg} kg • {loads} {loads_word})",
        "daily_all": "📦 <b>Total exploitation aujourd'hui :</b> <b>{units} unités</b> (~{kg} kg • {loads} {loads_word})",
        "daily_empty": "📊 <b>Total aujourd'hui ({date}) — {field} :</b> <b>0</b>",
        "load_sg": "chargement",
        "load_pl": "chargements",
        "btn_edit": "✏️ Modifier dernier chargement",
        "btn_cancel": "🗑️ Annuler",
        "edit_prompt": "✏️ <b>Modifier le dernier chargement</b> (actuel : <b>{units} {cont}</b>).\nEnvoyez le nombre exact (ex. <code>174</code>) ou <b>+10</b> / <b>-10</b>.",
        "no_last_lot": "⚠️ Aucun chargement récent trouvé à modifier.",
        "cancelled_detail": "Chargement supprimé ({units} {cont}).",
        "welcome_field": "👋 <b>Bonjour {name} !</b>\n📍 <b>Champ :</b> <b>{field}</b> ({crop})\n🎙️ Envoyez un message vocal ou texte avec vos chargements.",
    },
    "ar": {
        "ok_load": "✅ <b>تم! تم تسجيل الحمولة</b>",
        "ok_updated": "✅ <b>تم! تم تعديل آخر حمولة</b>",
        "ok_cancelled": "🗑️ <b>تم إلغاء آخر حمولة</b>",
        "qty": "الكمية",
        "field": "الحقل",
        "lot": "الدفعة",
        "before_after": "التعديل",
        "daily_field": "📊 <b>إجمالي اليوم ({date}) — {field}:</b> <b>{units} {cont}</b> (~{kg} كغ • {loads})",
        "daily_all": "📦 <b>إجمالي المزرعة اليوم:</b> <b>{units}</b> (~{kg} كغ • {loads})",
        "daily_empty": "📊 <b>إجمالي اليوم ({date}) — {field}:</b> <b>0</b>",
        "load_sg": "حمولة",
        "load_pl": "حمولات",
        "btn_edit": "✏️ تعديل آخر حمولة",
        "btn_cancel": "🗑️ إلغاء",
        "edit_prompt": "✏️ <b>تعديل الحمولة</b> (الحالي: <b>{units} {cont}</b>).\nأرسل الرقم الصحيح (مثل <code>174</code>) أو <b>+10</b> / <b>-10</b>.",
        "no_last_lot": "⚠️ لم يتم العثور على حمولة حديثة للتعديل.",
        "cancelled_detail": "تم حذف الحمولة ({units} {cont}).",
        "welcome_field": "👋 <b>مرحباً {name}!</b>\n📍 <b>الحقل:</b> <b>{field}</b> ({crop})\n🎙️ أرسل رسالة صوتية أو نصية بالكميات المحملة.",
    },
}

CONTAINER_TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "en": {
        "cartoni": "boxes", "cartone": "boxes", "casse": "crates", "cassa": "crates",
        "cassette": "crates", "cassetta": "crates", "platoncini": "trays", "platoncino": "trays",
        "cassoni": "bins", "cassone": "bins", "cassoni (bins)": "bins", "cassone_bins": "bins",
    },
    "es": {
        "cartoni": "cajas", "cartone": "cajas", "casse": "cajas", "cassette": "cajas",
        "platoncini": "bandejas", "cassoni (bins)": "contenedores", "cassone_bins": "contenedores",
    },
    "fr": {
        "cartoni": "cartons", "cartone": "cartons", "casse": "caisses", "cassette": "caisses",
        "platoncini": "barquettes", "cassoni (bins)": "palox", "cassone_bins": "palox",
    },
    "ro": {
        "cartoni": "cutii", "cartone": "cutii", "casse": "lădițe", "cassette": "lădițe",
        "platoncini": "tăvițe", "cassoni (bins)": "containere", "cassone_bins": "containere",
    },
}


def normalize_lang_code(lang_code: Optional[str], detected_language: Optional[str] = None, fallback: str = "it") -> str:
    lc = (lang_code or "").strip().lower()[:2]
    if lc in BOT_I18N:
        return lc
    dl = (detected_language or "").strip().lower()
    mapping = {
        "ital": "it", "engl": "en", "ingles": "en", "rom": "ro",
        "alb": "sq", "shqip": "sq", "span": "es", "spag": "es", "espa": "es",
        "fren": "fr", "fran": "fr", "arab": "ar", "العرب": "ar",
    }
    for pref, code in mapping.items():
        if pref in dl:
            return code
    if lc and lc != "it":
        return "en"
    return fallback if fallback in BOT_I18N else "it"


def translate_container_label(container: str, lang_code: str) -> str:
    c = (container or "casse").strip()
    if lang_code == "it":
        return c
    cmap = CONTAINER_TRANSLATIONS.get(lang_code) or CONTAINER_TRANSLATIONS.get("en", {})
    return cmap.get(c.lower(), c)


def get_i18n(lang_code: str) -> Dict[str, str]:
    return BOT_I18N.get(lang_code) or BOT_I18N["en"]


def build_lot_action_keyboard(lot_id: str, lang_code: str) -> dict:
    tr = get_i18n(lang_code)
    return {
        "inline_keyboard": [[
            {"text": tr["btn_edit"], "callback_data": f"edit_lot:{lot_id}"},
            {"text": tr["btn_cancel"], "callback_data": f"cancel_lot:{lot_id}"},
        ]]
    }


def format_daily_totals_block(azienda_id: str, company_state: dict, campo: str, default_container: str, lang_code: str) -> str:
    """Calcola e formatta il totale giornaliero dei contenitori caricati oggi nella lingua dell'operatore."""
    tr = get_i18n(lang_code)
    today_prefix = datetime.now().strftime("%Y-%m-%d")
    today_human = datetime.now().strftime("%d/%m/%Y")
    try:
        summary = database.get_daily_harvest_summary(azienda_id, today_prefix, campo=campo)
    except Exception:
        summary = None

    # Fallback su company_state se il DB non ha ancora record
    if not summary or summary.get("total_loads", 0) == 0:
        lotti = [l for l in (company_state.get("lottiRaccolto") or []) if str(l.get("timestamp") or "").startswith(today_prefix)]
        f_lotti = [l for l in lotti if str(l.get("campo") or "").strip().lower() == (campo or "").strip().lower()]
        summary = {
            "total_units": sum(int(l.get("unita") or 0) for l in lotti),
            "total_kg": round(sum(float(l.get("kgStimati") or 0) for l in lotti), 1),
            "total_loads": len(lotti),
            "field_units": sum(int(l.get("unita") or 0) for l in f_lotti),
            "field_kg": round(sum(float(l.get("kgStimati") or 0) for l in f_lotti), 1),
            "field_loads": len(f_lotti),
            "field_by_container": {},
        }
        for l in f_lotti:
            k = (l.get("contenitore") or default_container or "casse").strip()
            summary["field_by_container"][k] = summary["field_by_container"].get(k, 0) + int(l.get("unita") or 0)

    f_loads = int(summary.get("field_loads") or 0)
    f_units = int(summary.get("field_units") or 0)
    f_kg = float(summary.get("field_kg") or 0.0)
    kg_str = f"{f_kg:.1f}".replace(".", ",") if lang_code == "it" else f"{f_kg:.1f}"

    if f_loads <= 0:
        out = tr["daily_empty"].format(date=today_human, field=campo)
    else:
        # Se c'è un solo tipo di contenitore sul campo oggi usalo, altrimenti usa default_container
        fbc = summary.get("field_by_container") or {}
        if len(fbc) == 1:
            cont_label = translate_container_label(next(iter(fbc.keys())), lang_code)
        else:
            cont_label = translate_container_label(default_container, lang_code)
        loads_word = tr["load_sg"] if f_loads == 1 else tr["load_pl"]
        out = tr["daily_field"].format(
            date=today_human, field=campo, units=f_units, cont=cont_label, kg=kg_str, loads=f_loads, loads_word=loads_word
        )

    tot_loads = int(summary.get("total_loads") or 0)
    if tot_loads > f_loads and tot_loads > 0:
        t_units = int(summary.get("total_units") or 0)
        t_kg = float(summary.get("total_kg") or 0.0)
        t_kg_str = f"{t_kg:.1f}".replace(".", ",") if lang_code == "it" else f"{t_kg:.1f}"
        t_word = tr["load_sg"] if tot_loads == 1 else tr["load_pl"]
        out += "\n" + tr["daily_all"].format(units=t_units, kg=t_kg_str, loads=tot_loads, loads_word=t_word)
    return out


def format_supervisor_daily_total(azienda_id: str, company_state: dict, campo: str, default_container: str) -> str:
    """Formatta la riga del totale giornaliero per le notifiche al Supervisore/Titolare."""
    today_prefix = datetime.now().strftime("%Y-%m-%d")
    try:
        summary = database.get_daily_harvest_summary(azienda_id, today_prefix, campo=campo)
    except Exception:
        summary = None

    if not summary or summary.get("total_loads", 0) == 0:
        lotti = [l for l in (company_state.get("lottiRaccolto") or []) if str(l.get("timestamp") or "").startswith(today_prefix)]
        f_lotti = [l for l in lotti if str(l.get("campo") or "").strip().lower() == (campo or "").strip().lower()]
        summary = {
            "total_units": sum(int(l.get("unita") or 0) for l in lotti),
            "total_kg": round(sum(float(l.get("kgStimati") or 0) for l in lotti), 1),
            "total_loads": len(lotti),
            "field_units": sum(int(l.get("unita") or 0) for l in f_lotti),
            "field_kg": round(sum(float(l.get("kgStimati") or 0) for l in f_lotti), 1),
            "field_loads": len(f_lotti),
            "field_by_container": {},
        }
        for l in f_lotti:
            k = (l.get("contenitore") or default_container or "casse").strip()
            summary["field_by_container"][k] = summary["field_by_container"].get(k, 0) + int(l.get("unita") or 0)

    f_loads = int(summary.get("field_loads") or 0)
    f_units = int(summary.get("field_units") or 0)
    f_kg = float(summary.get("field_kg") or 0.0)
    kg_str = f"{f_kg:.1f}".replace(".", ",")

    if f_loads <= 0:
        out = f"<b>Totale di oggi al {campo}:</b> <b>0</b> (nessun carico registrato)"
    else:
        fbc = summary.get("field_by_container") or {}
        cont_label = next(iter(fbc.keys())) if len(fbc) == 1 else (default_container or "casse")
        loads_word = "carico" if f_loads == 1 else "carichi"
        out = f"<b>Totale di oggi al {campo}:</b> <b>{f_units} {cont_label}</b> (~{kg_str} kg • {f_loads} {loads_word})"

    tot_loads = int(summary.get("total_loads") or 0)
    if tot_loads > f_loads and tot_loads > 0:
        t_units = int(summary.get("total_units") or 0)
        t_kg = float(summary.get("total_kg") or 0.0)
        t_kg_str = f"{t_kg:.1f}".replace(".", ",")
        t_word = "carico" if tot_loads == 1 else "carichi"
        out += f"\n📦 <b>Totale azienda oggi:</b> <b>{t_units} contenitori</b> (~{t_kg_str} kg • {tot_loads} {t_word})"
    return out


def build_supervisor_welcome_message(mansione_label: str, nome: str) -> str:
    """Messaggio di benvenuto per il Supervisore / Titolare sul Bot Centrale."""
    label = (mansione_label or "Titolare").strip()
    display_name = (nome or "").strip()
    who = f"{label} {display_name}".strip() if display_name else label
    return (
        f"👋 <b>Ciao {who}!</b>\n"
        f"✅ Utente riconosciuto con <b>Accesso Completo Multi-Ruolo</b>.\n\n"
        f"🤖 <b>Ruolo attivo:</b> Direzione &amp; Supervisione (Campo • Magazzino • Commerciale)\n"
        f"🎙️ Puoi inviare <b>qualunque tipo di messaggio o nota vocale</b> (carichi dal campo, pesature/lavorazioni di magazzino, ordini commerciali) oppure scrivere <b>\"Riepilogo\"</b> per il punto della giornata.\n"
        f"🔔 Riceverai inoltre qui in tempo reale tutti gli aggiornamenti della giornata."
    )


def is_supervisor_summary_request(text: str) -> bool:
    """Riconosce richieste di riepilogo giornaliero (scritte o trascritte da nota vocale)."""
    if not text:
        return False
    low = re.sub(r"\s+", " ", text.strip().lower())
    keywords = [
        "riepilogo",
        "/riepilogo",
        "riassunto",
        "resoconto",
        "report",
        "/report",
        "situazione oggi",
        "situazione della giornata",
        "com'è la giornata",
        "come va la giornata",
        "aggiornamento giornata",
        "aggiornamento oggi",
        "cosa è successo oggi",
        "cosa abbiamo raccolto oggi",
    ]
    return any(k in low for k in keywords)


def _extract_hhmm(ts: str) -> str:
    if not ts:
        return "--:--"
    m = re.search(r"(\d{2}:\d{2})", str(ts))
    return m.group(1) if m else "--:--"


def _get_today_feed_items(azienda_id: str, company_state: dict, today_prefix: str) -> list:
    items_by_id = {}
    try:
        db_feed = database.get_telegram_feed_messages(azienda_id=azienda_id, limit=300)
    except Exception:
        db_feed = []
    for src in (db_feed, company_state.get("telegramFeed") or []):
        if not isinstance(src, list):
            continue
        for m in src:
            if not isinstance(m, dict):
                continue
            ts = str(m.get("timestamp") or "")
            if not ts.startswith(today_prefix):
                continue
            mid = str(m.get("id") or f"{ts}_{m.get('role')}_{m.get('text','')[:20]}")
            if mid not in items_by_id:
                items_by_id[mid] = m
    return sorted(items_by_id.values(), key=lambda x: str(x.get("timestamp") or ""))


def build_supervisor_four_part_summary(azienda_id: str, company_state: dict) -> list:
    """
    Genera i 4 messaggi separati di riepilogo fino a quel momento per il Supervisore:
      1. Attività di tutti i campi
      2. Attività di magazzino
      3. Attività di ordini e spedizioni
      4. Eventuali ulteriori avvisi della giornata
    """
    now_dt = datetime.now()
    today_prefix = now_dt.strftime("%Y-%m-%d")
    today_human = now_dt.strftime("%d/%m/%Y")
    ora_str = now_dt.strftime("%H:%M")

    # 1) Carichi campi di oggi (priorità DB, fallback JSON)
    try:
        db_lots = database.get_harvest_lots(azienda_id=azienda_id, limit=500)
    except Exception:
        db_lots = []
    today_lots = [l for l in db_lots if isinstance(l, dict) and str(l.get("timestamp") or "").startswith(today_prefix)]
    if not today_lots:
        today_lots = [
            l for l in (company_state.get("lottiRaccolto") or [])
            if isinstance(l, dict) and str(l.get("timestamp") or "").startswith(today_prefix)
        ]

    # Messaggio 1: ATTIVITÀ DI TUTTI I CAMPI
    if not today_lots:
        msg_campi = (
            f"🌱 <b>RIEPILOGO ATTIVITÀ CAMPI</b>\n"
            f"• Aggiornato al {today_human} alle ore {ora_str}\n\n"
            f"Nessun carico dai campi registrato finora oggi."
        )
    else:
        by_field: Dict[str, dict] = {}
        tot_by_cont: Dict[str, int] = {}
        tot_kg = 0.0
        def _norm_cont(raw_c: str) -> str:
            c_low = (raw_c or "casse").strip().lower()
            if c_low.startswith("carton"):
                return "cartoni"
            if c_low.startswith("cassett"):
                return "cassette"
            if c_low.startswith("cass"):
                return "casse"
            if c_low.startswith("pedan") or c_low.startswith("pallet"):
                return "pedane"
            if c_low.startswith("bin") or c_low.startswith("casson"):
                return "bins"
            return c_low or "casse"

        for l in today_lots:
            c_name = (l.get("campo") or "Campo 1").strip()
            colt = (l.get("coltura") or "").strip()
            unita = int(l.get("unita") or 0)
            cont = _norm_cont(l.get("contenitore") or "casse")
            kg = float(l.get("kgStimati") or l.get("kg_stimati") or 0.0)
            entry = by_field.setdefault(c_name, {"coltura": colt, "loads": 0, "kg": 0.0, "by_cont": {}})
            if colt and not entry["coltura"]:
                entry["coltura"] = colt
            entry["loads"] += 1
            entry["kg"] += kg
            entry["by_cont"][cont] = entry["by_cont"].get(cont, 0) + unita
            tot_by_cont[cont] = tot_by_cont.get(cont, 0) + unita
            tot_kg += kg

        lines = [
            f"🌱 <b>RIEPILOGO ATTIVITÀ CAMPI</b>",
            f"• Aggiornato al {today_human} alle ore {ora_str}",
            "",
        ]
        for f_name, info in by_field.items():
            crop_resolved, icon = resolve_field_crop_info(f_name, company_state)
            colt_lbl = info["coltura"] or crop_resolved
            det_c = ", ".join(f"<b>{v} {k}</b>" for k, v in info["by_cont"].items())
            kg_f = f"{info['kg']:.1f}".replace(".", ",")
            car_w = "carico" if info["loads"] == 1 else "carichi"
            lines.append(f"• <b>{f_name}</b> • {icon} {colt_lbl}: {det_c} (~{kg_f} kg • {info['loads']} {car_w})")

        tot_det = ", ".join(f"<b>{v} {k}</b>" for k, v in tot_by_cont.items())
        tot_kg_s = f"{tot_kg:.1f}".replace(".", ",")
        tot_w = "carico" if len(today_lots) == 1 else "carichi"
        lines.append("")
        lines.append(f"📊 <b>Totale complessivo oggi:</b> {tot_det} (~{tot_kg_s} kg • {len(today_lots)} {tot_w})")
        msg_campi = "\n".join(lines)

    today_feed = _get_today_feed_items(azienda_id, company_state, today_prefix)

    # Messaggio 2: ATTIVITÀ DI MAGAZZINO
    mag_events = [m for m in today_feed if str(m.get("role") or "").lower() == ROLE_MAGAZZINO]
    weighed_lots = [
        l for l in (company_state.get("lottiRaccolto") or [])
        if isinstance(l, dict)
        and str(l.get("timestamp") or "").startswith(today_prefix)
        and (l.get("pesoNettoReale") is not None or l.get("cellaStoccaggio"))
    ]
    in_viaggio = [
        l for l in today_lots
        if "viaggio" in str(l.get("stato") or "").lower() or "attesa" in str(l.get("stato") or "").lower()
    ]
    mag_lines = [
        f"📦 <b>RIEPILOGO ATTIVITÀ MAGAZZINO</b>",
        f"• Aggiornato al {today_human} alle ore {ora_str}",
        "",
    ]
    if mag_events:
        for m in mag_events[-15:]:
            hhmm = _extract_hhmm(m.get("timestamp"))
            summary_txt = (m.get("aiSummary") or m.get("text") or "Operazione magazzino").strip()
            mag_lines.append(f"• [{hhmm}] {summary_txt}")
    elif weighed_lots:
        for l in weighed_lots[:15]:
            hhmm = _extract_hhmm(l.get("timestamp"))
            netto = l.get("pesoNettoReale")
            cella = l.get("cellaStoccaggio") or "Magazzino"
            mag_lines.append(f"• [{hhmm}] {l.get('campo', 'Campo')} ({l.get('coltura', '')}): Netto <b>{netto} kg</b> → {cella}")
    else:
        mag_lines.append("Nessuna pesatura o stoccaggio in magazzino registrato finora oggi.")
    if in_viaggio:
        inv_w = "carico in arrivo" if len(in_viaggio) == 1 else "carichi in arrivo"
        mag_lines.append(f"\n⏳ <b>In attesa di pesatura:</b> {len(in_viaggio)} {inv_w} dai campi.")
    msg_magazzino = "\n".join(mag_lines)

    # Messaggio 3: ATTIVITÀ DI ORDINI E SPEDIZIONI
    comm_events = [m for m in today_feed if str(m.get("role") or "").lower() == ROLE_COMMERCIALE]
    ordini_src = company_state.get("ordiniB2B") or company_state.get("ordini") or []
    today_ordini = []
    if isinstance(ordini_src, list):
        for o in ordini_src:
            if not isinstance(o, dict):
                continue
            dt_cand = str(o.get("timestamp") or o.get("dataOrdine") or o.get("data") or o.get("createdAt") or "")
            if dt_cand.startswith(today_prefix) or dt_cand.startswith(today_human):
                today_ordini.append(o)

    ord_lines = [
        f"💼 <b>RIEPILOGO ORDINI E SPEDIZIONI</b>",
        f"• Aggiornato al {today_human} alle ore {ora_str}",
        "",
    ]
    if comm_events or today_ordini:
        for o in today_ordini[:15]:
            cliente = o.get("cliente") or o.get("ragioneSociale") or "Cliente"
            stato_o = o.get("stato") or "In lavorazione"
            prodotto_o = o.get("prodotto") or o.get("coltura") or ""
            qta_o = o.get("quantita") or o.get("colli") or ""
            det_o = f" — {qta_o} {prodotto_o}".strip() if (qta_o or prodotto_o) else ""
            ord_lines.append(f"• <b>{cliente}</b>{det_o} ({stato_o})")
        for m in comm_events[-15:]:
            hhmm = _extract_hhmm(m.get("timestamp"))
            summary_txt = (m.get("aiSummary") or m.get("text") or "Aggiornamento commerciale").strip()
            ord_lines.append(f"• [{hhmm}] {summary_txt}")
    else:
        ord_lines.append("Nessun ordine in ingresso o spedizione in uscita registrato finora oggi.")
    msg_ordini = "\n".join(ord_lines)

    # Messaggio 4: EVENTUALI ULTERIORI AVVISI
    avvisi_events = [
        m for m in today_feed
        if str(m.get("intent") or "").lower() in ("problema_campo", "avviso", "allerta", "guasto", "anomalia", "modifica_ultimo_carico")
    ]
    avv_lines = [
        f"⚠️ <b>ULTERIORI AVVISI DELLA GIORNATA</b>",
        f"• Aggiornato al {today_human} alle ore {ora_str}",
        "",
    ]
    if avvisi_events:
        for m in avvisi_events[-15:]:
            hhmm = _extract_hhmm(m.get("timestamp"))
            sender_a = m.get("sender") or "Operatore"
            campo_a = f" ({m['campo']})" if m.get("campo") else ""
            det_a = (m.get("aiSummary") or m.get("text") or "Segnalazione").strip()
            avv_lines.append(f"• [{hhmm}] <b>{sender_a}</b>{campo_a}: {det_a}")
    else:
        avv_lines.append("✅ Nessun ulteriore avviso, guasto o anomalia segnalata finora oggi.")
    msg_avvisi = "\n".join(avv_lines)

    return [msg_campi, msg_magazzino, msg_ordini, msg_avvisi]


def find_last_lot_for_operator(
    azienda_id: str,
    company_state: dict,
    username: str = "",
    nome_ufficiale: str = "",
    lot_id_hint: str = "",
    today_only: bool = False,
    campo_assegnato: str = "",
) -> Optional[dict]:
    """Trova l'ultimo lotto appartenente SOLO a questo operatore (e al suo campo assegnato). Non modifica mai carichi di altri operatori/campi."""
    lotti = company_state.get("lottiRaccolto") or []
    if not lotti:
        try:
            db_lotti = database.get_harvest_lots(azienda_id=azienda_id, limit=30)
            if db_lotti:
                company_state["lottiRaccolto"] = db_lotti
                lotti = db_lotti
        except Exception:
            pass
    if not lotti:
        return None
    if lot_id_hint:
        for l in lotti:
            if str(l.get("id") or "") == str(lot_id_hint):
                return l
        return None

    candidates = lotti
    if today_only:
        today_prefix = datetime.now().strftime("%Y-%m-%d")
        candidates = [l for l in candidates if str(l.get("timestamp") or "").startswith(today_prefix)]
        if not candidates:
            return None

    target_campo_norm = normalize_field_name(campo_assegnato, company_state).strip().lower() if campo_assegnato else ""
    if target_campo_norm:
        candidates = [
            l for l in candidates
            if normalize_field_name(l.get("campo") or "", company_state).strip().lower() == target_campo_norm
        ]
        if not candidates:
            return None

    u_low = (username or "").strip().lstrip("@").lower()
    n_low = (nome_ufficiale or "").strip().lower()
    for l in candidates:
        lu = str(l.get("username") or "").strip().lstrip("@").lower()
        lo = str(l.get("operaio") or "").strip().lower()
        if (u_low and lu and lu == u_low) or (n_low and n_low in lo):
            return l
    return None


def apply_harvest_lot_modification(
    azienda_id: str,
    company_state: dict,
    lot_obj: dict,
    action: str,
    value: Optional[int] = None,
    new_container: Optional[str] = None,
) -> Dict[str, Any]:
    """Applica modifica (set/add/subtract/cancel) a un lotto sia su JSON che su SQLite."""
    lot_id = str(lot_obj.get("id") or "")
    old_units = int(lot_obj.get("unita") or 0)
    old_kg = float(lot_obj.get("kgStimati") or 0.0)
    campo = lot_obj.get("campo") or "Campo 1"
    coltura = lot_obj.get("coltura") or "Coltura"
    cont = (new_container or lot_obj.get("contenitore") or "casse").strip()

    if action == "cancel":
        company_state["lottiRaccolto"] = [l for l in (company_state.get("lottiRaccolto") or []) if str(l.get("id") or "") != lot_id]
        try:
            database.delete_harvest_lot(lot_id, azienda_id=azienda_id)
        except Exception as e:
            print(f"[DB] Errore eliminazione lotto {lot_id}: {e}")
        save_company_state_file(azienda_id, company_state)
        return {"action": "cancel", "lot_id": lot_id, "old_units": old_units, "new_units": 0, "campo": campo, "coltura": coltura, "contenitore": cont}

    val = int(value or 0)
    if action == "add":
        new_units = max(0, old_units + val)
    elif action == "subtract":
        new_units = max(0, old_units - val)
    else:  # set
        new_units = max(0, val)

    if new_units == 0:
        return apply_harvest_lot_modification(azienda_id, company_state, lot_obj, "cancel")

    unit_w = (old_kg / old_units) if (old_units > 0 and old_kg > 0) else get_container_weight_for_crop(coltura, company_state)
    new_kg = round(new_units * unit_w, 1)

    lot_obj["unita"] = new_units
    lot_obj["contenitore"] = cont
    lot_obj["kgStimati"] = new_kg
    lot_obj["note"] = f"Carico aggiornato: {old_units} → {new_units} {cont} (~{new_kg} kg) su {campo} ({coltura})."

    try:
        database.save_harvest_lot(lot_obj, azienda_id=azienda_id)
    except Exception as e:
        print(f"[DB] Errore aggiornamento lotto {lot_id}: {e}")
    save_company_state_file(azienda_id, company_state)

    return {
        "action": action,
        "lot_id": lot_id,
        "old_units": old_units,
        "new_units": new_units,
        "new_kg": new_kg,
        "campo": campo,
        "coltura": coltura,
        "contenitore": cont,
    }


def normalize_phone_digits(raw: Optional[str]) -> str:
    """Normalizza un numero di telefono in sole cifre canoniche (gestendo 00 iniziale e prefisso 39)."""
    if not raw:
        return ""
    digits = re.sub(r"\D+", "", str(raw))
    if digits.startswith("00"):
        digits = digits[2:]
    if len(digits) == 10 and digits.startswith("3"):
        digits = "39" + digits
    return digits


def phones_match(p1: Optional[str], p2: Optional[str]) -> bool:
    """Confronto esatto tra numeri normalizzati (lunghezza minima >= 9 cifre, nessun substring match)."""
    d1 = normalize_phone_digits(p1)
    d2 = normalize_phone_digits(p2)
    if len(d1) < 9 or len(d2) < 9:
        return False
    return d1 == d2


def build_request_contact_keyboard() -> dict:
    return {
        "keyboard": [[{"text": "📱 Conferma il mio numero di telefono", "request_contact": True}]],
        "resize_keyboard": True,
        "one_time_keyboard": True,
        "is_persistent": True,
        "input_field_placeholder": "Tocca il pulsante qui sotto per confermare",
    }


def is_person_allowed_for_role(person: dict, role: str) -> bool:
    if person.get("isOwner") or person.get("isSupervisor"):
        return True
    p_rep = str(person.get("reparto") or "").strip().lower()
    if p_rep in ("supervisore", "titolare", "direzione"):
        return True
    p_role_key = str(person.get("roleKey") or "").strip()
    target_key = ROLE_TO_BOT_KEY.get(role, "botCampo")

    if p_role_key and p_role_key == target_key:
        return True
    if role == ROLE_CAMPO:
        return p_rep == "campo"
    if role == ROLE_MAGAZZINO:
        return p_rep == "magazzino"
    if role == ROLE_COMMERCIALE:
        return p_rep in ("commerciale", "ordini", "spedizioni")
    if role == ROLE_TITOLARE:
        return p_rep in ("titolare", "direzione", "supervisore")
    return False


def _person_matches_role_key(item: dict, role_key: str) -> bool:
    if not role_key:
        return True
    rep = str(item.get("reparto") or "").strip().lower()
    if role_key == "botCampo":
        return rep == "campo"
    if role_key == "botMagazzino":
        return rep == "magazzino"
    if role_key == "botCommerciale":
        return rep in ("ordini", "commerciale", "spedizioni")
    if role_key == "botTitolare":
        return bool(item.get("isSupervisor")) or rep in ("supervisore", "titolare", "direzione")
    return True


def _link_telegram_identity_to_company_state(
    azienda_id: str,
    company_state: dict,
    chat_id_str: str,
    username: str = "",
    phone_digits: str = "",
    contact_id: str = "",
    nome_hint: str = "",
    role_key: str = "",
) -> Optional[dict]:
    """Collega chat_id/username/telefono solo sul profilo del canale/bot corrispondente."""
    u_clean = (username or "").strip().lstrip("@")
    u_low = u_clean.lower()
    tb = company_state.setdefault("telegramBots", {})
    matched_obj = None

    if role_key == "botTitolare":
        lists_to_scan = [
            ("supervisori", tb.get("supervisori", [])),
            ("personale", company_state.get("personale", [])),
        ]
    elif role_key == "botCampo":
        lists_to_scan = [
            ("personale", company_state.get("personale", [])),
            ("capisquadra", company_state.get("capisquadra", [])),
        ]
    elif role_key in ("botMagazzino", "botCommerciale"):
        lists_to_scan = [
            ("personale", company_state.get("personale", [])),
        ]
    else:
        lists_to_scan = [
            ("personale", company_state.get("personale", [])),
            ("capisquadra", company_state.get("capisquadra", [])),
            ("supervisori", tb.get("supervisori", [])),
        ]

    for src_name, lst in lists_to_scan:
        if not isinstance(lst, list):
            continue
        for item in lst:
            if not isinstance(item, dict):
                continue
            if role_key and src_name == "personale" and not _person_matches_role_key(item, role_key):
                if not (contact_id and str(item.get("id") or "") == str(contact_id)):
                    continue
            hit = False
            if contact_id and str(item.get("id") or "") == str(contact_id):
                hit = True
            elif phone_digits and phones_match(item.get("telefono") or item.get("phone"), phone_digits):
                hit = True
            elif u_low and (item.get("telegramUsername") or item.get("username") or "").strip().lstrip("@").lower() == u_low:
                hit = True
            elif nome_hint and (item.get("nome") or "").strip().lower() == nome_hint.strip().lower():
                hit = True
            if hit:
                item["telegramChatId"] = chat_id_str
                item["chatId"] = chat_id_str
                if u_clean and not (item.get("telegramUsername") or item.get("username")):
                    item["telegramUsername"] = u_clean
                    if "username" in item:
                        item["username"] = u_clean
                if phone_digits and not item.get("telefono"):
                    item["telefono"] = "+" + phone_digits
                item["attivo"] = True
                item.pop("canaleRevocato", None)
                if matched_obj is None:
                    matched_obj = item

    # Rimuovi eventuale revoca per questo role_key al momento dell'attivazione riuscita
    if isinstance(tb.get("revokedContacts"), list):
        tb["revokedContacts"] = [
            r for r in tb["revokedContacts"]
            if not (
                isinstance(r, dict)
                and (not role_key or not r.get("roleKey") or r.get("roleKey") == role_key)
                and (
                    (contact_id and str(r.get("contactId") or "") == str(contact_id))
                    or (chat_id_str and str(r.get("chatId") or "").strip() == chat_id_str)
                    or (phone_digits and phones_match(r.get("telefono"), phone_digits))
                    or (u_low and str(r.get("username") or "").strip().lstrip("@").lower() == u_low)
                )
            )
        ]

    if matched_obj is not None:
        save_company_state_file(azienda_id, company_state)
    return matched_obj


async def notify_supervisors_realtime(
    company_state: dict,
    fallback_bot_token: str,
    text_msg: str,
    exclude_chat_id: Optional[str] = None,
):
    """
    Inoltra in tempo reale tutti gli aggiornamenti della giornata ai Supervisori (Titolare, Ragioniere, Responsabili)
    tramite l'unico Bot Centrale aziendale (con fallback al token sorgente), evitando duplicati verso il mittente.
    """
    tb = company_state.get("telegramBots") or {}
    tit_cfg = tb.get("botTitolare") if isinstance(tb.get("botTitolare"), dict) else {}
    cent_cfg = tb.get("botCentrale") if isinstance(tb.get("botCentrale"), dict) else {}
    bot_tok = get_central_bot_token(company_state) or (tit_cfg.get("token") or "").strip() or fallback_bot_token
    if not bot_tok:
        return

    chat_ids = set()
    for cid_raw in (tit_cfg.get("chatId"), cent_cfg.get("chatId")):
        cid = str(cid_raw or "").strip()
        if cid and cid.lstrip("-").isdigit():
            chat_ids.add(cid)
    for sup in (tb.get("supervisori") or []):
        if isinstance(sup, dict) and sup.get("attivo", True) is not False and sup.get("canaleRevocato") is not True:
            cid = str(sup.get("telegramChatId") or sup.get("chatId") or "").strip()
            if cid and cid.lstrip("-").isdigit():
                chat_ids.add(cid)
    owner_handle = str(tb.get("ownerTelegram") or "").strip().lstrip("@").lower()
    titolare_personale_cids = set()
    non_titolare_personale_cids = set()
    for p in (company_state.get("personale") or []):
        if isinstance(p, dict) and p.get("attivo", True) is not False and p.get("canaleRevocato") is not True:
            p_rep = str(p.get("reparto") or "").strip().lower()
            p_cid = str(p.get("telegramChatId") or p.get("chatId") or "").strip()
            if p_rep in ("supervisore", "titolare", "direzione"):
                if p_cid and p_cid.lstrip("-").isdigit():
                    chat_ids.add(p_cid)
                    titolare_personale_cids.add(p_cid)
            elif p_cid and p_cid.lstrip("-").isdigit():
                non_titolare_personale_cids.add(p_cid)
    # Escludi chi in Personale & Ruoli ha solo ruoli operativi (es. Caposquadra/Mulettista) e NON è Titolare
    chat_ids -= (non_titolare_personale_cids - titolare_personale_cids)

    excl = str(exclude_chat_id or "").strip()
    for cid in chat_ids:
        if excl and cid == excl:
            continue
        try:
            await send_telegram_message(bot_tok, cid, text_msg)
        except Exception as e:
            print(f"[SUPERVISOR NOTIFY] Errore invio a chat_id={cid}: {e}")


async def notify_supervisors_activation(company_state: dict, fallback_bot_token: str, text_msg: str):
    """Alias retrocompatibile per notifiche attivazione dipendenti ai Supervisori."""
    await notify_supervisors_realtime(company_state, fallback_bot_token, text_msg)


LINEA_PRODUTTIVA_KEYWORDS = ("linea", "produzion", "confezion", "lavorazion", "packaging", "pack")


def _is_linea_produttiva_person(p: dict) -> bool:
    """Riconosce il Responsabile / Addetto della Linea Produttiva (confezionamento, lavorazioni)."""
    if not isinstance(p, dict):
        return False
    rep = str(p.get("reparto") or "").strip().lower()
    txt = f"{rep} {p.get('ruolo') or ''} {p.get('role') or ''} {p.get('assegnazione') or ''} {p.get('mansione') or ''}".lower()
    if rep == "campo" or "caposquadra" in txt:
        return False
    return any(k in txt for k in LINEA_PRODUTTIVA_KEYWORDS)


def _resolve_linea_produttiva_recipients(company_state: dict, include_magazzino_fallback: bool = True) -> list:
    """Ritorna [(chat_id, nome)] dei destinatari ordini di lavorazione: prima la Linea Produttiva, poi (fallback) il Magazzino."""
    tb = company_state.get("telegramBots") or {}
    linea, magaz = [], []
    for p in (company_state.get("personale") or []):
        if not isinstance(p, dict) or p.get("attivo", True) is False or p.get("canaleRevocato") is True:
            continue
        cid = str(p.get("telegramChatId") or p.get("chatId") or "").strip()
        if not (cid and cid.lstrip("-").isdigit()):
            continue
        nome = str(p.get("nome") or "Operatore").strip()
        if _is_linea_produttiva_person(p):
            linea.append((cid, nome))
            continue
        rep_txt = f"{p.get('reparto') or ''} {p.get('ruolo') or ''} {p.get('role') or ''}".lower()
        if "magazzin" in rep_txt or "mulett" in rep_txt or "bilanc" in rep_txt or "cell" in rep_txt:
            magaz.append((cid, nome))
    for key in ("botCommerciale",):
        cfg = tb.get(key) if isinstance(tb.get(key), dict) else {}
        cid = str(cfg.get("chatId") or "").strip()
        if cid and cid.lstrip("-").isdigit():
            linea.append((cid, "Linea Produttiva"))
    result = list(linea)
    if include_magazzino_fallback:
        mag_cfg = tb.get("botMagazzino") if isinstance(tb.get("botMagazzino"), dict) else {}
        base_cid = str(mag_cfg.get("chatId") or "").strip()
        if base_cid and base_cid.lstrip("-").isdigit():
            magaz.append((base_cid, "Magazzino"))
        result += magaz
    seen, uniq = set(), []
    for cid, nome in result:
        if cid not in seen:
            seen.add(cid)
            uniq.append((cid, nome))
    return uniq


def _crop_container_info(prod_name: str, company_state: dict):
    """Ritorna (nome_coltura_canonico, contenitore, peso_kg_contenitore)."""
    low = (prod_name or "").strip().lower()
    for h in (company_state.get("harvests") or []):
        if not isinstance(h, dict):
            continue
        h_name = str(h.get("name") or "").strip()
        h_low = h_name.lower()
        h_id = str(h.get("id") or "").strip().lower()
        if low and h_low and (low == h_low or low == h_id or low in h_low or h_low in low):
            try:
                w = float(h.get("harvestContainerWeight") or h.get("unitWeight") or 0) or 5.0
            except Exception:
                w = 5.0
            return h_name, str(h.get("harvestContainer") or h.get("container") or "colli"), w
    return (prod_name or "Ortofrutta"), "colli", get_container_weight_for_crop(prod_name, company_state)


_PROD_ORDER_UNIT_RE = re.compile(
    r"(\d+(?:[.,]\d+)?)\s*(quintal[ie]|q\.?\s?li|qli|q\b|kg|chil[io]|chilogramm[io]|cassett[ae]|casse|cass[ae]|carton[ie]|platoncin[io]|vaschett[ae]|colli|collo|pedan[ae]|bins?|casson[ie])",
    re.IGNORECASE,
)
_PROD_ORDER_VERB_RE = re.compile(
    r"\b(prepar\w*|da\s+preparare|lavor(are|azione|a)\b|confezion\w*|ordin\w*|serv(ono|e)|richiest\w*|mett\w*\s+in\s+lavorazione|produrre|spedire|consegn\w*)",
    re.IGNORECASE,
)
_PROD_ORDER_STATUS_RE = re.compile(
    r"\b(iniziat\w*|avviat\w*|finit\w*|completat\w*|terminat\w*|chius\w*|prelevat\w*|scarto|netto)\b",
    re.IGNORECASE,
)


def extract_production_order_fallback(text: str, company_state: dict) -> Optional[dict]:
    """
    Estrattore deterministico per richieste di preparazione inviate da Titolare / Ragioniere / Commerciale
    (es. "Prepara 80 cassette di fragole per Ortofrutta Centrale", "Da preparare 12 quintali di datterino").
    Ritorna un oggetto 'ordine' nel formato AI oppure None.
    """
    raw = (text or "").strip()
    if not raw or not _PROD_ORDER_VERB_RE.search(raw) or _PROD_ORDER_STATUS_RE.search(raw):
        return None
    low = raw.lower()
    crops = []
    for h in (company_state.get("harvests") or []):
        if isinstance(h, dict) and h.get("name"):
            crops.append(str(h.get("name")).strip())
    crops.sort(key=len, reverse=True)

    def _find_crop(fragment: str) -> str:
        fl = fragment.lower()
        for c in crops:
            cl = c.lower()
            if cl and cl in fl:
                return c
        for c in crops:
            for w in re.findall(r"[a-zàèéìòù]+", c.lower()):
                if len(w) >= 5 and w[:-1] in fl and w not in ("industria", "tavola", "normale"):
                    return c
        return ""

    righe = []
    matches = list(_PROD_ORDER_UNIT_RE.finditer(raw))
    for i, m in enumerate(matches):
        qty = float(m.group(1).replace(",", "."))
        unit = m.group(2).lower()
        seg_end = matches[i + 1].start() if i + 1 < len(matches) else len(raw)
        seg = raw[m.end():seg_end]
        crop = _find_crop(seg) or _find_crop(raw[max(0, m.start() - 40):m.start()])
        if not crop and len(matches) == 1:
            crop = _find_crop(raw)
        if not crop:
            continue
        peso_kg = None
        if unit.startswith("quintal") or unit.startswith("q"):
            peso_kg = qty * 100.0
            unit_lbl = "kg"
        elif unit in ("kg",) or unit.startswith("chil"):
            peso_kg = qty
            unit_lbl = "kg"
        else:
            unit_lbl = m.group(2)
        righe.append({"coltura": crop, "quantita": qty, "tipo_imballo": unit_lbl, "peso_kg": peso_kg})
    if not righe:
        return None

    cliente = None
    m_cli = re.search(r"\b(?:per\s+(?:il\s+cliente\s+|cliente\s+)?|cliente\s*:?\s*)([A-Z][\w&'.\-]*(?:\s+(?:[A-Z][\w&'.\-]*|di|del|della|srl|spa|s\.r\.l\.))*)", raw)
    if m_cli:
        cand = m_cli.group(1).strip(" .,:;")
        if cand and not _find_crop(cand) and cand.lower() not in ("oggi", "domani", "lunedi", "lunedì"):
            cliente = cand
    data_cons = datetime.now().strftime("%Y-%m-%d")
    if "dopodomani" in low:
        data_cons = (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d")
    elif "domani" in low:
        data_cons = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
    return {"cliente": cliente, "data_consegna": data_cons, "note": raw, "righe": righe}


async def send_work_order_to_magazzino_telegram(company_state: dict, ordine_rec: dict, exclude_chat_id: Optional[str] = None) -> dict:
    """Invia tramite il Bot Centrale al Responsabile della Linea Produttiva (e, in fallback, al Magazzino) l'ordine da preparare."""
    tb = company_state.get("telegramBots") or {}
    mag_cfg = tb.get("botMagazzino") if isinstance(tb.get("botMagazzino"), dict) else {}
    mag_tok = get_central_bot_token(company_state) or (mag_cfg.get("token") or "").strip()
    if not mag_tok:
        return {"sent": False, "recipients": 0, "reason": "missing_bot_token"}

    excl = str(exclude_chat_id or "").strip()
    recips = [(cid, n) for cid, n in _resolve_linea_produttiva_recipients(company_state) if not (excl and cid == excl)]
    chat_ids = {cid for cid, _ in recips}
    recipient_names = [n for _, n in recips]

    if not chat_ids:
        return {"sent": False, "recipients": 0, "reason": "no_recipients"}

    righe = ordine_rec.get("righe") or []
    righe_lines = []
    for r in righe:
        prod = r.get("prodotto") or r.get("coltura") or "Prodotto"
        colli = r.get("colli") or r.get("quantita") or 0
        imb = r.get("imballo") or r.get("tipo_imballo") or "colli"
        kg = float(r.get("pesoRichiestoKg") or 0)
        qli_str = f"{kg / 100:.2f}".replace(".", ",") if kg > 0 else "—"
        colli_part = f"{int(colli) if float(colli).is_integer() else colli} {imb}" if colli else imb
        righe_lines.append(f"  • <b>{prod}</b>: {colli_part} ({qli_str} Q.li)")

    note_txt = (ordine_rec.get("note") or "").strip()
    data_cons = (ordine_rec.get("dataConsegna") or "Oggi").strip()
    cliente = (ordine_rec.get("cliente") or "Cliente").strip()
    richiedente = (ordine_rec.get("richiedente") or ordine_rec.get("operatore") or "Direzione").strip()
    msg_html = (
        f"⚙️ <b>NUOVO ORDINE DA PREPARARE — LINEA PRODUTTIVA</b>\n"
        f"• <b>Richiesto da:</b> {richiedente}\n"
        f"• <b>Cliente / Destinazione:</b> {cliente}\n"
        f"• <b>Consegna prevista:</b> {data_cons}\n"
        + ("\n".join(righe_lines) + "\n" if righe_lines else "")
        + (f"• <b>Note:</b> {note_txt}\n" if note_txt else "")
        + "\n<i>Rispondi in chat o vocale quando avvii (\"Iniziata lavorazione "
        + f"{cliente}\") o chiudi (\"Finita lavorazione {cliente}: prelevati X kg, netto Y kg, scarto Z kg, N pedane\").</i>"
    )

    sent_ids = []
    for cid in chat_ids:
        try:
            await send_telegram_message(mag_tok, cid, msg_html)
            sent_ids.append(cid)
        except Exception as e:
            print(f"[MAGAZZINO LAVORAZIONE TG] Errore invio a chat_id={cid}: {e}")
    return {"sent": len(sent_ids) > 0, "recipients": len(sent_ids), "names": recipient_names}


def sync_lavorazione_to_spedizioni(company_state: dict, ordine_rec: dict):
    """Sincronizza una lavorazione pronta per la spedizione dentro spedizioniLive."""
    if str(ordine_rec.get("stato") or "") != "pronto_spedizione":
        return
    sp_list = company_state.setdefault("spedizioniLive", [])
    lav_id = ordine_rec.get("id")
    existing = next((s for s in sp_list if isinstance(s, dict) and s.get("lavorazioneId") == lav_id), None)
    stato_sp = existing.get("stato", "prep") if existing else "prep"
    rec = {
        "id": existing.get("id") if existing else f"sp_{datetime.now().strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}",
        "lavorazioneId": lav_id,
        "cliente": ordine_rec.get("cliente") or "Cliente",
        "dataConsegna": ordine_rec.get("dataConsegna") or datetime.now().strftime("%Y-%m-%d"),
        "righe": ordine_rec.get("righe") or [],
        "pedane": int(ordine_rec.get("pedane") or 1),
        "mezzoTrasporto": ordine_rec.get("mezzoTrasporto") or "Pedana in EPAL",
        "colli": int(ordine_rec.get("colli") or 0),
        "pesoGrezzoKg": float(ordine_rec.get("pesoGrezzoPrelevatoKg") or 0),
        "pesoNettoKg": float(ordine_rec.get("pesoNettoLavoratoKg") or ordine_rec.get("pesoRichiestoTotKg") or 0),
        "pesoScartoKg": float(ordine_rec.get("pesoScartoKg") or 0),
        "operatore": ordine_rec.get("operatore") or "Magazzino",
        "note": ordine_rec.get("note") or "",
        "stato": stato_sp,
        "updatedAt": datetime.now().isoformat(),
    }
    if existing:
        existing.update(rec)
    else:
        sp_list.insert(0, rec)
        company_state["spedizioniLive"] = sp_list[:200]


def _clear_operator_ram_sessions(chat_id_str: str) -> None:
    """Pulisce tutte le sessioni attive in RAM per uno specifico chat_id Telegram."""
    cid = str(chat_id_str or "").strip()
    if not cid:
        return
    MULETTISTA_WEIGH_SESSIONS.pop(cid, None)
    MAGAZZINIERE_FLOW_SESSIONS.pop(cid, None)
    PENDING_LOT_EDIT.pop(cid, None)
    PENDING_HARVEST_FIELD.pop(cid, None)
    for k in list(TELEGRAM_ORDER_SESSIONS.keys()):
        if isinstance(k, tuple) and len(k) >= 2 and str(k[1]) == cid:
            TELEGRAM_ORDER_SESSIONS.pop(k, None)
        elif str(k) == cid:
            TELEGRAM_ORDER_SESSIONS.pop(k, None)


def _sanitize_company_rbac_state(azienda_id: str, state: dict) -> bool:
    """
    Routine sicura e idempotente di bonifica RBAC:
    - Deduplica record identici in personale (stesso chat_id + stesso ruolo, mantiene il più recente)
    - Azzera telegramChatId su record già marcati attivo=False o canaleRevocato=True
    - Rimuove voci orfane in capisquadra e telegramBots.supervisori non presenti in personale
    - NON tocca carichi_raccolta, pesateMagazzino o ordini_lavorazione.
    """
    if not isinstance(state, dict):
        return False
    changed = False
    pers = state.get("personale")
    if not isinstance(pers, list):
        pers = []
        state["personale"] = pers

    cleaned_pers = []
    seen_chat_role = {}
    for p in pers:
        if not isinstance(p, dict):
            changed = True
            continue
        p_copy = dict(p)
        is_inactive = (p_copy.get("attivo") is False) or (p_copy.get("canaleRevocato") is True)
        if is_inactive:
            if p_copy.get("telegramChatId") or p_copy.get("chatId") or p_copy.get("telefono") or p_copy.get("phone"):
                p_copy["telegramChatId"] = ""
                p_copy["chatId"] = ""
                p_copy["telefono"] = ""
                p_copy["phone"] = ""
                changed = True
            cleaned_pers.append(p_copy)
            continue
        p_chat = str(p_copy.get("telegramChatId") or p_copy.get("chatId") or "").strip()
        p_role = infer_role_from_person(p_copy)
        if p_chat:
            key = (p_chat, p_role)
            if key in seen_chat_role:
                # Sostituisci il vecchio duplicato con quello più recente
                cleaned_pers[seen_chat_role[key]] = p_copy
                changed = True
                continue
            seen_chat_role[key] = len(cleaned_pers)
        cleaned_pers.append(p_copy)

    if len(cleaned_pers) != len(pers):
        changed = True
    state["personale"] = cleaned_pers

    valid_ids = {str(p.get("id") or "").strip() for p in cleaned_pers if p.get("id")}
    valid_chats = {
        str(p.get("telegramChatId") or p.get("chatId") or "").strip()
        for p in cleaned_pers
        if p.get("attivo") is not False and p.get("canaleRevocato") is not True
        and str(p.get("telegramChatId") or p.get("chatId") or "").strip()
    }
    valid_titolare_chats = {
        str(p.get("telegramChatId") or p.get("chatId") or "").strip()
        for p in cleaned_pers
        if p.get("attivo") is not False and p.get("canaleRevocato") is not True
        and infer_role_from_person(p) == ROLE_TITOLARE
        and str(p.get("telegramChatId") or p.get("chatId") or "").strip()
    }

    # Pulisci capisquadra orfani
    caps = state.get("capisquadra")
    if isinstance(caps, list):
        new_caps = [c for c in caps if isinstance(c, dict) and str(c.get("id") or "").strip() in valid_ids]
        if len(new_caps) != len(caps):
            state["capisquadra"] = new_caps
            changed = True

    # Pulisci supervisori legacy orfani o non più Titolare
    tb = state.get("telegramBots")
    if isinstance(tb, dict):
        sups = tb.get("supervisori")
        if isinstance(sups, list):
            new_sups = [
                s for s in sups
                if isinstance(s, dict)
                and (
                    str(s.get("id") or "").strip() in valid_ids
                    or str(s.get("telegramChatId") or s.get("chatId") or "").strip() in valid_titolare_chats
                )
            ]
            if len(new_sups) != len(sups):
                tb["supervisori"] = new_sups
                changed = True
        for bot_k in ("botTitolare", "botCentrale"):
            bk = tb.get(bot_k)
            if isinstance(bk, dict):
                bcid = str(bk.get("chatId") or "").strip()
                if bcid and bcid not in valid_titolare_chats and bcid in valid_chats:
                    bk["chatId"] = ""
                    changed = True

    return changed


def _run_startup_rbac_sanitization() -> None:
    """Esegue la bonifica RBAC all'avvio su tutte le aziende registrate in aziende_data/."""
    data_dir = os.path.join(BASE_DIR, "aziende_data")
    if not os.path.isdir(data_dir):
        return
    for entry in os.listdir(data_dir):
        st_path = os.path.join(data_dir, entry, "state.json")
        if not os.path.isfile(st_path):
            continue
        try:
            with open(st_path, "r", encoding="utf-8") as f:
                st = json.load(f)
            if _sanitize_company_rbac_state(entry, st):
                save_company_state_file(entry, st)
                print(f"[STARTUP] Bonifica RBAC completata per azienda '{entry}'.")
        except Exception as exc:
            print(f"[STARTUP] Errore bonifica RBAC azienda '{entry}': {exc}")


def resolve_authorized_sender(company_state: dict, user_id_str: str, username: str, sender_name: str):
    """
    Identifica il mittente sul Bot Centrale usando ESCLUSIVAMENTE company_state["personale"]
    (record con attivo != False e canaleRevocato != True) come unica fonte di verità RBAC.
    Nessun override hardcoded, nessun fallback automatico a Titolare o Accesso Completo Multi-Ruolo.
    Ritorna: (status, matched_person, active_role, allowed_roles, mansione_label)
      status in {"authorized", "revoked", "unregistered"}
    """
    tb = company_state.get("telegramBots", {}) if isinstance(company_state.get("telegramBots"), dict) else {}
    user_handle = (username or "").strip().lstrip("@").lower()
    sender_low = (sender_name or "").strip().lower()
    revoked_list = tb.get("revokedContacts", []) if isinstance(tb.get("revokedContacts"), list) else []

    def is_in_revoked(person_obj: Optional[dict] = None, role_key_scope: str = "") -> bool:
        p_id = str(person_obj.get("id", "")) if person_obj else ""
        p_user = (person_obj.get("telegramUsername") or person_obj.get("username") or "").strip().lstrip("@").lower() if person_obj else ""
        p_chat = str(person_obj.get("telegramChatId") or person_obj.get("chatId") or "").strip() if person_obj else ""
        p_tel = str(person_obj.get("telefono") or person_obj.get("phone") or "").strip() if person_obj else ""
        for r in revoked_list:
            if not isinstance(r, dict):
                continue
            r_role = str(r.get("roleKey") or "").strip()
            if role_key_scope and r_role and r_role != role_key_scope:
                continue
            r_id = str(r.get("contactId") or "").strip()
            r_user = str(r.get("username") or "").strip().lstrip("@").lower()
            r_chat = str(r.get("chatId") or "").strip()
            r_tel = str(r.get("telefono") or "").strip()
            if p_id and r_id and p_id == r_id:
                return True
            if user_handle and r_user and user_handle == r_user:
                return True
            if p_user and r_user and p_user == r_user:
                return True
            if user_id_str and r_chat and user_id_str == r_chat:
                return True
            if p_chat and r_chat and p_chat == r_chat:
                return True
            if p_tel and r_tel and phones_match(p_tel, r_tel):
                return True
        return False

    pers_all = company_state.get("personale", []) if isinstance(company_state.get("personale"), list) else []
    candidates = [("personale", dict(item)) for item in pers_all if isinstance(item, dict)]

    matched_entries = []
    seen_match_ids = set()

    def _add_match(src_name: str, cs: dict):
        uniq = f"{src_name}:{cs.get('id') or cs.get('nome') or id(cs)}"
        if uniq not in seen_match_ids:
            seen_match_ids.add(uniq)
            matched_entries.append((src_name, cs))

    # Priorità 1: Match esatto per Chat ID
    if user_id_str:
        for src_name, cs in candidates:
            cs_chat = str(cs.get("telegramChatId") or cs.get("chatId") or "").strip()
            cs_prev = str(cs.get("previousTelegramChatId") or cs.get("previousChatId") or "").strip()
            if (cs_chat and user_id_str == cs_chat) or (cs_prev and user_id_str == cs_prev):
                _add_match(src_name, cs)

    # Priorità 2: Match esatto per username Telegram
    if user_handle:
        for src_name, cs in candidates:
            cs_user = (cs.get("telegramUsername") or cs.get("username") or "").strip().lstrip("@").lower()
            if cs_user and user_handle == cs_user:
                _add_match(src_name, cs)

    # Priorità 3: Match stretto per nome (solo se nessun match forte precedente)
    if not matched_entries and sender_low and len(sender_low) >= 3:
        for src_name, cs in candidates:
            cs_user = (cs.get("telegramUsername") or cs.get("username") or "").strip().lstrip("@").lower()
            if user_handle and cs_user and cs_user != user_handle:
                continue
            cs_nome = (cs.get("nome") or "").strip().lower()
            if cs_nome and len(cs_nome) >= 3 and (cs_nome == sender_low or sender_low.split()[0] == cs_nome):
                _add_match(src_name, cs)

    active_entries = []
    revoked_entries = []
    for src_name, cs in matched_entries:
        inferred = infer_role_from_person(cs)
        rk_scope = ROLE_TO_BOT_KEY.get(inferred, "")
        if cs.get("canaleRevocato") is True or cs.get("attivo") is False or is_in_revoked(cs, rk_scope):
            revoked_entries.append((src_name, cs))
        else:
            active_entries.append((src_name, cs))

    if active_entries:
        sup_entry = next((cs for _, cs in active_entries if infer_role_from_person(cs) == ROLE_TITOLARE), None)
        if sup_entry:
            merged_sup = dict(sup_entry)
            for _, cs in active_entries:
                if not merged_sup.get("campoAssegnato") and cs.get("campoAssegnato"):
                    merged_sup["campoAssegnato"] = cs.get("campoAssegnato")
                if not merged_sup.get("assegnazione") and cs.get("assegnazione"):
                    merged_sup["assegnazione"] = cs.get("assegnazione")
            return "authorized", merged_sup, ROLE_TITOLARE, [ROLE_TITOLARE, ROLE_CAMPO, ROLE_MAGAZZINO, ROLE_COMMERCIALE], get_mansione_label(merged_sup, ROLE_TITOLARE)

        primary = dict(active_entries[0][1])
        active_role = infer_role_from_person(primary)
        allowed_roles = list(dict.fromkeys(infer_role_from_person(cs) for _, cs in active_entries))
        return "authorized", primary, active_role, allowed_roles, get_mansione_label(primary, active_role)

    if revoked_entries or is_in_revoked(None):
        rev_obj = revoked_entries[0][1] if revoked_entries else {"nome": sender_name}
        rev_role = infer_role_from_person(rev_obj)
        return "revoked", rev_obj, rev_role, [], get_mansione_label(rev_obj, rev_role)

    return "unregistered", None, "", [], ""


def build_unauthorized_message(status: str, role: str, sender_display: str, matched: Optional[dict], mansione_label: str) -> str:
    channel_name = get_channel_display_name(role) if role else "Bot Centrale Aziendale"
    nome = (matched.get("nome") if matched else None) or sender_display or "Collaboratore"
    if status == "revoked":
        return (
            f"⛔ <b>Accesso non abilitato</b>\n\n"
            f"Ciao <b>{nome}</b>, il tuo account è stato rimosso e non sei più abilitato all'invio di comunicazioni su questo bot aziendale.\n\n"
            f"📞 <b>Contatta il titolare</b> per farti abilitare nuovamente."
        )
    if status == "wrong_channel":
        return (
            f"⛔ <b>Operazione non pertinente al tuo ruolo</b>\n\n"
            f"Ciao <b>{mansione_label} {nome}</b>, risulti abilitato per <b>{channel_name}</b> e non puoi eseguire operazioni di un altro reparto.\n\n"
            f"📞 <b>Contatta il titolare</b> se hai bisogno di cambiare o estendere il tuo ruolo."
        )
    return (
        f"⛔ <b>Utente non abilitato</b>\n\n"
        f"Non risulti registrato né abilitato all'invio di comunicazioni su questo bot aziendale.\n\n"
        f"📞 <b>Contatta il titolare</b> per farti abilitare."
    )


def build_out_of_scope_message(
    active_role: str,
    mansione_label: str,
    nome: str,
    lang_code: str = "it",
    requested_role: str = "",
    ai_reply: str = "",
    reason_code: str = "",
) -> str:
    """Costruisce il messaggio di avviso quando l'operatore invia una richiesta non pertinente al ruolo assegnato."""
    nome = _format_short_person_name(nome)
    role_desc_it = {
        ROLE_CAMPO: "Campo & Raccolta (puoi inviare solo carichi in cassette, cartoni o cassoni (bins), modifiche/annullamento dell'ultimo carico e segnalazioni dal campo — i pesi in kg possono essere inviati solo dal Mulettista / Magazzino)",
        ROLE_MAGAZZINO: "Magazzino & Bilancia (puoi inviare solo pesature alla bilancia, stoccaggi in cella frigo e avanzamento lavorazioni)",
        ROLE_COMMERCIALE: "Commerciale & Ordini (puoi inviare solo nuovi ordini clienti B2B e richieste disponibilità)",
    }.get(active_role, "il tuo reparto assegnato")

    req_label_it = {
        ROLE_CAMPO: "Campo & Raccolta",
        ROLE_MAGAZZINO: "Magazzino & Bilancia",
        ROLE_COMMERCIALE: "Commerciale & Ordini",
        ROLE_TITOLARE: "Direzione / Titolare",
    }.get(requested_role, "un altro reparto")

    lc = (lang_code or "it").strip().lower()[:2]
    if active_role == ROLE_CAMPO and reason_code == "peso_non_consentito":
        if lc == "it":
            return (
                f"⛔ <b>Invio pesi non consentito per il ruolo Caposquadra</b>\n\n"
                f"Ciao <b>{mansione_label} {nome}</b>, non puoi inviare pesi (kg / quintali): la comunicazione dei pesi è riservata esclusivamente al <b>Mulettista / Magazzino</b>.\n\n"
                f"🎯 <b>Puoi inviare solo carichi espressi in:</b>\n"
                f"• <b>Cassette</b>\n"
                f"• <b>Cartoni</b>\n"
                f"• <b>Cassoni (bins)</b>\n\n"
                f"<i>Esempio: \"40 cassette di fragole\", \"100 cartoni\", \"2 cassoni (bins)\".</i>"
            )
        if ai_reply:
            return f"⛔ <b>{ai_reply}</b>\n\n👤 <b>{mansione_label} {nome}</b>"
        fallback_i18n = {
            "en": "Weights (kg) can only be submitted by the Forklift Operator / Warehouse. As Team Leader, please send only quantities in crates (cassette), cartons (cartoni), or bins (cassoni).",
            "ro": "Greutățile (kg) pot fi trimise doar de stivuitorist / depozit. Ca șef de echipă, trimite doar cantități în lădițe (cassette), cartoane (cartoni) sau containere (cassoni/bins).",
            "es": "Los pesos (kg) solo pueden ser enviados por el carretillero / almacén. Como jefe de cuadrilla, envía solo cantidades en cajas (cassette), cartones (cartoni) o bins (cassoni).",
            "fr": "Les poids (kg) ne peuvent être envoyés que par le cariste / entrepôt. En tant que chef d'équipe, envoyez uniquement des quantités en caisses (cassette), cartons (cartoni) ou pallox (cassoni/bins).",
        }.get(
            lc,
            "Weights (kg) can only be submitted by the Forklift Operator / Warehouse. As Team Leader, please send only quantities in crates (cassette), cartons (cartoni), or bins (cassoni).",
        )
        return f"⛔ <b>{fallback_i18n}</b>\n\n👤 <b>{mansione_label} {nome}</b>"

    if lc != "it" and ai_reply:
        return f"⛔ <b>{ai_reply}</b>\n\n👤 <b>{mansione_label} {nome}</b>"
    if ai_reply and lc == "it":
        return (
            f"⛔ <b>Messaggio non pertinente al ruolo assegnato</b>\n\n"
            f"Ciao <b>{mansione_label} {nome}</b>, {ai_reply}\n\n"
            f"🎯 <b>Ruolo abilitato:</b> {role_desc_it}."
        )
    return (
        f"⛔ <b>Messaggio non pertinente al ruolo assegnato</b>\n\n"
        f"Ciao <b>{mansione_label} {nome}</b>, questo messaggio riguarda <b>{req_label_it}</b> e non è pertinente al ruolo che ti è stato assegnato.\n\n"
        f"🎯 <b>Ruolo abilitato:</b> {role_desc_it}."
    )


def get_container_weight_for_crop(colt_nome: str, company_state: dict) -> float:
    low = (colt_nome or "").strip().lower()
    for h in company_state.get("harvests", []):
        h_name = str(h.get("name") or "").strip().lower()
        h_id = str(h.get("id") or "").strip().lower()
        if low and (low == h_name or low == h_id or low in h_name or h_name in low):
            w = h.get("harvestContainerWeight") or h.get("unitWeight")
            if w:
                try:
                    return float(w)
                except Exception:
                    pass
    return 5.0


# --- WEBHOOK TELEGRAM DINAMICO MULTI-AZIENDA (BOT CENTRALE UNICO) ---

PROCESSED_TG_UPDATE_IDS: set = set()
PROCESSED_TG_UPDATE_ORDER: list = []

@app.post("/api/webhook/telegram/{bot_token}")
async def telegram_webhook_handler(bot_token: str, request: Request):
    payload = await request.json()
    _upd_id = payload.get("update_id")
    if _upd_id is not None:
        if _upd_id in PROCESSED_TG_UPDATE_IDS:
            return {"ok": True}
        PROCESSED_TG_UPDATE_IDS.add(_upd_id)
        PROCESSED_TG_UPDATE_ORDER.append(_upd_id)
        if len(PROCESSED_TG_UPDATE_ORDER) > 1000:
            _old_id = PROCESSED_TG_UPDATE_ORDER.pop(0)
            PROCESSED_TG_UPDATE_IDS.discard(_old_id)
    
    # 1. Gestione Callback Query (Click su pulsanti selezione campi / inviti / modifica carico)
    callback_query = payload.get("callback_query")
    if callback_query:
        cq_id = callback_query.get("id")
        cq_data = callback_query.get("data", "")
        cq_from = callback_query.get("from") or {}
        cq_chat_id = callback_query.get("message", {}).get("chat", {}).get("id") or cq_from.get("id")
        cq_username = cq_from.get("username", "")
        cq_sender = (cq_from.get("first_name", "") + " " + cq_from.get("last_name", "")).strip() or (f"@{cq_username}" if cq_username else "Utente")
        
        azienda_id, company_state = resolve_company_by_bot_token(bot_token)
        if not azienda_id or company_state is None:
            print("[TELEGRAM] Callback ignorata: token bot non associato ad alcuna azienda")
            return {"ok": True}

        # 1a. Conferma invito monouso con pulsante inline diretto sotto il messaggio (1 tocco su tutti i dispositivi)
        if cq_data.startswith("confirm_inv:"):
            inv_code = cq_data.split(":", 1)[1].strip()
            cq_msg_id = (callback_query.get("message") or {}).get("message_id")
            inv = database.get_telegram_invite(inv_code)
            if not inv or inv.get("azienda_id") != azienda_id:
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Invito già utilizzato o scaduto")
                await edit_telegram_reply_markup(bot_token, cq_chat_id, cq_msg_id, {"inline_keyboard": []})
                await send_telegram_message(
                    bot_token,
                    cq_chat_id,
                    "⛔ Questo invito non è più valido, è scaduto oppure è già stato confermato.\n\n📞 Se serve, chiedi al titolare di inviarti un nuovo invito.",
                )
                return {"ok": True}

            target_role_key = inv.get("role_key") or "botCampo"
            inv_role = BOT_KEY_TO_ROLE.get(target_role_key, ROLE_CAMPO)
            channel_name = get_channel_display_name(inv_role)

            matched_obj = _link_telegram_identity_to_company_state(
                azienda_id,
                company_state,
                str(cq_chat_id),
                username=cq_username,
                phone_digits=inv.get("telefono") or "",
                contact_id=inv.get("contact_id") or "",
                nome_hint=inv.get("nome") or "",
                role_key=target_role_key,
            )
            database.consume_telegram_invite(inv_code, str(cq_chat_id))
            PENDING_PHONE_INVITES.pop(str(cq_chat_id), None)

            nome_ok = inv.get("nome") or (matched_obj.get("nome") if matched_obj else cq_sender)
            ruolo_ok = inv.get("ruolo") or (matched_obj.get("ruolo") if matched_obj else get_mansione_label(matched_obj, inv_role))
            campo_ok = inv.get("campo_assegnato") or (matched_obj.get("campoAssegnato") if matched_obj else "") or (matched_obj.get("assegnazione") if matched_obj else "")

            nome_short = _format_short_person_name(nome_ok)
            if inv_role == ROLE_CAMPO:
                ass_label = "Caposquadra ai Campi"
            else:
                ass_label = (ruolo_ok or campo_ok or channel_name).strip()

            activation_msg = (
                f"✅ <b>Attivazione completata!</b>\n"
                f"👤 <b>{nome_short}</b>\n"
                f"📍 <b>Assegnazione:</b> {ass_label}"
            )
            await answer_telegram_callback_query(bot_token, cq_id, "✅ Attivazione completata!")
            await edit_telegram_reply_markup(bot_token, cq_chat_id, cq_msg_id, {"inline_keyboard": []})
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                activation_msg,
                reply_markup={"remove_keyboard": True},
            )
            print(f"[TELEGRAM] Invito inline {inv_code} confermato da {nome_short} (@{cq_username}, chat_id={cq_chat_id}, ruolo={inv_role})")
            return {"ok": True}

        auth_status, matched_cs, active_role, allowed_roles, mansione_label = resolve_authorized_sender(
            company_state, str(cq_chat_id), cq_username, cq_sender
        )
        if auth_status != "authorized":
            await answer_telegram_callback_query(bot_token, cq_id, "⛔ Utente non abilitato")
            unauth_msg = build_unauthorized_message(auth_status, active_role, cq_sender, matched_cs, mansione_label)
            await send_telegram_message(bot_token, cq_chat_id, unauth_msg, reply_markup={"remove_keyboard": True})
            return {"ok": True}

        if cq_data.startswith(("take_order:", "report_issue:", "complete_order:", "confirm_complete:")):
            user_order_roles = _classify_person_order_roles(matched_cs, mansione_label)
            if "RESPONSABILE_LINEA" not in user_order_roles:
                await answer_telegram_callback_query(
                    bot_token,
                    cq_id,
                    "⛔ Operazione riservata al Magazziniere",
                    show_alert=True,
                )
                return {"ok": True}

            cq_msg_id = (callback_query.get("message") or {}).get("message_id")
            action_key, id_ordine = cq_data.split(":", 1)
            id_ordine = id_ordine.strip()
            resp_id = str(matched_cs.get("id") or cq_chat_id)
            resp_nome = str(matched_cs.get("nome") or cq_sender).strip()

            if action_key == "take_order":
                ord_mg = database.get_ordine_lavorazione(azienda_id, id_ordine)
                if not ord_mg:
                    await answer_telegram_callback_query(bot_token, cq_id, "❌ Ordine non trovato", show_alert=True)
                    return {"ok": True}
                if ord_mg.get("stato") != "DA_LAVORARE" or str(ord_mg.get("linea_assegnata") or "").strip():
                    chi = _format_short_person_name(ord_mg.get("responsabile_nome") or "un altro operatore")
                    st = ord_mg.get("stato") or ""
                    await answer_telegram_callback_query(
                        bot_token,
                        cq_id,
                        f"⚠️ Ordine già in stato {st} (gestito da {chi}).",
                        show_alert=True,
                    )
                    if cq_msg_id:
                        await edit_telegram_message_text(
                            bot_token,
                            cq_chat_id,
                            cq_msg_id,
                            _format_order_card_text(ord_mg),
                            reply_markup={"inline_keyboard": []},
                        )
                    return {"ok": True}

                all_ords_mg = database.list_ordini_lavorazione(azienda_id, limit=100)
                ord_num_lbl = _get_order_display_num(all_ords_mg, id_ordine)
                stock_info = _get_warehouse_stock_summary(company_state, ord_mg.get("prodotto", ""), ord_mg.get("quantita", ""), all_ords_mg)
                MAGAZZINIERE_FLOW_SESSIONS[str(cq_chat_id)] = {
                    "step": "pedane",
                    "id_ordine": id_ordine,
                    "ord_num": ord_num_lbl,
                    "cliente": ord_mg.get("cliente_canale", ""),
                    "prodotto": ord_mg.get("prodotto", ""),
                    "formato": ord_mg.get("formato_confezione", ""),
                    "quantita": ord_mg.get("quantita", ""),
                    "fabbisogno_pedane": stock_info["fabbisogno_pedane"],
                    "pedane_disp": stock_info["pedane_disp"],
                    "qli_fmt": stock_info["qli_fmt"],
                    "ts": datetime.now().timestamp(),
                }
                max_ped_opts = min(12, max(stock_info["fabbisogno_pedane"] + 2, stock_info["pedane_disp"], 6))
                kb_rows = []
                row_buf = []
                for n_p in range(1, max_ped_opts + 1):
                    lbl_p = f"📦 {n_p} pedana" if n_p == 1 else f"📦 {n_p} pedane"
                    row_buf.append({"text": lbl_p, "callback_data": f"mg_ped:{n_p}"})
                    if len(row_buf) == 3:
                        kb_rows.append(row_buf)
                        row_buf = []
                if row_buf:
                    kb_rows.append(row_buf)
                kb_rows.append([{"text": "❌ Annulla", "callback_data": "mg_cancel"}])
                step2_txt = (
                    f"📦 <b>Step 2/5 — Pedane da destinare alla linea</b>\n\n"
                    f"• Ordine: <b>{ord_num_lbl}</b> — <b>{ord_mg.get('cliente_canale', '')}</b>\n"
                    f"• Prodotto: <b>{ord_mg.get('prodotto', '')}</b> ({ord_mg.get('formato_confezione', '')})\n"
                    f"• Quantità ordine: <b>{ord_mg.get('quantita', '')}</b>\n"
                    f"• Pedane teoriche necessarie: <b>{stock_info['fabbisogno_pedane']}</b>\n"
                    f"• Disponibilità reale a magazzino: <b>{stock_info['pedane_disp']} pedane</b> ({stock_info['qli_fmt']} Q.li)\n\n"
                    f"Seleziona quante <b>pedane</b> inviare effettivamente alla linea:"
                )
                await answer_telegram_callback_query(bot_token, cq_id, "✅ Avvio configurazione lavorazione")
                if cq_msg_id:
                    await edit_telegram_message_text(
                        bot_token,
                        cq_chat_id,
                        cq_msg_id,
                        step2_txt,
                        reply_markup={"inline_keyboard": kb_rows},
                    )
                else:
                    await send_telegram_message(
                        bot_token,
                        cq_chat_id,
                        step2_txt,
                        reply_markup={"inline_keyboard": kb_rows},
                    )
                return {"ok": True}

            if action_key == "report_issue":
                ordine = database.get_ordine_lavorazione(azienda_id, id_ordine)
                if not ordine:
                    await answer_telegram_callback_query(bot_token, cq_id, "❌ Ordine non trovato", show_alert=True)
                    return {"ok": True}
                if ordine.get("stato") in ("PRONTO_PER_SPEDIZIONE", "BLOCCATO"):
                    await answer_telegram_callback_query(
                        bot_token,
                        cq_id,
                        f"⚠️ L'ordine è già in stato {ordine.get('stato')}.",
                        show_alert=True,
                    )
                    if cq_msg_id:
                        await edit_telegram_reply_markup(bot_token, cq_chat_id, cq_msg_id, reply_markup={"inline_keyboard": []})
                    return {"ok": True}

                await answer_telegram_callback_query(bot_token, cq_id, "⚠️ Scrivi il problema nella risposta")
                if cq_msg_id:
                    await edit_telegram_reply_markup(bot_token, cq_chat_id, cq_msg_id, reply_markup={"inline_keyboard": []})
                _set_order_session(azienda_id, str(cq_chat_id), {
                    "mode": "report_issue",
                    "id_ordine": id_ordine,
                    "orig_msg_id": cq_msg_id,
                })
                await send_telegram_message(
                    bot_token,
                    cq_chat_id,
                    f"⚠️ <b>Segnalazione Problema [{id_ordine}]</b>\n"
                    f"Scrivi qui sotto la motivazione del blocco (es. <i>Mancano 50 kg di pomodoro in cella</i>).\n"
                    f"Invia /annulla per annullare.",
                    reply_markup={"force_reply": True, "selective": True},
                )
                return {"ok": True}

            if action_key == "complete_order":
                ordine = database.get_ordine_lavorazione(azienda_id, id_ordine)
                if not ordine:
                    await answer_telegram_callback_query(bot_token, cq_id, "❌ Ordine non trovato", show_alert=True)
                    return {"ok": True}
                if ordine.get("stato") == "PRONTO_PER_SPEDIZIONE":
                    await answer_telegram_callback_query(bot_token, cq_id, "✅ Ordine già completato.", show_alert=True)
                    if cq_msg_id:
                        await edit_telegram_reply_markup(bot_token, cq_chat_id, cq_msg_id, reply_markup={"inline_keyboard": []})
                    return {"ok": True}

                await answer_telegram_callback_query(bot_token, cq_id, "⚖️ Inserisci il peso dello scarto (kg)")
                if cq_msg_id:
                    await edit_telegram_reply_markup(bot_token, cq_chat_id, cq_msg_id, reply_markup={"inline_keyboard": []})
                _set_order_session(azienda_id, str(cq_chat_id), {
                    "mode": "complete_lotto",
                    "id_ordine": id_ordine,
                    "orig_msg_id": cq_msg_id,
                })
                await send_telegram_message(
                    bot_token,
                    cq_chat_id,
                    f"⚖️ <b>Chiusura Ordine [{id_ordine}] — Scarto di Lavorazione (Obbligatorio)</b>\n"
                    f"Inserisci il <b>peso dello scarto di lavorazione in kg</b> (es. <code>0</code>, <code>15</code>, <code>25.5</code>) per completare l'ordine e aggiornare il Pesato Raccolto in Cella Frigorifera:",
                    reply_markup={"force_reply": True, "selective": True},
                )
                return {"ok": True}

            if action_key == "confirm_complete":
                _clear_order_session(azienda_id, str(cq_chat_id))
                ordine = database.complete_ordine_lavorazione(azienda_id, id_ordine, pedane_o_lotto=None)
                if not ordine:
                    await answer_telegram_callback_query(bot_token, cq_id, "❌ Ordine non trovato", show_alert=True)
                    return {"ok": True}
                await answer_telegram_callback_query(bot_token, cq_id, "✅ Ordine segnato come PRONTO!")
                await _finalize_order_completion_and_notify(
                    bot_token,
                    azienda_id,
                    company_state,
                    ordine,
                    resp_chat_id=str(cq_chat_id),
                    resp_msg_id=cq_msg_id,
                )
                return {"ok": True}

        if cq_data.startswith(("edit_lot:", "cancel_lot:", "sel_field:")) and ROLE_CAMPO not in allowed_roles:
            await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione non pertinente al tuo ruolo")
            out_msg = build_out_of_scope_message(
                active_role,
                mansione_label,
                matched_cs.get("nome", cq_sender),
                lang_code=USER_LAST_LANG.get(str(cq_chat_id), "it"),
                requested_role=ROLE_CAMPO,
            )
            await send_telegram_message(bot_token, cq_chat_id, out_msg, reply_markup={"remove_keyboard": True})
            return {"ok": True}

        cq_msg_id = (callback_query.get("message") or {}).get("message_id")
        if cq_data == "mw_cancel":
            MULETTISTA_WEIGH_SESSIONS.pop(str(cq_chat_id), None)
            await answer_telegram_callback_query(bot_token, cq_id, "❌ Annullato")
            if cq_msg_id:
                await edit_telegram_message_text(
                    bot_token,
                    cq_chat_id,
                    cq_msg_id,
                    "❌ <b>Registrazione pesata annullata.</b>",
                    reply_markup={"inline_keyboard": []},
                )
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Premi <b>⚖️ Registra Pesata</b> quando vuoi iniziare una nuova pesata.",
                reply_markup=build_mulettista_persistent_keyboard(),
            )
            return {"ok": True}

        if cq_data.startswith("mw_field:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_mulettista_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Non autorizzato", show_alert=True)
                return {"ok": True}
            sel_field = cq_data.split(":", 1)[1].strip()
            crop_for_field = get_crop_for_field(sel_field, company_state) or ""
            MULETTISTA_WEIGH_SESSIONS[str(cq_chat_id)] = {
                "step": "support",
                "campo": sel_field,
                "prodotto": crop_for_field,
                "msg_id": cq_msg_id,
                "ts": datetime.now().timestamp(),
            }
            step2_txt = (
                f"⚖️ <b>Registra Pesata — Step 2/5</b>\n"
                f"🌱 Campo: <b>{sel_field}</b>" + (f" ({crop_for_field})" if crop_for_field else "") + "\n\n"
                f"Seleziona il supporto pesato sulla bilancia:"
            )
            _, _edit_ok_f = await asyncio.gather(
                answer_telegram_callback_query(bot_token, cq_id, f"🌱 {sel_field}"),
                edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, step2_txt, reply_markup=_mw_step2_kb())
                if cq_msg_id else send_telegram_message(bot_token, cq_chat_id, step2_txt, reply_markup=_mw_step2_kb()),
                return_exceptions=True,
            )
            if cq_msg_id and _edit_ok_f is not True:
                await send_telegram_message(bot_token, cq_chat_id, step2_txt, reply_markup=_mw_step2_kb())
            return {"ok": True}

        if cq_data.startswith("mw_sup:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_mulettista_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Non autorizzato", show_alert=True)
                return {"ok": True}
            sess = MULETTISTA_WEIGH_SESSIONS.get(str(cq_chat_id))
            if not sess:
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Sessione scaduta", show_alert=True)
                return {"ok": True}
            sup_code = cq_data.split(":", 1)[1].strip()
            sup_map = {
                "pedana_1": ("🪵 1 Pedana", True, 1),
                "bin_1": ("📦 1 Bin", False, 1),
                "bin_2": ("📦 2 Bins", False, 2),
                "bin_3": ("📦 3 Bins", False, 3),
            }
            if sup_code not in sup_map:
                await answer_telegram_callback_query(bot_token, cq_id, "Opzione non valida")
                return {"ok": True}
            sup_label, is_pedana, num_sup = sup_map[sup_code]
            sess["supporto_label"] = sup_label
            sess["is_pedana"] = is_pedana
            sess["num_supporti"] = num_sup
            sess["cassette"] = None
            sess["ts"] = datetime.now().timestamp()

            if is_pedana:
                sess["step"] = "cassette"
                step_next_txt = (
                    f"⚖️ <b>Registra Pesata — Step 3/5</b>\n"
                    f"🌱 Campo: <b>{sess['campo']}</b>\n"
                    f"🪵 Supporto: <b>{sup_label}</b>\n\n"
                    f"Scrivi il <b>numero di cassette</b> caricate sulla pedana (es. <code>48</code>):"
                )
            else:
                sess["step"] = "peso"
                step_next_txt = (
                    f"⚖️ <b>Registra Pesata — Step 4/5</b>\n"
                    f"🌱 Campo: <b>{sess['campo']}</b>\n"
                    f"📦 Supporto: <b>{sup_label}</b>\n\n"
                    f"Scrivi il <b>peso lordo rilevato in quintali (q.li)</b> (es. <code>7,45</code>):"
                )
            _, _edit_ok_s = await asyncio.gather(
                answer_telegram_callback_query(bot_token, cq_id, sup_label),
                edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, step_next_txt, reply_markup=_mw_cancel_kb())
                if cq_msg_id else send_telegram_message(bot_token, cq_chat_id, step_next_txt, reply_markup=_mw_cancel_kb()),
                return_exceptions=True,
            )
            if cq_msg_id and _edit_ok_s is not True:
                await send_telegram_message(bot_token, cq_chat_id, step_next_txt, reply_markup=_mw_cancel_kb())
            return {"ok": True}

        if cq_data == "mw_confirm":
            if ROLE_MAGAZZINO not in allowed_roles or not _is_mulettista_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Non autorizzato", show_alert=True)
                return {"ok": True}
            sess = MULETTISTA_WEIGH_SESSIONS.get(str(cq_chat_id))
            if not sess or sess.get("step") != "confirm" or sess.get("saving"):
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Pesata già confermata o scaduta")
                if cq_msg_id:
                    await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, "✅ Pesata già elaborata.", reply_markup={"inline_keyboard": []})
                return {"ok": True}
            sess["saving"] = True
            MULETTISTA_WEIGH_SESSIONS.pop(str(cq_chat_id), None)

            now_dt = datetime.now()
            now_iso_mw = now_dt.astimezone().isoformat(timespec="seconds")
            campo_mw = sess["campo"]
            prod_mw = sess.get("prodotto") or get_crop_for_field(campo_mw, company_state) or "Merce"
            is_ped_mw = bool(sess.get("is_pedana"))
            num_sup_mw = int(sess.get("num_supporti") or 1)
            cass_mw = sess.get("cassette")
            peso_qli_mw = float(sess.get("peso_qli") or 0.0)
            peso_lordo_kg_mw = round(peso_qli_mw * 100.0, 2)
            tare_res_mw = resolve_magazzino_tare_breakdown(
                {
                    "mezzo_trasporto": "Pedana" if is_ped_mw else "Bins",
                    "numero_mezzi": num_sup_mw,
                    "unita": int(cass_mw) if is_ped_mw and cass_mw else num_sup_mw,
                    "contenitore": "casse" if is_ped_mw else "bins",
                    "peso_lordo_kg": peso_lordo_kg_mw,
                },
                company_state,
                prodotto_nome=prod_mw,
            )
            tara_mezzo_mw = round(float(tare_res_mw.get("tara_mezzo") or 0.0), 2)
            tara_imb_mw = round(float(tare_res_mw.get("tara_imballi") or 0.0), 2)
            tara_tot_mw = round(float(tare_res_mw.get("tara_totale") or (tara_mezzo_mw + tara_imb_mw)), 2)
            peso_netto_kg_mw = round(float(tare_res_mw.get("peso_netto_kg") if tare_res_mw.get("peso_netto_kg") is not None else max(0.0, peso_lordo_kg_mw - tara_tot_mw)), 2)
            lordo_qli_fmt = f"{(peso_lordo_kg_mw / 100.0):.3f}".replace(".", ",")
            qli_fmt = f"{(peso_netto_kg_mw / 100.0):.3f}".replace(".", ",")
            tara_kg_fmt = f"{tara_tot_mw:.1f}".replace(".", ",")
            nome_short_mw = _format_short_person_name(matched_cs.get("nome", cq_sender))
            mans_mw = get_mansione_label(matched_cs, ROLE_MAGAZZINO)
            sup_desc = f"1 Pedana ({cass_mw} cassette)" if is_ped_mw else sess.get("supporto_label", f"{num_sup_mw} Bins").replace("📦 ", "")

            pesata_rec = {
                "id": f"pes_{now_dt.strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}",
                "timestamp": now_iso_mw,
                "operatore": f"{nome_short_mw} ({mans_mw})",
                "username": cq_username,
                "campo": campo_mw,
                "prodotto": prod_mw,
                "mezzoTrasporto": "Pedana" if is_ped_mw else "Bins",
                "numeroMezzi": num_sup_mw,
                "unita": int(cass_mw) if is_ped_mw and cass_mw else num_sup_mw,
                "contenitore": "casse" if is_ped_mw else "bins",
                "pesoLordo": peso_lordo_kg_mw,
                "taraMezzo": tara_mezzo_mw,
                "taraImballi": tara_imb_mw,
                "tara": tara_tot_mw,
                "pesoNetto": peso_netto_kg_mw,
                "snapshotLocked": True,
                "cellaStoccaggio": "Cella Frigorifera",
                "tipoCanale": "text",
                "testoTrascritto": f"Pesata registrata: {campo_mw} • {sup_desc} • Lordo {lordo_qli_fmt} Q.li • Tara {tara_kg_fmt} kg • Netto {qli_fmt} Q.li",
                "note": f"Pesata guidata {sup_desc}",
            }
            if "pesateMagazzino" not in company_state or not isinstance(company_state["pesateMagazzino"], list):
                company_state["pesateMagazzino"] = []
            company_state["pesateMagazzino"].insert(0, pesata_rec)
            company_state["pesateMagazzino"] = company_state["pesateMagazzino"][:300]

            feed_mw = {
                "id": pesata_rec["id"],
                "timestamp": now_iso_mw,
                "role": ROLE_MAGAZZINO,
                "sender": f"{nome_short_mw} ({mans_mw})",
                "username": cq_username,
                "type": "text",
                "text": pesata_rec["testoTrascritto"],
                "aiSummary": f"⚖️ Pesata {campo_mw} ({prod_mw}): {sup_desc} — {qli_fmt} Q.li",
                "intent": "pesatura_stoccaggio",
                "reply": f"✅ Pesata registrata: {qli_fmt} Q.li",
                "campo": campo_mw,
                "prodotto": prod_mw,
                "quantita": sup_desc,
                "kg": peso_netto_kg_mw,
            }
            company_state.setdefault("telegramFeed", []).insert(0, feed_mw)
            company_state["telegramFeed"] = company_state["telegramFeed"][:200]
            try:
                database.save_telegram_feed_message(feed_mw, azienda_id=azienda_id)
            except Exception as e:
                print(f"[DB] Errore salvataggio feed pesata guidata: {e}")
            save_company_state_file(azienda_id, company_state)

            await answer_telegram_callback_query(bot_token, cq_id, "✅ Pesata salvata!")
            done_txt = (
                f"✅ <b>Pesata registrata con successo!</b>\n\n"
                f"🌱 Campo: <b>{campo_mw}</b> ({prod_mw})\n"
                f"📦 Supporto: <b>{sup_desc}</b>\n"
                f"⚖️ Peso lordo: <b>{lordo_qli_fmt} Q.li</b>\n"
                f"➖ Tara: <b>{tara_kg_fmt} kg</b> (pedana {tara_mezzo_mw:.1f} kg + cassette {tara_imb_mw:.1f} kg)\n"
                f"✅ Peso netto: <b>{qli_fmt} Q.li</b>"
            )
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, done_txt, reply_markup={"inline_keyboard": []})
            else:
                await send_telegram_message(bot_token, cq_chat_id, done_txt)

            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Premi <b>⚖️ Registra Pesata</b> per una nuova pesata.",
                reply_markup=build_mulettista_persistent_keyboard(),
            )

            notif_mw = (
                f"⚖️ <b>NUOVA PESATA IN MAGAZZINO</b>\n"
                f"• Data {now_dt.strftime('%d/%m/%Y')} alle ore {now_dt.strftime('%H:%M')}\n"
                f"• {mans_mw} <b>{nome_short_mw}</b>\n"
                f"• Campo: <b>{campo_mw}</b> • Prodotto: <b>{prod_mw}</b>\n"
                f"• Supporto: <b>{sup_desc}</b>\n"
                f"• Peso Netto: <b>{qli_fmt} Q.li</b>"
            )
            await notify_supervisors_realtime(company_state, bot_token, notif_mw, exclude_chat_id=str(cq_chat_id))
            return {"ok": True}

        # --- CALLBACK QUERY MAGAZZINIERE (Lavorazioni Non Gestite & Stato Avanzamento) ---
        if cq_data == "mg_cancel":
            MAGAZZINIERE_FLOW_SESSIONS.pop(str(cq_chat_id), None)
            await answer_telegram_callback_query(bot_token, cq_id, "Operazione annullata")
            if cq_msg_id:
                await edit_telegram_message_text(
                    bot_token,
                    cq_chat_id,
                    cq_msg_id,
                    "❌ Operazione annullata.",
                    reply_markup={"inline_keyboard": []},
                )
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Seleziona un'operazione dal menu in basso.",
                reply_markup=build_magazziniere_persistent_keyboard(),
            )
            return {"ok": True}

        if cq_data.startswith("mg_ord:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_magazziniere_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Magazziniere", show_alert=True)
                return {"ok": True}
            id_ord_mg = cq_data.split(":", 1)[1].strip()
            ord_mg = database.get_ordine_lavorazione(azienda_id, id_ord_mg)
            if not ord_mg or ord_mg.get("stato") != "DA_LAVORARE" or ord_mg.get("linea_assegnata"):
                await answer_telegram_callback_query(bot_token, cq_id, "⚠️ Ordine già assegnato o non più disponibile", show_alert=True)
                if cq_msg_id:
                    await edit_telegram_message_text(
                        bot_token, cq_chat_id, cq_msg_id,
                        f"⚠️ L'ordine <b>{id_ord_mg}</b> non è più in attesa di gestione.",
                        reply_markup={"inline_keyboard": []},
                    )
                return {"ok": True}
            all_ords_mg = database.list_ordini_lavorazione(azienda_id, limit=100)
            ord_num_lbl = _get_order_display_num(all_ords_mg, id_ord_mg)
            stock_info = _get_warehouse_stock_summary(company_state, ord_mg.get("prodotto", ""), ord_mg.get("quantita", ""), all_ords_mg)
            MAGAZZINIERE_FLOW_SESSIONS[str(cq_chat_id)] = {
                "step": "pedane",
                "id_ordine": id_ord_mg,
                "ord_num": ord_num_lbl,
                "cliente": ord_mg.get("cliente_canale", ""),
                "prodotto": ord_mg.get("prodotto", ""),
                "formato": ord_mg.get("formato_confezione", ""),
                "quantita": ord_mg.get("quantita", ""),
                "fabbisogno_pedane": stock_info["fabbisogno_pedane"],
                "pedane_disp": stock_info["pedane_disp"],
                "qli_fmt": stock_info["qli_fmt"],
                "ts": datetime.now().timestamp(),
            }
            max_ped_opts = min(12, max(stock_info["fabbisogno_pedane"] + 2, stock_info["pedane_disp"], 6))
            kb_rows = []
            row_buf = []
            for n_p in range(1, max_ped_opts + 1):
                lbl_p = f"📦 {n_p} pedana" if n_p == 1 else f"📦 {n_p} pedane"
                row_buf.append({"text": lbl_p, "callback_data": f"mg_ped:{n_p}"})
                if len(row_buf) == 3:
                    kb_rows.append(row_buf)
                    row_buf = []
            if row_buf:
                kb_rows.append(row_buf)
            kb_rows.append([{"text": "❌ Annulla", "callback_data": "mg_cancel"}])
            step2_txt = (
                f"📦 <b>Step 2/5 — Pedane da destinare alla linea</b>\n\n"
                f"• Ordine: <b>{ord_num_lbl}</b> — <b>{ord_mg.get('cliente_canale', '')}</b>\n"
                f"• Prodotto: <b>{ord_mg.get('prodotto', '')}</b> ({ord_mg.get('formato_confezione', '')})\n"
                f"• Quantità ordine: <b>{ord_mg.get('quantita', '')}</b>\n"
                f"• Pedane teoriche necessarie: <b>{stock_info['fabbisogno_pedane']}</b>\n"
                f"• Disponibilità reale a magazzino: <b>{stock_info['pedane_disp']} pedane</b> ({stock_info['qli_fmt']} Q.li)\n\n"
                f"Seleziona quante <b>pedane</b> inviare effettivamente alla linea:"
            )
            await answer_telegram_callback_query(bot_token, cq_id)
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, step2_txt, reply_markup={"inline_keyboard": kb_rows})
            else:
                await send_telegram_message(bot_token, cq_chat_id, step2_txt, reply_markup={"inline_keyboard": kb_rows})
            return {"ok": True}

        if cq_data.startswith("mg_ped:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_magazziniere_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Magazziniere", show_alert=True)
                return {"ok": True}
            sess_mg = MAGAZZINIERE_FLOW_SESSIONS.get(str(cq_chat_id))
            if not sess_mg or (datetime.now().timestamp() - float(sess_mg.get("ts") or 0)) > 600:
                MAGAZZINIERE_FLOW_SESSIONS.pop(str(cq_chat_id), None)
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Sessione scaduta. Riprova dal menu.", show_alert=True)
                return {"ok": True}
            try:
                ped_chosen = int(cq_data.split(":", 1)[1].strip())
            except Exception:
                ped_chosen = 1
            sess_mg["pedane_scelte"] = max(1, ped_chosen)
            sess_mg["step"] = "prodotto"
            sess_mg["ts"] = datetime.now().timestamp()
            prods = []
            ord_prod = str(sess_mg.get("prodotto") or "").strip()
            if ord_prod:
                prods.append(ord_prod)
            for p_rec in (company_state.get("pesateMagazzino") or []):
                if isinstance(p_rec, dict):
                    pn = str(p_rec.get("prodotto") or "").strip()
                    if pn and pn not in prods:
                        prods.append(pn)
            def _fmt_prod_btn(pr_name: str) -> str:
                ico = _get_product_emoji(pr_name)
                return f"{ico} {pr_name}" if ico else pr_name

            kb_prod = [[{"text": _fmt_prod_btn(pr), "callback_data": f"mg_prod:{pr[:44]}"}] for pr in prods[:8]]
            kb_prod.append([{"text": "❌ Annulla", "callback_data": "mg_cancel"}])
            hdr_ico = _get_product_emoji(ord_prod)
            hdr_prefix = f"{hdr_ico} " if hdr_ico else ""
            step3_txt = (
                f"{hdr_prefix}<b>Step 3/5 — Prodotto da Lavorare</b>\n\n"
                f"• Ordine: <b>{sess_mg.get('ord_num') or sess_mg['id_ordine']}</b> — {sess_mg['cliente']}\n"
                f"• Pedane scelte: <b>{sess_mg['pedane_scelte']}</b> (teoriche: {sess_mg['fabbisogno_pedane']})\n\n"
                f"Seleziona il <b>prodotto da lavorare</b>:"
            )
            await answer_telegram_callback_query(bot_token, cq_id)
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, step3_txt, reply_markup={"inline_keyboard": kb_prod})
            else:
                await send_telegram_message(bot_token, cq_chat_id, step3_txt, reply_markup={"inline_keyboard": kb_prod})
            return {"ok": True}

        if cq_data.startswith("mg_prod:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_magazziniere_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Magazziniere", show_alert=True)
                return {"ok": True}
            sess_mg = MAGAZZINIERE_FLOW_SESSIONS.get(str(cq_chat_id))
            if not sess_mg or (datetime.now().timestamp() - float(sess_mg.get("ts") or 0)) > 600:
                MAGAZZINIERE_FLOW_SESSIONS.pop(str(cq_chat_id), None)
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Sessione scaduta. Riprova dal menu.", show_alert=True)
                return {"ok": True}
            chosen_prod = cq_data.split(":", 1)[1].strip()
            sess_mg["prodotto"] = chosen_prod or sess_mg.get("prodotto", "")
            sess_mg["step"] = "linea"
            sess_mg["ts"] = datetime.now().timestamp()
            all_ords_mg = database.list_ordini_lavorazione(azienda_id, limit=100)
            linee_cfg = _get_magazziniere_linee(company_state)
            busy_map = {}
            for o in all_ords_mg:
                ln = str(o.get("linea_assegnata") or "").strip()
                if ln and o.get("stato") in ("IN_LAVORAZIONE",):
                    busy_map[ln] = o.get("id_ordine")
            kb_line = []
            for ln in linee_cfg:
                lbl = f"🏭 {ln}" + (f" (occupata: {busy_map[ln]})" if ln in busy_map else "")
                kb_line.append([{"text": lbl, "callback_data": f"mg_line:{ln[:40]}"}])
            kb_line.append([{"text": "❌ Annulla", "callback_data": "mg_cancel"}])
            step4_txt = (
                f"🏭 <b>Step 4/5 — Linea di Lavorazione</b>\n\n"
                f"• Ordine: <b>{sess_mg.get('ord_num') or sess_mg['id_ordine']}</b> — {sess_mg['cliente']}\n"
                f"• Prodotto: <b>{sess_mg['prodotto']}</b>\n"
                f"• Pedane scelte: <b>{sess_mg['pedane_scelte']}</b> (teoriche: {sess_mg['fabbisogno_pedane']})\n\n"
                f"Seleziona la <b>linea di lavorazione</b>:"
            )
            await answer_telegram_callback_query(bot_token, cq_id)
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, step4_txt, reply_markup={"inline_keyboard": kb_line})
            else:
                await send_telegram_message(bot_token, cq_chat_id, step4_txt, reply_markup={"inline_keyboard": kb_line})
            return {"ok": True}

        if cq_data.startswith("mg_line:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_magazziniere_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Magazziniere", show_alert=True)
                return {"ok": True}
            sess_mg = MAGAZZINIERE_FLOW_SESSIONS.get(str(cq_chat_id))
            if not sess_mg or (datetime.now().timestamp() - float(sess_mg.get("ts") or 0)) > 600:
                MAGAZZINIERE_FLOW_SESSIONS.pop(str(cq_chat_id), None)
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Sessione scaduta. Riprova dal menu.", show_alert=True)
                return {"ok": True}
            chosen_line = cq_data.split(":", 1)[1].strip()
            sess_mg["linea"] = chosen_line
            sess_mg["step"] = "confirm"
            sess_mg["ts"] = datetime.now().timestamp()
            step5_txt = (
                f"📋 <b>Step 5/5 — Riepilogo Assegnazione</b>\n\n"
                f"• Ordine: <b>{sess_mg.get('ord_num') or sess_mg['id_ordine']}</b> — {sess_mg['cliente']}\n"
                f"• Pedane teoriche: <b>{sess_mg['fabbisogno_pedane']}</b>\n"
                f"• Pedane inviate alla linea: <b>{sess_mg['pedane_scelte']}</b>\n"
                f"• Prodotto da lavorare: <b>{sess_mg['prodotto']}</b>\n"
                f"• Linea di lavorazione: <b>{chosen_line}</b>\n\n"
                f"Confermi l'invio al Mulettista?"
            )
            kb_step5 = {
                "inline_keyboard": [
                    [
                        {"text": "✅ Invia a Mulettista", "callback_data": "mg_confirm"},
                        {"text": "❌ Annulla", "callback_data": "mg_cancel"},
                    ]
                ]
            }
            await answer_telegram_callback_query(bot_token, cq_id)
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, step5_txt, reply_markup=kb_step5)
            else:
                await send_telegram_message(bot_token, cq_chat_id, step5_txt, reply_markup=kb_step5)
            return {"ok": True}

        if cq_data == "mg_confirm":
            if ROLE_MAGAZZINO not in allowed_roles or not _is_magazziniere_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Magazziniere", show_alert=True)
                return {"ok": True}
            sess_mg = MAGAZZINIERE_FLOW_SESSIONS.get(str(cq_chat_id))
            if not sess_mg or sess_mg.get("saving") or sess_mg.get("step") != "confirm":
                await answer_telegram_callback_query(bot_token, cq_id, "⚠️ Operazione già confermata o scaduta", show_alert=True)
                return {"ok": True}
            sess_mg["saving"] = True
            MAGAZZINIERE_FLOW_SESSIONS.pop(str(cq_chat_id), None)
            nome_short_mg = _format_short_person_name(matched_cs.get("nome", cq_sender))
            database.assign_ordine_to_linea(
                azienda_id=azienda_id,
                id_ordine=sess_mg["id_ordine"],
                linea_assegnata=sess_mg["linea"],
                pedane_assegnate=int(sess_mg["pedane_scelte"]),
                operatore_nome=nome_short_mg,
                operatore_chat_id=str(cq_chat_id),
            )
            await answer_telegram_callback_query(bot_token, cq_id, "✅ Inviato al Mulettista!")
            done_txt = (
                f"✅ <b>Lavorazione Inviata al Mulettista</b>\n\n"
                f"• Ordine: <b>{sess_mg.get('ord_num') or sess_mg['id_ordine']}</b> — {sess_mg['cliente']}\n"
                f"• Prodotto: <b>{sess_mg['prodotto']}</b>\n"
                f"• Pedane inviate: <b>{sess_mg['pedane_scelte']}</b> (teoriche: {sess_mg['fabbisogno_pedane']})\n"
                f"• Linea: <b>{sess_mg['linea']}</b>"
            )
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, done_txt, reply_markup={"inline_keyboard": []})
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Operazione completata. Usa il menu in basso per continuare.",
                reply_markup=build_magazziniere_persistent_keyboard(),
            )
            # Invio al Mulettista con i soli pulsanti "🚚 Consegnata alla Linea" e "❌ Annulla"
            mulettisti = _get_mulettista_chat_ids(company_state)
            msg_mulettista = (
                f"🚜 <b>ISTRUZIONE MOVIMENTAZIONE PEDANE</b>\n"
                f"• Portare <b>{sess_mg['pedane_scelte']} pedane</b> di <b>{sess_mg['prodotto']}</b>\n"
                f"• Destinazione: <b>{sess_mg['linea']}</b>\n"
                f"• Ordine: <b>{sess_mg.get('ord_num') or sess_mg['id_ordine']}</b> ({sess_mg['cliente']})\n"
                f"• Disposto da: <b>{nome_short_mg}</b>"
            )
            kb_mulettista = {
                "inline_keyboard": [
                    [
                        {"text": "🚚 Consegnata alla Linea", "callback_data": f"mg_mul_delivered:{sess_mg['id_ordine']}"},
                        {"text": "❌ Annulla", "callback_data": f"mg_mul_cancel:{sess_mg['id_ordine']}"},
                    ]
                ]
            }
            for m_rec in mulettisti:
                if m_rec["chat_id"] != str(cq_chat_id):
                    await send_telegram_message(
                        bot_token,
                        m_rec["chat_id"],
                        msg_mulettista,
                        reply_markup=kb_mulettista,
                    )
            return {"ok": True}

        if cq_data.startswith("mg_mul_delivered:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_mulettista_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Mulettista", show_alert=True)
                return {"ok": True}
            id_ord_del = cq_data.split(":", 1)[1].strip()
            ord_del = database.get_ordine_lavorazione(azienda_id, id_ord_del)
            if not ord_del or ord_del.get("consegnato_linea"):
                await answer_telegram_callback_query(bot_token, cq_id, "⚠️ Consegna già registrata", show_alert=True)
                if cq_msg_id:
                    await edit_telegram_message_text(
                        bot_token, cq_chat_id, cq_msg_id,
                        f"✅ Consegna per ordine <b>{id_ord_del}</b> già confermata.",
                        reply_markup={"inline_keyboard": []},
                    )
                return {"ok": True}
            nome_short_mul = _format_short_person_name(matched_cs.get("nome", cq_sender))
            database.mark_ordine_consegnato_linea(azienda_id, id_ord_del, mulettista_nome=nome_short_mul)
            ln_del = str(ord_del.get("linea_assegnata") or "Linea").strip()
            ped_del = ord_del.get("pedane_assegnate") or 0
            await answer_telegram_callback_query(bot_token, cq_id, "✅ Consegna confermata!")
            if cq_msg_id:
                await edit_telegram_message_text(
                    bot_token,
                    cq_chat_id,
                    cq_msg_id,
                    (
                        f"✅ <b>PEDANE CONSEGNATE ALLA LINEA</b>\n\n"
                        f"• Ordine: <b>{id_ord_del}</b> ({ord_del.get('cliente_canale', '')})\n"
                        f"• Prodotto: <b>{ord_del.get('prodotto', '')}</b> • Pedane: <b>{ped_del}</b>\n"
                        f"• Linea: <b>{ln_del}</b>"
                    ),
                    reply_markup={"inline_keyboard": []},
                )
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Consegna registrata. Premi <b>⚖️ Registra Pesata</b> quando vuoi iniziare una nuova pesata.",
                reply_markup=build_mulettista_persistent_keyboard(azienda_id, str(cq_chat_id)),
            )
            notif_del = (
                f"🚚 <b>PEDANE CONSEGNATE ALLA LINEA ({ln_del})</b>\n"
                f"• Mulettista: <b>{nome_short_mul}</b>\n"
                f"• Ordine: <b>{id_ord_del}</b> — {ord_del.get('cliente_canale', '')}\n"
                f"• Prodotto: <b>{ord_del.get('prodotto', '')}</b> • Pedane: <b>{ped_del}</b>"
            )
            await notify_supervisors_realtime(company_state, bot_token, notif_del, exclude_chat_id=str(cq_chat_id))
            resp_cid = str(ord_del.get("responsabile_chat_id") or "").strip()
            if resp_cid and resp_cid != str(cq_chat_id):
                await send_telegram_message(
                    bot_token,
                    resp_cid,
                    notif_del,
                    reply_markup=build_magazziniere_persistent_keyboard(),
                )
            return {"ok": True}

        if cq_data == "mg_mul_list_cancel":
            await answer_telegram_callback_query(bot_token, cq_id, "Operazione annullata")
            if cq_msg_id:
                await edit_telegram_message_text(
                    bot_token,
                    cq_chat_id,
                    cq_msg_id,
                    "❌ Operazione annullata.",
                    reply_markup={"inline_keyboard": []},
                )
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Seleziona un'operazione dal menu in basso.",
                reply_markup=build_mulettista_persistent_keyboard(azienda_id, str(cq_chat_id)),
            )
            return {"ok": True}

        if cq_data.startswith("mg_mul_cancel:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_mulettista_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Mulettista", show_alert=True)
                return {"ok": True}
            id_ord_mc = cq_data.split(":", 1)[1].strip()
            ord_mc = database.get_ordine_lavorazione(azienda_id, id_ord_mc)
            nome_short_mc = _format_short_person_name(matched_cs.get("nome", cq_sender))
            await answer_telegram_callback_query(bot_token, cq_id, "Consegna annullata")
            if cq_msg_id:
                await edit_telegram_message_text(
                    bot_token,
                    cq_chat_id,
                    cq_msg_id,
                    f"❌ Consegna per ordine <b>{id_ord_mc}</b> annullata.",
                    reply_markup={"inline_keyboard": []},
                )
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Premi <b>⚖️ Registra Pesata</b> per continuare.",
                reply_markup=build_mulettista_persistent_keyboard(azienda_id, str(cq_chat_id)),
            )
            if ord_mc:
                resp_cid = str(ord_mc.get("responsabile_chat_id") or "").strip()
                if resp_cid and resp_cid != str(cq_chat_id):
                    await send_telegram_message(
                        bot_token,
                        resp_cid,
                        f"⚠️ <b>{nome_short_mc}</b> ha annullato la consegna pedane per l'ordine <b>{id_ord_mc}</b> ({ord_mc.get('linea_assegnata') or ''}).",
                        reply_markup=build_magazziniere_persistent_keyboard(),
                    )
            return {"ok": True}

        if cq_data.startswith("mg_stat_line:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_magazziniere_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Magazziniere", show_alert=True)
                return {"ok": True}
            sel_line = cq_data.split(":", 1)[1].strip()
            all_ords_st = database.list_ordini_lavorazione(azienda_id, limit=100)
            line_ords = [
                o for o in all_ords_st
                if str(o.get("linea_assegnata") or "").strip() == sel_line
                and o.get("stato") in ("IN_LAVORAZIONE", "PRONTO_PER_SPEDIZIONE")
            ]
            if not line_ords:
                await answer_telegram_callback_query(bot_token, cq_id, "Nessuna lavorazione attiva su questa linea", show_alert=True)
                if cq_msg_id:
                    await edit_telegram_message_text(
                        bot_token, cq_chat_id, cq_msg_id,
                        f"ℹ️ Nessuna lavorazione attiva su <b>{sel_line}</b>.",
                        reply_markup={"inline_keyboard": []},
                    )
                return {"ok": True}
            ord_cur = line_ords[0]
            o_num_st = _get_order_display_num(all_ords_st, ord_cur.get("id_ordine", ""))
            st_lbl = "🟡 In lavorazione" if ord_cur.get("stato") == "IN_LAVORAZIONE" else "🟢 Pronto per spedizione"
            scarto_val = float(ord_cur.get("kg_scarto") or 0.0)
            scarto_line = f"\n• Scarto lavorazione: <b>{scarto_val:.1f} kg</b>" if ord_cur.get("stato") == "PRONTO_PER_SPEDIZIONE" else ""
            det_txt = (
                f"🏭 <b>Dettaglio {sel_line}</b>\n\n"
                f"• Ordine: <b>{o_num_st}</b> — <b>{ord_cur.get('cliente_canale', '')}</b>\n"
                f"• Prodotto: <b>{ord_cur.get('prodotto', '')}</b> ({ord_cur.get('formato_confezione', '')})\n"
                f"• Quantità ordine: <b>{ord_cur.get('quantita', '')}</b>\n"
                f"• Pedane assegnate: <b>{ord_cur.get('pedane_assegnate') or 0}</b>"
                f"{scarto_line}\n"
                f"• Fase corrente: <b>{st_lbl}</b>"
            )
            kb_det = []
            if ord_cur.get("stato") == "IN_LAVORAZIONE":
                kb_det.append([{"text": "✅ Segna Pronto per Spedizione", "callback_data": f"mg_line_done:{ord_cur.get('id_ordine')}"}])
            kb_det.append([{"text": "❌ Annulla", "callback_data": "mg_cancel"}])
            await answer_telegram_callback_query(bot_token, cq_id)
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, det_txt, reply_markup={"inline_keyboard": kb_det})
            else:
                await send_telegram_message(bot_token, cq_chat_id, det_txt, reply_markup={"inline_keyboard": kb_det})
            return {"ok": True}

        if cq_data.startswith("mg_line_done:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_magazziniere_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Magazziniere", show_alert=True)
                return {"ok": True}
            id_ord_done = cq_data.split(":", 1)[1].strip()
            ord_before = database.get_ordine_lavorazione(azienda_id, id_ord_done)
            if not ord_before or ord_before.get("stato") == "PRONTO_PER_SPEDIZIONE":
                await answer_telegram_callback_query(bot_token, cq_id, "⚠️ Ordine già segnato come pronto", show_alert=True)
                if cq_msg_id:
                    await edit_telegram_message_text(
                        bot_token, cq_chat_id, cq_msg_id,
                        f"ℹ️ L'ordine è già pronto per la spedizione.",
                        reply_markup={"inline_keyboard": []},
                    )
                return {"ok": True}
            all_ords_d = database.list_ordini_lavorazione(azienda_id, limit=100)
            o_num_d = _get_order_display_num(all_ords_d, id_ord_done)
            ln_done = str(ord_before.get("linea_assegnata") or "Linea").strip()
            MAGAZZINIERE_FLOW_SESSIONS[str(cq_chat_id)] = {
                "step": "scarto",
                "id_ordine": id_ord_done,
                "ord_num": o_num_d,
                "linea": ln_done,
                "cliente": ord_before.get("cliente_canale", ""),
                "prodotto": ord_before.get("prodotto", ""),
                "pedane": ord_before.get("pedane_assegnate") or 0,
                "msg_id": cq_msg_id,
                "ts": datetime.now().timestamp(),
            }
            ask_scarto_txt = (
                f"⚖️ <b>Scarto di Lavorazione ({ln_done})</b>\n\n"
                f"• Ordine: <b>{o_num_d}</b> — {ord_before.get('cliente_canale', '')}\n"
                f"• Prodotto: <b>{ord_before.get('prodotto', '')}</b>\n\n"
                f"✍️ Scrivi in chat il <b>peso dello scarto di lavorazione in kg</b> (es. <code>12</code> oppure <code>12,5</code>), "
                f"oppure premi il pulsante qui sotto se non c'è scarto:"
            )
            kb_scarto = {
                "inline_keyboard": [
                    [{"text": "✅ 0 kg (Nessuno scarto)", "callback_data": f"mg_line_done_zero:{id_ord_done}"}],
                    [{"text": "❌ Annulla", "callback_data": "mg_cancel"}],
                ]
            }
            await answer_telegram_callback_query(bot_token, cq_id)
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, ask_scarto_txt, reply_markup=kb_scarto)
            else:
                await send_telegram_message(bot_token, cq_chat_id, ask_scarto_txt, reply_markup=kb_scarto)
            return {"ok": True}

        if cq_data.startswith("mg_line_done_zero:"):
            if ROLE_MAGAZZINO not in allowed_roles or not _is_magazziniere_person(matched_cs, mansione_label):
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Operazione riservata al Magazziniere", show_alert=True)
                return {"ok": True}
            id_ord_done = cq_data.split(":", 1)[1].strip()
            MAGAZZINIERE_FLOW_SESSIONS.pop(str(cq_chat_id), None)
            ord_before = database.get_ordine_lavorazione(azienda_id, id_ord_done)
            if not ord_before or ord_before.get("stato") == "PRONTO_PER_SPEDIZIONE":
                await answer_telegram_callback_query(bot_token, cq_id, "⚠️ Ordine già segnato come pronto", show_alert=True)
                return {"ok": True}
            all_ords_d = database.list_ordini_lavorazione(azienda_id, limit=100)
            o_num_d = _get_order_display_num(all_ords_d, id_ord_done)
            nome_short_done = _format_short_person_name(matched_cs.get("nome", cq_sender))
            database.complete_ordine_lavorazione(azienda_id, id_ord_done, pedane_o_lotto=str(ord_before.get("pedane_assegnate") or ""), kg_scarto=0.0)
            ln_done = str(ord_before.get("linea_assegnata") or "Linea").strip()
            await answer_telegram_callback_query(bot_token, cq_id, "✅ Segnato Pronto per Spedizione!")
            done_msg = (
                f"🟢 <b>ORDINE PRONTO PER SPEDIZIONE</b>\n\n"
                f"• Linea: <b>{ln_done}</b>\n"
                f"• Ordine: <b>{o_num_d}</b> — {ord_before.get('cliente_canale', '')}\n"
                f"• Prodotto: <b>{ord_before.get('prodotto', '')}</b>\n"
                f"• Pedane: <b>{ord_before.get('pedane_assegnate') or 0}</b>\n"
                f"• Scarto lavorazione: <b>0,0 kg</b>"
            )
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, done_msg, reply_markup={"inline_keyboard": []})
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Stato aggiornato. Usa il menu in basso per continuare.",
                reply_markup=build_magazziniere_persistent_keyboard(),
            )
            notif_ready = (
                f"🟢 <b>ORDINE PRONTO PER SPEDIZIONE ({ln_done})</b>\n"
                f"• Operatore: <b>{nome_short_done}</b>\n"
                f"• Ordine: <b>{o_num_d}</b> — {ord_before.get('cliente_canale', '')}\n"
                f"• Prodotto: <b>{ord_before.get('prodotto', '')}</b> • Pedane: <b>{ord_before.get('pedane_assegnate') or 0}</b> • Scarto: <b>0,0 kg</b>"
            )
            await notify_supervisors_realtime(company_state, bot_token, notif_ready, exclude_chat_id=str(cq_chat_id))
            for m_rec in _get_mulettista_chat_ids(company_state):
                if m_rec["chat_id"] != str(cq_chat_id):
                    await send_telegram_message(
                        bot_token,
                        m_rec["chat_id"],
                        notif_ready,
                        reply_markup=build_mulettista_persistent_keyboard(azienda_id, m_rec["chat_id"]),
                    )
            return {"ok": True}

        if cq_data == "cc_cancel":
            CAPOSQUADRA_LOAD_SESSIONS.pop(str(cq_chat_id), None)
            await answer_telegram_callback_query(bot_token, cq_id, "❌ Annullato")
            if cq_msg_id:
                await edit_telegram_message_text(
                    bot_token,
                    cq_chat_id,
                    cq_msg_id,
                    "❌ <b>Registrazione carico annullata.</b>",
                    reply_markup={"inline_keyboard": []},
                )
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Premi <b>🗺️ Registra Carico</b> quando vuoi iniziare un nuovo carico.",
                reply_markup=build_caposquadra_persistent_keyboard(),
            )
            return {"ok": True}

        if cq_data.startswith("cc_field:"):
            if ROLE_CAMPO not in allowed_roles:
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Non autorizzato", show_alert=True)
                return {"ok": True}
            sel_field = cq_data.split(":", 1)[1].strip()
            crop_f = get_crop_for_field(sel_field, company_state) or ""
            conts_f = _get_configured_containers_for_fields(company_state, [sel_field]) or ["Cassa"]
            CAPOSQUADRA_LOAD_SESSIONS[str(cq_chat_id)] = {
                "step": "container",
                "campo": sel_field,
                "prodotto": crop_f,
                "containers": conts_f,
                "msg_id": cq_msg_id,
                "ts": datetime.now().timestamp(),
            }
            step2_txt = (
                f"🗺️ <b>Registra Carico — Step 2/4</b>\n"
                f"📍 Campo: <b>{sel_field}</b>" + (f" ({crop_f})" if crop_f else "") + "\n\n"
                f"Seleziona il <b>contenitore</b> utilizzato:"
            )
            if cq_msg_id:
                _, _edit_ok = await asyncio.gather(
                    answer_telegram_callback_query(bot_token, cq_id, f"🗺️ {sel_field}"),
                    edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, step2_txt, reply_markup=_cc_step2_kb(conts_f)),
                    return_exceptions=True,
                )
                if _edit_ok is not True:
                    await send_telegram_message(bot_token, cq_chat_id, step2_txt, reply_markup=_cc_step2_kb(conts_f))
            else:
                await asyncio.gather(
                    answer_telegram_callback_query(bot_token, cq_id, f"🗺️ {sel_field}"),
                    send_telegram_message(bot_token, cq_chat_id, step2_txt, reply_markup=_cc_step2_kb(conts_f)),
                    return_exceptions=True,
                )
            return {"ok": True}

        if cq_data.startswith("cc_cont:"):
            if ROLE_CAMPO not in allowed_roles:
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Non autorizzato", show_alert=True)
                return {"ok": True}
            sess = CAPOSQUADRA_LOAD_SESSIONS.get(str(cq_chat_id))
            if not sess:
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Sessione scaduta", show_alert=True)
                return {"ok": True}
            try:
                c_idx = int(cq_data.split(":", 1)[1].strip())
                chosen_c = (sess.get("containers") or [])[c_idx]
            except Exception:
                await answer_telegram_callback_query(bot_token, cq_id, "Opzione non valida")
                return {"ok": True}
            sess["contenitore"] = chosen_c
            sess["step"] = "qty"
            sess["ts"] = datetime.now().timestamp()
            step3_txt = (
                f"🗺️ <b>Registra Carico — Step 3/4</b>\n"
                f"📍 Campo: <b>{sess['campo']}</b>\n"
                f"📦 Contenitore: <b>{chosen_c}</b>\n\n"
                f"Scrivi il <b>numero di contenitori</b> caricati (es. <code>120</code>):"
            )
            if cq_msg_id:
                await asyncio.gather(
                    answer_telegram_callback_query(bot_token, cq_id, f"📦 {chosen_c}"),
                    edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, step3_txt, reply_markup=_cc_cancel_kb()),
                )
            else:
                await asyncio.gather(
                    answer_telegram_callback_query(bot_token, cq_id, f"📦 {chosen_c}"),
                    send_telegram_message(bot_token, cq_chat_id, step3_txt, reply_markup=_cc_cancel_kb()),
                )
            return {"ok": True}

        if cq_data == "cc_confirm":
            if ROLE_CAMPO not in allowed_roles:
                await answer_telegram_callback_query(bot_token, cq_id, "⛔ Non autorizzato", show_alert=True)
                return {"ok": True}
            sess = CAPOSQUADRA_LOAD_SESSIONS.get(str(cq_chat_id))
            if not sess or sess.get("step") != "confirm" or sess.get("saving"):
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Carico già confermato o scaduto")
                if cq_msg_id:
                    await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, "✅ Carico già elaborato.", reply_markup={"inline_keyboard": []})
                return {"ok": True}
            sess["saving"] = True
            CAPOSQUADRA_LOAD_SESSIONS.pop(str(cq_chat_id), None)

            now_dt = datetime.now()
            now_iso_cc = now_dt.astimezone().isoformat(timespec="seconds")
            campo_cc = sess["campo"]
            colt_cc = sess.get("prodotto") or get_crop_for_field(campo_cc, company_state) or "Prodotto"
            cont_cc = sess.get("contenitore") or "Cassa"
            qty_cc = int(sess.get("qty") or 0)
            _, c_icon_cc = resolve_field_crop_info(campo_cc, company_state)
            _cont_low_cc = str(cont_cc or "").lower()
            _is_bin_cc = ("bns" in _cont_low_cc or "bnz" in _cont_low_cc or "bin" in _cont_low_cc or "casson" in _cont_low_cc)
            _prod_low_cc = str(colt_cc or "").strip().lower()
            def _same_prod_cc(a: str, b: str) -> bool:
                if not a or not b:
                    return False
                return a == b or a in b or b in a or (len(a) >= 4 and len(b) >= 4 and a[:-1] == b[:-1])

            unit_w_cc = 0.0
            for _cr in (company_state.get("harvests") or company_state.get("cropsData") or company_state.get("crops") or []):
                if not isinstance(_cr, dict):
                    continue
                _cn = str(_cr.get("name") or "").strip().lower()
                if not _same_prod_cc(_cn, _prod_low_cc):
                    continue
                _ccont = str(_cr.get("harvestContainer") or "").strip().lower()
                _c_is_bin = ("bns" in _ccont or "bnz" in _ccont or "bin" in _ccont or "casson" in _ccont)
                if _c_is_bin == _is_bin_cc and float(_cr.get("harvestContainerWeight") or 0) > 0:
                    unit_w_cc = float(_cr.get("harvestContainerWeight"))
                    break
            if unit_w_cc <= 0:
                unit_w_cc = float(get_container_weight_for_crop(colt_cc, company_state) or 0.0)

            tara_u_cc = 0.0
            _mag_setup_cc = company_state.get("magazzinoSetup") if isinstance(company_state.get("magazzinoSetup"), dict) else {}
            for _tr in (_mag_setup_cc.get("tareRighe") or []):
                if not isinstance(_tr, dict):
                    continue
                _tp = str(_tr.get("prodotto") or "").strip().lower()
                if not _same_prod_cc(_tp, _prod_low_cc):
                    continue
                _tc = str(_tr.get("contenitoreTipo") or _tr.get("contenitore") or _tr.get("mezzoTipo") or "").strip().lower()
                _t_is_bin = ("bns" in _tc or "bnz" in _tc or "bin" in _tc or "casson" in _tc)
                if _t_is_bin == _is_bin_cc and float(_tr.get("taraContenitoreKg") or 0) > 0:
                    tara_u_cc = float(_tr.get("taraContenitoreKg"))
                    break

            kg_cc = round(qty_cc * max(0.0, float(unit_w_cc) - float(tara_u_cc)), 2)
            nome_short_cc = _format_short_person_name(matched_cs.get("nome", cq_sender))
            mans_cc = get_mansione_label(matched_cs, ROLE_CAMPO)
            lot_code_cc = f"car_{now_dt.strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}"

            nuovo_lotto_cc = {
                "id": lot_code_cc,
                "timestamp": now_iso_cc,
                "campo": campo_cc,
                "coltura": colt_cc,
                "unita": qty_cc,
                "contenitore": cont_cc,
                "pesoLordoUnitKg": float(unit_w_cc),
                "taraContenitoreUnitKg": float(tara_u_cc),
                "kgStimati": kg_cc,
                "snapshotLocked": True,
                "stato": "In Viaggio Verso Magazzino",
                "linguaRilevata": "Italiano",
                "operaio": f"{nome_short_cc} ({mans_cc})",
                "username": cq_username,
                "tipoCanale": "text",
                "testoTrascritto": f"Carico guidato: {campo_cc} • {qty_cc} {cont_cc}",
                "note": f"Carico guidato {qty_cc} {cont_cc}",
            }
            company_state.setdefault("lottiRaccolto", []).insert(0, nuovo_lotto_cc)
            try:
                database.save_harvest_lot(nuovo_lotto_cc, azienda_id=azienda_id)
            except Exception as e:
                print(f"[DB] Errore salvataggio lotto guidato nel DB: {e}")

            feed_cc = {
                "id": lot_code_cc,
                "timestamp": now_iso_cc,
                "role": ROLE_CAMPO,
                "sender": f"{nome_short_cc} ({mans_cc})",
                "username": cq_username,
                "type": "text",
                "text": f"{campo_cc} — {qty_cc} {cont_cc}",
                "aiSummary": f"🌾 Carico {campo_cc} ({colt_cc}): {qty_cc} {cont_cc}",
                "intent": "raccolto",
                "reply": f"✅ Carico registrato: {qty_cc} {cont_cc} ({campo_cc})",
                "campo": campo_cc,
                "prodotto": colt_cc,
                "quantita": f"{qty_cc} {cont_cc}",
                "kg": kg_cc,
            }
            company_state.setdefault("telegramFeed", []).insert(0, feed_cc)
            company_state["telegramFeed"] = company_state["telegramFeed"][:200]
            try:
                database.save_telegram_feed_message(feed_cc, azienda_id=azienda_id)
            except Exception as e:
                print(f"[DB] Errore salvataggio feed carico guidato: {e}")
            save_company_state_file(azienda_id, company_state)

            await answer_telegram_callback_query(bot_token, cq_id, "✅ Carico salvato!")
            done_cc = (
                f"✅ <b>Carico registrato!</b>\n\n"
                f"📍 Campo: <b>{campo_cc}</b> — {c_icon_cc} <b>{colt_cc}</b>\n"
                f"📦 Quantità: <b>{qty_cc} {cont_cc}</b>"
            )
            if cq_msg_id:
                await edit_telegram_message_text(bot_token, cq_chat_id, cq_msg_id, done_cc, reply_markup=build_lot_action_keyboard(lot_code_cc, "it"))
            else:
                await send_telegram_message(bot_token, cq_chat_id, done_cc, reply_markup=build_lot_action_keyboard(lot_code_cc, "it"))

            await send_telegram_message(
                bot_token,
                cq_chat_id,
                "Premi <b>🗺️ Registra Carico</b> per un nuovo carico.",
                reply_markup=build_caposquadra_persistent_keyboard(),
            )

            notif_cc = (
                f"🌾 <b>NUOVO CARICO DAL CAMPO</b>\n"
                f"• Data {now_dt.strftime('%d/%m/%Y')} alle ore {now_dt.strftime('%H:%M')}\n"
                f"• {mans_cc} <b>{nome_short_cc}</b>\n"
                f"• Campo: <b>{campo_cc}</b> • {c_icon_cc} <b>{colt_cc}</b>\n"
                f"• Quantità: <b>{qty_cc} {cont_cc}</b>"
            )
            await notify_supervisors_realtime(company_state, bot_token, notif_cc, exclude_chat_id=str(cq_chat_id))
            return {"ok": True}

        if cq_data == "cancel_pending_harvest":
            lang_c = USER_LAST_LANG.get(str(cq_chat_id), "it")
            PENDING_HARVEST_FIELD.pop(str(cq_chat_id), None)
            PENDING_HARVEST_CONTAINER.pop(str(cq_chat_id), None)
            _canc_p_map = {
                "en": "🗑️ Pending load cancelled.",
                "ro": "🗑️ Încărcătura în așteptare a fost anulată.",
                "es": "🗑️ Carga pendiente anulada.",
                "fr": "🗑️ Chargement en attente annulé.",
                "ar": "🗑️ تم إلغاء الحمولة المعلقة.",
            }
            await answer_telegram_callback_query(bot_token, cq_id, "🗑️ OK")
            await send_telegram_message(bot_token, cq_chat_id, _canc_p_map.get(lang_c, "🗑️ Carico annullato."))
            return {"ok": True}

        if cq_data.startswith("sel_hcont:"):
            _phc = PENDING_HARVEST_CONTAINER.pop(str(cq_chat_id), None)
            if not _phc:
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Richiesta scaduta")
                return {"ok": True}
            try:
                _c_idx = int(cq_data.split(":", 1)[1].strip())
                _chosen_c = (_phc.get("containers") or [])[_c_idx]
            except Exception:
                await answer_telegram_callback_query(bot_token, cq_id, "Opzione non valida")
                return {"ok": True}
            _lc = _phc.get("lang_code") or "it"
            _u_c = int(_phc.get("unita") or 0)
            _flds_c = _phc.get("assigned_fields") or []
            _fld_hint_c = ", ".join(_flds_c) if _flds_c else "Campo 1"
            await answer_telegram_callback_query(bot_token, cq_id, f"📦 {_chosen_c}")
            if cq_msg_id:
                await edit_telegram_message_text(
                    bot_token,
                    cq_chat_id,
                    cq_msg_id,
                    f"📦 Contenitore selezionato: <b>{_chosen_c}</b> ({_u_c})",
                    reply_markup={"inline_keyboard": []},
                )
            PENDING_HARVEST_FIELD[str(cq_chat_id)] = {
                "unita": _u_c,
                "tipo_contenitore": _chosen_c,
                "coltura_nome": _phc.get("coltura_nome") or "",
                "lang_code": _lc,
                "ts": datetime.now().timestamp(),
            }
            _cancel_btn_c = {"en": "🗑️ Cancel load", "ro": "🗑️ Anulează", "es": "🗑️ Anular carga", "fr": "🗑️ Annuler", "ar": "🗑️ إلغاء الحمولة"}.get(_lc, "🗑️ Annulla carico")
            await send_telegram_message(
                bot_token,
                cq_chat_id,
                f"📍 A quale campo appartengono queste <b>{_u_c} {_chosen_c}</b>?\nSpecifica il campo (es. <b>{_fld_hint_c}</b>).",
                reply_markup={"inline_keyboard": [[{"text": _cancel_btn_c, "callback_data": "cancel_pending_harvest"}]]},
            )
            return {"ok": True}

        if cq_data.startswith("edit_lot:"):
            target_lot_id = cq_data.split(":", 1)[1].strip()
            lang_c = USER_LAST_LANG.get(str(cq_chat_id), "it")
            tr = get_i18n(lang_c)
            lot_obj = find_last_lot_for_operator(azienda_id, company_state, cq_username, matched_cs.get("nome", cq_sender), lot_id_hint=target_lot_id)
            if not lot_obj:
                await answer_telegram_callback_query(bot_token, cq_id, tr["no_last_lot"])
                await send_telegram_message(bot_token, cq_chat_id, tr["no_last_lot"])
                return {"ok": True}
            if not _is_lot_within_edit_window(lot_obj):
                exp_msg = _lot_edit_expired_msg(lang_c)
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Tempo scaduto (5 min)")
                await send_telegram_message(bot_token, cq_chat_id, exp_msg)
                return {"ok": True}
            PENDING_LOT_EDIT[str(cq_chat_id)] = str(lot_obj.get("id"))
            await answer_telegram_callback_query(bot_token, cq_id, "✏️ OK")
            cont_lbl = translate_container_label(lot_obj.get("contenitore") or "casse", lang_c)
            msg = tr["edit_prompt"].format(
                lot_id=lot_obj.get("id"),
                units=int(lot_obj.get("unita") or 0),
                cont=cont_lbl,
                field=lot_obj.get("campo") or "Campo 1",
            )
            await send_telegram_message(bot_token, cq_chat_id, msg)
            return {"ok": True}

        if cq_data.startswith("cancel_lot:"):
            target_lot_id = cq_data.split(":", 1)[1].strip()
            lang_c = USER_LAST_LANG.get(str(cq_chat_id), "it")
            tr = get_i18n(lang_c)
            lot_obj = find_last_lot_for_operator(azienda_id, company_state, cq_username, matched_cs.get("nome", cq_sender), lot_id_hint=target_lot_id)
            if not lot_obj:
                await answer_telegram_callback_query(bot_token, cq_id, tr["no_last_lot"])
                await send_telegram_message(bot_token, cq_chat_id, tr["no_last_lot"])
                return {"ok": True}
            if not _is_lot_within_edit_window(lot_obj):
                exp_msg = _lot_edit_expired_msg(lang_c)
                await answer_telegram_callback_query(bot_token, cq_id, "⏱️ Tempo scaduto (5 min)")
                await send_telegram_message(bot_token, cq_chat_id, exp_msg)
                return {"ok": True}
            res_mod = apply_harvest_lot_modification(azienda_id, company_state, lot_obj, "cancel")
            PENDING_LOT_EDIT.pop(str(cq_chat_id), None)
            await answer_telegram_callback_query(bot_token, cq_id, "🗑️ OK")
            cont_lbl = translate_container_label(res_mod["contenitore"], lang_c)
            daily_block = format_daily_totals_block(azienda_id, company_state, res_mod["campo"], res_mod["contenitore"], lang_c)
            msg = (
                f"{tr['ok_cancelled']}\n"
                f"{tr['cancelled_detail'].format(lot_id=res_mod['lot_id'], units=res_mod['old_units'], cont=cont_lbl, field=res_mod['campo'])}\n\n"
                f"{daily_block}"
            )
            await send_telegram_message(bot_token, cq_chat_id, msg)
            sup_daily = format_supervisor_daily_total(azienda_id, company_state, res_mod["campo"], res_mod["contenitore"])
            now_dt = datetime.now()
            await notify_supervisors_realtime(
                company_state,
                bot_token,
                (
                    f"🗑️ <b>CARICO ANNULLATO DAL CAMPO</b>\n"
                    f"• Data {now_dt.strftime('%d/%m/%Y')} alle ore {now_dt.strftime('%H:%M')}\n"
                    f"• {mansione_label} {matched_cs.get('nome', cq_sender)} - <b>{res_mod['campo']}</b>\n"
                    f"• Carico rimosso: <b>{res_mod['old_units']} {res_mod['contenitore']}</b>\n\n"
                    f"{sup_daily}"
                ),
                exclude_chat_id=str(cq_chat_id),
            )
            return {"ok": True}

        if cq_data.startswith("sel_field:"):
            parts = cq_data.split(":", 2)
            f_name = parts[1] if len(parts) > 1 else "Campo"
            crop_name = parts[2] if len(parts) > 2 else "In corso"
            nome_ab = matched_cs.get("nome", cq_sender)
            
            await answer_telegram_callback_query(bot_token, cq_id, f"Selezionato: {f_name}")
            OPERATOR_FIELD_SELECTIONS[str(cq_chat_id)] = {
                "campo": f_name,
                "coltura": crop_name,
                "timestamp": datetime.now().isoformat()
            }
            
            prompt_msg = (
                f"👋 <b>Ciao {mansione_label} {nome_ab}!</b>\n"
                f"✅ <b>Hai selezionato: {f_name} ({crop_name})</b>\n\n"
                f"🚚 <b>Carico Camion:</b>\n"
                f"Invia ora una <b>nota vocale 🎙️</b> (oppure scrivi) indicando il <b>numero di contenitori/casse</b> riempiti e caricati sul camion.\n\n"
                f"<i>Es: \"Caricate 120 casse sul camion\" (puoi parlare anche in qualsiasi lingua!)</i>"
            )
            await send_telegram_message(bot_token, cq_chat_id, prompt_msg)
            return {"ok": True}
        
        await answer_telegram_callback_query(bot_token, cq_id)
        return {"ok": True}

    # 2. Gestione Messaggio standard (Testo o Audio)
    message = payload.get("message") or payload.get("edited_message")
    if not message:
        return {"ok": True}
    
    chat_id = message.get("chat", {}).get("id")
    if not chat_id:
        return {"ok": True}
    
    azienda_id, company_state = resolve_company_by_bot_token(bot_token)
    if not azienda_id or company_state is None:
        print("[TELEGRAM] Messaggio ignorato: token bot non associato ad alcuna azienda")
        return {"ok": True}

    text_content = (message.get("text") or "").strip()

    sender_name = message.get("from", {}).get("first_name", "")
    if message.get("from", {}).get("last_name"):
        sender_name += " " + message.get("from", {}).get("last_name")
    username = message.get("from", {}).get("username", "")
    if not sender_name.strip():
        sender_name = f"@{username}" if username else "Collaboratore"

    # --- VERIFICA ABILITAZIONE & RICONOSCIMENTO RUOLO ---
    user_handle = username.strip().lstrip("@").lower() if username else ""
    user_id_str = str(chat_id)
    from_user_id = str(message.get("from", {}).get("id") or chat_id)

    # A) GESTIONE CONFERMA NUMERO DI TELEFONO CERTIFICATO (pulsante nativo request_contact)
    contact_obj = message.get("contact")
    if isinstance(contact_obj, dict) and contact_obj.get("phone_number"):
        contact_uid = str(contact_obj.get("user_id") or "")
        if contact_uid and contact_uid != from_user_id:
            await send_telegram_message(
                bot_token,
                chat_id,
                "⛔ Devi confermare il <b>tuo</b> numero di telefono personale usando il pulsante dedicato, non inoltrare il contatto di un'altra persona.",
                reply_markup={"remove_keyboard": True},
            )
            return {"ok": True}

        verified_digits = normalize_phone_digits(contact_obj.get("phone_number"))
        pending_code = PENDING_PHONE_INVITES.get(user_id_str)
        inv = database.get_telegram_invite(pending_code) if pending_code else None

        # 1) Se c'era un invito monouso pendente, verifica corrispondenza numero
        if inv and inv.get("azienda_id") == azienda_id:
            inv_role_key = inv.get("role_key") or "botCampo"
            inv_role = BOT_KEY_TO_ROLE.get(inv_role_key, ROLE_CAMPO)
            inv_channel_name = get_channel_display_name(inv_role)
            inv_phone = inv.get("telefono") or ""
            if inv_phone and not phones_match(verified_digits, inv_phone):
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    f"⛔ Il numero di telefono verificato (<code>+{verified_digits}</code>) non corrisponde al numero autorizzato per questo invito.\n\n📞 Contatta il titolare o il responsabile per verificare il tuo numero in rubrica.",
                    reply_markup={"remove_keyboard": True},
                )
                return {"ok": True}

            matched_obj = _link_telegram_identity_to_company_state(
                azienda_id,
                company_state,
                user_id_str,
                username=username,
                phone_digits=verified_digits,
                contact_id=inv.get("contact_id") or "",
                nome_hint=inv.get("nome") or "",
                role_key=inv_role_key,
            )
            database.consume_telegram_invite(inv["code"], user_id_str)
            PENDING_PHONE_INVITES.pop(user_id_str, None)

            nome_ok = inv.get("nome") or (matched_obj.get("nome") if matched_obj else sender_name)
            ruolo_ok = inv.get("ruolo") or (matched_obj.get("ruolo") if matched_obj else get_mansione_label(matched_obj, inv_role))
            campo_ok = inv.get("campo_assegnato") or (matched_obj.get("campoAssegnato") if matched_obj else "")
            dest_line = f"\n📍 <b>Assegnazione:</b> {campo_ok}" if campo_ok else ""

            welcome_inv_text = (
                build_supervisor_welcome_message(ruolo_ok, nome_ok)
                if inv_role == ROLE_TITOLARE else
                (
                    f"✅ <b>Accesso verificato e attivato!</b>\n\n"
                    f"👋 Benvenuto <b>{nome_ok}</b> ({ruolo_ok})\n"
                    f"🎯 <b>Ruolo assegnato:</b> {inv_channel_name}{dest_line}\n\n"
                    f"🎙️ Da questo momento puoi inviare direttamente note vocali o messaggi su questa chat. Buon lavoro!"
                )
            )
            await send_telegram_message(
                bot_token,
                chat_id,
                welcome_inv_text,
                reply_markup={"remove_keyboard": True},
            )
            await notify_supervisors_activation(
                company_state,
                bot_token,
                f"✅ <b>Attivazione completata!</b>\n👤 <b>{_format_short_person_name(nome_ok)}</b> ({ruolo_ok}) ha verificato il numero ed è ora operativo su <b>{inv_channel_name}</b>{dest_line}.",
            )
            return {"ok": True}

        # 2) Altrimenti cerca il numero certificato ESCLUSIVAMENTE in personale attivo (unica fonte di verità)
        phone_match = None
        if len(verified_digits) >= 9:
            for item in (company_state.get("personale") or []):
                if not isinstance(item, dict):
                    continue
                if item.get("attivo") is False or item.get("canaleRevocato") is True:
                    continue
                if phones_match(item.get("telefono") or item.get("phone"), verified_digits):
                    phone_match = dict(item)
                    break

        if not phone_match:
            await send_telegram_message(
                bot_token,
                chat_id,
                f"⛔ Il numero <code>+{verified_digits}</code> non è associato ad alcun ruolo attivo in azienda.\n\n📞 Contatta il titolare o il ragioniere per farti aggiungere in rubrica.",
                reply_markup={"remove_keyboard": True},
            )
            return {"ok": True}

        matched_role = infer_role_from_person(phone_match)
        matched_role_key = ROLE_TO_BOT_KEY.get(matched_role, "")
        if not matched_role_key:
            await send_telegram_message(
                bot_token,
                chat_id,
                f"⛔ Il numero <code>+{verified_digits}</code> non è associato ad alcun ruolo attivo in azienda.",
                reply_markup={"remove_keyboard": True},
            )
            return {"ok": True}
        matched_channel_name = get_channel_display_name(matched_role)

        if phone_match.get("canaleRevocato") is True or phone_match.get("attivo") is False:
            await send_telegram_message(
                bot_token,
                chat_id,
                build_unauthorized_message("revoked", matched_role, sender_name, phone_match, get_mansione_label(phone_match, matched_role)),
                reply_markup={"remove_keyboard": True},
            )
            return {"ok": True}

        _link_telegram_identity_to_company_state(
            azienda_id,
            company_state,
            user_id_str,
            username=username,
            phone_digits=verified_digits,
            contact_id=str(phone_match.get("id") or ""),
            nome_hint=phone_match.get("nome") or "",
            role_key=matched_role_key,
        )
        nome_ok = phone_match.get("nome") or sender_name
        mans_ok = get_mansione_label(phone_match, matched_role)
        campo_ok = phone_match.get("campoAssegnato") or phone_match.get("assegnazione") or ""
        dest_line = f"\n📍 <b>Assegnazione:</b> {campo_ok}" if campo_ok else ""
        welcome_dir_text = (
            build_supervisor_welcome_message(mans_ok, nome_ok)
            if matched_role == ROLE_TITOLARE else
            (
                f"✅ <b>Numero verificato con successo!</b>\n\n"
                f"👋 Benvenuto <b>{mans_ok} {nome_ok}</b>\n"
                f"🎯 <b>Ruolo assegnato:</b> {matched_channel_name}{dest_line}\n\n"
                f"🎙️ Da ora puoi inviare direttamente note vocali o messaggi su questa chat!"
            )
        )
        await send_telegram_message(
            bot_token,
            chat_id,
            welcome_dir_text,
            reply_markup={"remove_keyboard": True},
        )
        await notify_supervisors_activation(
            company_state,
            bot_token,
            f"✅ <b>Numero verificato!</b>\n👤 <b>{nome_ok}</b> ({mans_ok}) si è collegato come <b>{matched_channel_name}</b>{dest_line}.",
        )
        return {"ok": True}

    # B) GESTIONE DEEP-LINK INVITO MONOUSO (/start inv_XXXX)
    if text_content.startswith("/start inv_"):
        inv_code = text_content.split(None, 1)[1].strip()
        inv = database.get_telegram_invite(inv_code)
        if not inv or inv.get("azienda_id") != azienda_id:
            await send_telegram_message(
                bot_token,
                chat_id,
                "⛔ Questo link di invito non è valido, è scaduto oppure è già stato utilizzato.\n\n📞 Chiedi al titolare o al responsabile di inviarti un nuovo invito.",
                reply_markup={"remove_keyboard": True},
            )
            return {"ok": True}

        inv_role_key = inv.get("role_key") or "botCampo"
        inv_role = BOT_KEY_TO_ROLE.get(inv_role_key, ROLE_CAMPO)
        inv_channel_name = get_channel_display_name(inv_role)

        matched_obj = _link_telegram_identity_to_company_state(
            azienda_id,
            company_state,
            user_id_str,
            username=username,
            phone_digits=inv.get("telefono") or "",
            contact_id=inv.get("contact_id") or "",
            nome_hint=inv.get("nome") or "",
            role_key=inv_role_key,
        )
        database.consume_telegram_invite(inv_code, user_id_str)
        PENDING_PHONE_INVITES.pop(user_id_str, None)

        nome_ok = inv.get("nome") or (matched_obj.get("nome") if matched_obj else sender_name)
        nome_short = _format_short_person_name(nome_ok)
        ruolo_ok = inv.get("ruolo") or (matched_obj.get("ruolo") if matched_obj else get_mansione_label(matched_obj, inv_role))
        campo_ok = inv.get("campo_assegnato") or (matched_obj.get("campoAssegnato") if matched_obj else "") or (matched_obj.get("assegnazione") if matched_obj else "")

        if inv_role == ROLE_CAMPO:
            ass_label = "Caposquadra ai Campi"
        else:
            ass_label = (ruolo_ok or campo_ok or inv_channel_name).strip()

        activation_msg = (
            f"✅ <b>Attivazione completata!</b>\n"
            f"👤 <b>{nome_short}</b>\n"
            f"📍 <b>Assegnazione:</b> {ass_label}"
        )
        _act_markup = (
            build_mulettista_persistent_keyboard(azienda_id, user_id_str)
            if (inv_role == ROLE_MAGAZZINO and _is_mulettista_person(matched_obj, ruolo_ok))
            else (
                build_magazziniere_persistent_keyboard()
                if (inv_role == ROLE_MAGAZZINO and _is_magazziniere_person(matched_obj, ruolo_ok))
                else (build_caposquadra_persistent_keyboard() if inv_role == ROLE_CAMPO else {"remove_keyboard": True})
            )
        )
        await send_telegram_message(
            bot_token,
            chat_id,
            activation_msg,
            reply_markup=_act_markup,
        )
        print(f"[TELEGRAM] Invito {inv_code} attivato direttamente via /start da {nome_short} (@{username}, chat_id={user_id_str}, ruolo={inv_role})")
        return {"ok": True}

    auth_status, matched_cs, role, allowed_roles, mansione_label = resolve_authorized_sender(
        company_state, user_id_str, username, sender_name
    )
    target_role_key = ROLE_TO_BOT_KEY.get(role, "botCampo")
    channel_name = get_channel_display_name(role)

    if auth_status != "authorized":
        if auth_status == "unregistered":
            verify_msg = (
                f"👋 <b>Ciao {sender_name}!</b>\n"
                f"Il tuo account Telegram non è ancora collegato al <b>Bot Centrale Aziendale</b>.\n\n"
                f"📱 Se il titolare ha già inserito il tuo <b>numero di telefono</b> in azienda, tocca il pulsante qui sotto per verificare il tuo numero e attivare subito l'accesso."
            )
            await send_telegram_message(bot_token, chat_id, verify_msg, reply_markup=build_request_contact_keyboard())
            print(f"[TELEGRAM] Richiesta verifica telefono su Bot Centrale per {sender_name} (@{username}, chat_id={user_id_str})")
            return {"ok": True}

        unauth_msg = build_unauthorized_message(auth_status, role, sender_name, matched_cs, mansione_label)
        await send_telegram_message(bot_token, chat_id, unauth_msg, reply_markup={"remove_keyboard": True})
        print(f"[TELEGRAM] Accesso bloccato ({auth_status}) su Bot Centrale per {sender_name} (@{username}, chat_id={user_id_str})")
        return {"ok": True}

    # Utente abilitato: collega/aggiorna telegramChatId se mancante o cambiato
    nome_ufficiale = (matched_cs.get("nome") or sender_name).strip()
    state_dirty = False
    if role == ROLE_TITOLARE:
        tb_root = company_state.setdefault("telegramBots", {})
        tb_cent = tb_root.setdefault("botCentrale", {})
        if not str(tb_cent.get("chatId") or "").strip():
            tb_cent["chatId"] = user_id_str
            state_dirty = True
        tb_tit = tb_root.setdefault("botTitolare", {})
        if not str(tb_tit.get("chatId") or "").strip():
            tb_tit["chatId"] = user_id_str
            state_dirty = True
        tb_sups = tb_root.setdefault("supervisori", [])
        if isinstance(tb_sups, list):
            for sup in tb_sups:
                if not isinstance(sup, dict):
                    continue
                sup_user = (sup.get("telegramUsername") or sup.get("username") or "").strip().lstrip("@").lower()
                sup_id = str(sup.get("id") or "")
                sup_nome = (sup.get("nome") or "").strip().lower()
                is_sup_match = (
                    (matched_cs.get("id") and sup_id == str(matched_cs.get("id")))
                    or (user_handle and sup_user and sup_user == user_handle)
                    or (matched_cs.get("isOwner") and sup.get("fromWhatsAppQR"))
                    or (sup_nome and len(sup_nome) >= 3 and sup_nome == nome_ufficiale.lower())
                )
                if is_sup_match and str(sup.get("telegramChatId") or sup.get("chatId") or "").strip() != user_id_str:
                    sup["telegramChatId"] = user_id_str
                    sup["chatId"] = user_id_str
                    if username and not sup.get("telegramUsername"):
                        sup["telegramUsername"] = username
                    state_dirty = True

    if not matched_cs.get("isOwner"):
        current_saved_chat = str(matched_cs.get("telegramChatId") or matched_cs.get("chatId") or "").strip()
        if current_saved_chat != user_id_str:
            matched_cs["telegramChatId"] = user_id_str
            matched_cs["chatId"] = user_id_str
            if target_role_key == "botTitolare":
                for sup in company_state.get("telegramBots", {}).get("supervisori", []):
                    if isinstance(sup, dict) and (sup.get("id") == matched_cs.get("id") or (user_handle and (sup.get("telegramUsername") or "").strip().lstrip("@").lower() == user_handle)):
                        sup["telegramChatId"] = user_id_str
                        sup["chatId"] = user_id_str
            for p in company_state.get("personale", []):
                if not isinstance(p, dict) or not _person_matches_role_key(p, target_role_key):
                    continue
                if p.get("id") == matched_cs.get("id") or (user_handle and (p.get("telegramUsername") or "").strip().lstrip("@").lower() == user_handle):
                    p["telegramChatId"] = user_id_str
                    p["chatId"] = user_id_str
                    if username and not p.get("telegramUsername"):
                        p["telegramUsername"] = username
            if target_role_key == "botCampo":
                for c in company_state.get("capisquadra", []):
                    if isinstance(c, dict) and (c.get("id") == matched_cs.get("id") or (user_handle and (c.get("telegramUsername") or "").strip().lstrip("@").lower() == user_handle)):
                        c["telegramChatId"] = user_id_str
                        c["chatId"] = user_id_str
                        if username and not c.get("telegramUsername"):
                            c["telegramUsername"] = username
            state_dirty = True

    if state_dirty:
        save_company_state_file(azienda_id, company_state)
        print(f"[TELEGRAM] Collegato telegramChatId={user_id_str} per {mansione_label} {nome_ufficiale} (@{username}, ruolo={role})")
        print(f"[TELEGRAM] Collegato telegramChatId={user_id_str} per {mansione_label} {nome_ufficiale} (@{username})")

    nome_display = _format_short_person_name(nome_ufficiale)
    sender_name = f"{nome_display} ({mansione_label})"
    greeting_header = (
        f"👋 <b>Ciao {mansione_label} {nome_display}!</b>\n"
        f"✅ <i>Utente riconosciuto e abilitato all'invio.</i>"
    )

    # ========================================================================
    # GESTIONE CONVERSAZIONALE ORDINI DI LAVORAZIONE (RBAC + ForceReply resiliente)
    # ========================================================================
    if text_content and not (message.get("voice") or message.get("audio")):
        txt_clean = text_content.strip()
        txt_low_cmd = txt_clean.lower()
        user_order_roles = _classify_person_order_roles(matched_cs, mansione_label)

        if txt_low_cmd in ("/annulla", "annulla"):
            if _get_order_session(azienda_id, user_id_str):
                _clear_order_session(azienda_id, user_id_str)
                await send_telegram_message(bot_token, chat_id, "❌ Operazione ordine annullata.")
                return {"ok": True}

        # 1) Controlla sessione attiva oppure fallback ForceReply da reply_to_message (resiliente a riavvii)
        active_order_sess = _get_order_session(azienda_id, user_id_str)
        reply_to_txt = str((message.get("reply_to_message") or {}).get("text") or "")
        if not active_order_sess and reply_to_txt:
            m_ord_id = re.search(r"\[(ORD-[A-Z0-9-]+)\]", reply_to_txt)
            if m_ord_id:
                extracted_id = m_ord_id.group(1)
                if "Segnalazione Problema" in reply_to_txt:
                    active_order_sess = {"mode": "report_issue", "id_ordine": extracted_id, "orig_msg_id": None}
                elif "Chiusura Ordine" in reply_to_txt:
                    active_order_sess = {"mode": "complete_lotto", "id_ordine": extracted_id, "orig_msg_id": None}

        if active_order_sess and not txt_clean.startswith("/"):
            sess_mode = active_order_sess.get("mode")

            if sess_mode == "report_issue":
                if "RESPONSABILE_LINEA" not in user_order_roles:
                    _clear_order_session(azienda_id, user_id_str)
                    await send_telegram_message(bot_token, chat_id, "⛔ Operazione riservata al Magazziniere.")
                    return {"ok": True}
                id_ord = active_order_sess["id_ordine"]
                _clear_order_session(azienda_id, user_id_str)
                ordine_upd = database.report_issue_ordine_lavorazione(
                    azienda_id=azienda_id,
                    id_ordine=id_ord,
                    note_problema=txt_clean,
                    id_responsabile=str(matched_cs.get("id") or user_id_str),
                    responsabile_chat_id=user_id_str,
                    responsabile_nome=nome_ufficiale,
                )
                if not ordine_upd:
                    await send_telegram_message(bot_token, chat_id, f"❌ Ordine <code>{id_ord}</code> non trovato.")
                    return {"ok": True}

                await send_telegram_message(
                    bot_token,
                    chat_id,
                    _format_order_card_text(ordine_upd, header_prefix="🔴 <b>PROBLEMA SEGNALATO — ORDINE BLOCCATO</b>"),
                )
                # Notifica push immediata al Ragioniere creatore
                rag_cid = str(ordine_upd.get("ragioniere_chat_id") or "").strip()
                if rag_cid and rag_cid != user_id_str:
                    await send_telegram_message(
                        bot_token,
                        rag_cid,
                        _format_order_card_text(ordine_upd, header_prefix="🚨 <b>ATTENZIONE: ORDINE BLOCCATO IN LINEA</b>"),
                    )
                return {"ok": True}

            if sess_mode == "complete_lotto":
                if "RESPONSABILE_LINEA" not in user_order_roles:
                    _clear_order_session(azienda_id, user_id_str)
                    await send_telegram_message(bot_token, chat_id, "⛔ Operazione riservata al Magazziniere.")
                    return {"ok": True}
                id_ord = active_order_sess["id_ordine"]
                m_scarto = re.search(r"(\d+(?:[.,]\d+)?)", txt_clean)
                if not m_scarto:
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        f"⚠️ <b>Dato obbligatorio:</b> inserisci il peso dello scarto di lavorazione in <b>kg</b> (es. <code>0</code>, <code>15</code>, <code>25.5</code>):",
                        reply_markup={"force_reply": True, "selective": True},
                    )
                    return {"ok": True}
                scarto_val = float(m_scarto.group(1).replace(",", "."))
                scarto_str = f"{scarto_val:g}".replace(".", ",")
                scarto_label = f"Scarto: {scarto_str} kg"
                _clear_order_session(azienda_id, user_id_str)
                ordine_done = database.complete_ordine_lavorazione(azienda_id, id_ord, pedane_o_lotto=scarto_label)
                if not ordine_done:
                    await send_telegram_message(bot_token, chat_id, f"❌ Ordine <code>{id_ord}</code> non trovato.")
                    return {"ok": True}
                await _finalize_order_completion_and_notify(
                    bot_token,
                    azienda_id,
                    company_state,
                    ordine_done,
                    resp_chat_id=user_id_str,
                    resp_msg_id=None,
                )
                return {"ok": True}

            if sess_mode == "create_order":
                step = active_order_sess.get("step")
                draft = active_order_sess.setdefault("draft", {})
                steps_order = [
                    ("cliente_canale", "🥬 <b>Step 2/5 — Prodotto:</b>\nInserisci il prodotto (es. <i>Pomodoro</i>, <i>Fragole</i>):"),
                    ("prodotto", "📦 <b>Step 3/5 — Formato Confezione:</b>\nInserisci il formato (es. <i>vaschette 500g</i>, <i>cassette 5kg</i>):"),
                    ("formato_confezione", "🔢 <b>Step 4/5 — Quantità:</b>\nInserisci numero colli o peso richiesto (es. <i>120 colli</i> o <i>6 Q.li</i>):"),
                    ("quantita", "⏰ <b>Step 5/5 — Scadenza Consegna:</b>\nInserisci data/ora prevista (es. <i>Oggi 17:00</i> o <i>09/12 08:00</i>):"),
                    ("scadenza_consegna", None),
                ]
                draft[step] = txt_clean
                curr_idx = next((i for i, (k, _) in enumerate(steps_order) if k == step), -1)
                if curr_idx >= 0 and curr_idx < len(steps_order) - 1:
                    next_step, prompt_msg = steps_order[curr_idx + 1][0], steps_order[curr_idx][1]
                    active_order_sess["step"] = next_step
                    _set_order_session(azienda_id, user_id_str, active_order_sess)
                    await send_telegram_message(bot_token, chat_id, prompt_msg)
                    return {"ok": True}
                else:
                    _clear_order_session(azienda_id, user_id_str)
                    ordine_new = database.create_ordine_lavorazione(azienda_id, {
                        **draft,
                        "id_ragioniere": str(matched_cs.get("id") or user_id_str),
                        "ragioniere_chat_id": user_id_str,
                        "ragioniere_nome": nome_ufficiale,
                    })
                    n_notified = await _notify_responsabili_linea_nuovo_ordine(bot_token, company_state, ordine_new)
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        _format_order_card_text(ordine_new, header_prefix="✅ <b>ORDINE CREATO E INVIATO IN LINEA</b>")
                        + f"\n\n📣 Notificati <b>{n_notified}</b> Responsabili Linea Trasformazione.",
                    )
                    return {"ok": True}

        # 2) Comando /nuovo_ordine (solo RAGIONIERE o TITOLARE)
        if txt_low_cmd.startswith("/nuovo_ordine"):
            if "RAGIONIERE" not in user_order_roles:
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    "⛔ Il comando <code>/nuovo_ordine</code> è riservato al ruolo <b>Ragioniere</b> (o Direzione).",
                )
                return {"ok": True}
            rest = txt_clean[len("/nuovo_ordine"):].strip()
            parts = [p.strip() for p in rest.split("|")] if rest else []
            if len(parts) >= 5 and all(parts[:5]):
                ordine_new = database.create_ordine_lavorazione(azienda_id, {
                    "cliente_canale": parts[0],
                    "prodotto": parts[1],
                    "formato_confezione": parts[2],
                    "quantita": parts[3],
                    "scadenza_consegna": parts[4],
                    "id_ragioniere": str(matched_cs.get("id") or user_id_str),
                    "ragioniere_chat_id": user_id_str,
                    "ragioniere_nome": nome_ufficiale,
                })
                n_notified = await _notify_responsabili_linea_nuovo_ordine(bot_token, company_state, ordine_new)
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    _format_order_card_text(ordine_new, header_prefix="✅ <b>ORDINE CREATO E INVIATO IN LINEA</b>")
                    + f"\n\n📣 Notificati <b>{n_notified}</b> Responsabili Linea Trasformazione.",
                )
                return {"ok": True}

            _set_order_session(azienda_id, user_id_str, {"mode": "create_order", "step": "cliente_canale", "draft": {}})
            await send_telegram_message(
                bot_token,
                chat_id,
                "📝 <b>Nuovo Ordine di Lavorazione</b>\n"
                "🏪 <b>Step 1/5 — Cliente / Canale:</b>\n"
                "Inserisci il cliente o canale (es. <i>Supermercato Conad</i>, <i>Fruttivendolo</i>, <i>Ristorante</i>).\n"
                "<i>Suggerimento: puoi anche scrivere tutto in un messaggio con</i>\n"
                "<code>/nuovo_ordine Cliente | Prodotto | Formato | Quantità | Scadenza</code>\n"
                "Invia /annulla per annullare.",
            )
            return {"ok": True}

    # Gestione Saluti & Avvio Bot multilingua (solo se è /start o saluto breve senza numeri/carichi)
    saluti_it = ["/start", "start", "ciao", "salve", "buongiorno", "buonasera", "buondi", "buondì", "eccomi", "inizio", "help", "/campi", "campi", "campo"]
    saluti_en = ["hello", "hi", "hey", "good morning", "good afternoon", "good evening"]
    saluti_ro = ["salut", "buna", "bună", "buna ziua", "bună ziua"]
    saluti_es = ["hola", "buenos dias", "buenos días", "buenas tardes"]
    saluti_fr = ["bonjour", "bonsoir", "coucou"]
    saluti_sq = ["pershendetje", "përshëndetje", "tung", "miredita", "mirëdita"]

    clean_txt = text_content.lower().strip().rstrip("!.,?")
    has_digits = bool(re.search(r'\d', clean_txt))
    word_count = len(clean_txt.split()) if clean_txt else 0
    voice_obj = message.get("voice") or message.get("audio")

    greeting_lang = None
    if not voice_obj and not has_digits and word_count <= 4 and not (role == ROLE_TITOLARE and is_supervisor_summary_request(text_content)):
        if clean_txt in saluti_en or any(clean_txt.startswith(s + " ") for s in saluti_en):
            greeting_lang = "en"
        elif clean_txt in saluti_ro or any(clean_txt.startswith(s + " ") for s in saluti_ro):
            greeting_lang = "ro"
        elif clean_txt in saluti_es or any(clean_txt.startswith(s + " ") for s in saluti_es):
            greeting_lang = "es"
        elif clean_txt in saluti_fr or any(clean_txt.startswith(s + " ") for s in saluti_fr):
            greeting_lang = "fr"
        elif clean_txt in saluti_sq or any(clean_txt.startswith(s + " ") for s in saluti_sq):
            greeting_lang = "sq"
        elif clean_txt.startswith("/start") or clean_txt in saluti_it or any(clean_txt.startswith(s) for s in ["ciao", "salve", "buongiorno", "buonasera", "buondi", "buondì", "eccomi"]):
            greeting_lang = USER_LAST_LANG.get(user_id_str, "it") if clean_txt.startswith("/start") else "it"

    if greeting_lang:
        USER_LAST_LANG[user_id_str] = greeting_lang
        channel_name = get_channel_display_name(role)
        p_dest = matched_cs.get("assegnazione") or matched_cs.get("campoAssegnato") or ""
        if role == ROLE_CAMPO:
            p_campo = p_dest or "Campo 1"
            c_name, c_icon = resolve_field_crop_info(p_campo, company_state)
            tr = get_i18n(greeting_lang)
            daily_block = format_daily_totals_block(azienda_id, company_state, p_campo, "casse", greeting_lang)
            welcome_msg = (
                tr["welcome_field"].format(name=nome_ufficiale, field=p_campo, crop=f"{c_icon} {c_name}")
                + f"\n\n{daily_block}"
            )
        elif role == ROLE_MAGAZZINO:
            welcome_msg = (
                f"{greeting_header}\n\n"
                f"📡 <b>Canale attivo:</b> {channel_name}\n"
                + (f"📍 <b>Postazione assegnata:</b> <b>{p_dest}</b>\n" if p_dest else "")
                + f"\n📦 Qui puoi registrare le pesate in arrivo dal campo e lo stoccaggio in cella frigo."
            )
        elif role == ROLE_COMMERCIALE:
            welcome_msg = (
                f"{greeting_header}\n\n"
                f"📡 <b>Canale attivo:</b> {channel_name}\n"
                + (f"📍 <b>Postazione assegnata:</b> <b>{p_dest}</b>\n" if p_dest else "")
                + f"\n💼 Qui puoi registrare ordini, confezionamento e spedizioni."
            )
        else:
            # Bot Titolare / Direzione: registra automaticamente il chat_id sul botTitolare se mancante e invia SOLO il benvenuto pulito
            tb_tit = company_state.setdefault("telegramBots", {}).setdefault("botTitolare", {})
            if not str(tb_tit.get("chatId") or "").strip():
                tb_tit["chatId"] = user_id_str
                save_company_state_file(azienda_id, company_state)
            welcome_msg = build_supervisor_welcome_message(mansione_label, nome_display)
        start_markup = {"remove_keyboard": True}
        if role == ROLE_CAMPO:
            start_markup = build_caposquadra_persistent_keyboard()
        elif role == ROLE_MAGAZZINO and _is_mulettista_person(matched_cs, mansione_label):
            start_markup = build_mulettista_persistent_keyboard(azienda_id, user_id_str)
        elif role == ROLE_MAGAZZINO and _is_magazziniere_person(matched_cs, mansione_label):
            start_markup = build_magazziniere_persistent_keyboard()
        await send_telegram_message(bot_token, chat_id, welcome_msg, reply_markup=start_markup)
        return {"ok": True}

    # --- RIEPILOGO SU RICHIESTA TESTUALE (SOLO TITOLARE / SUPERVISORE; BLOCCO PER ALTRI RUOLI) ---
    if not voice_obj and is_supervisor_summary_request(text_content):
        if ROLE_TITOLARE in allowed_roles:
            parts = build_supervisor_four_part_summary(azienda_id, company_state)
            for p_msg in parts:
                await send_telegram_message(bot_token, chat_id, p_msg, reply_markup={"remove_keyboard": True})
            return {"ok": True}
        out_msg = build_out_of_scope_message(
            role,
            mansione_label,
            nome_ufficiale,
            lang_code=USER_LAST_LANG.get(user_id_str, "it"),
            requested_role=ROLE_TITOLARE,
        )
        await send_telegram_message(bot_token, chat_id, out_msg, reply_markup={"remove_keyboard": True})
        now_iso_blk = datetime.now().astimezone().isoformat(timespec="seconds")
        blk_feed = {
            "id": f"tg_{message.get('message_id', 0)}_{int(datetime.now().timestamp())}",
            "timestamp": now_iso_blk,
            "role": role,
            "sender": sender_name,
            "username": username,
            "type": "text",
            "text": text_content,
            "aiSummary": f"⛔ Messaggio fuori competenza ({get_channel_display_name(role)}): {text_content}",
            "intent": "fuori_competenza",
            "reply": out_msg,
            "campo": "",
            "prodotto": "",
            "quantita": "",
            "kg": 0,
        }
        company_state.setdefault("telegramFeed", []).insert(0, blk_feed)
        company_state["telegramFeed"] = company_state["telegramFeed"][:200]
        try:
            database.save_telegram_feed_message(blk_feed, azienda_id=azienda_id)
        except Exception as e:
            print(f"[DB] Errore salvataggio feed blocco nel DB: {e}")
        save_company_state_file(azienda_id, company_state)
        return {"ok": True}

    # --- FLUSSO GUIDATO "🗺️ Registra Carico" PER CAPOSQUADRA ---
    if ROLE_CAMPO in allowed_roles and not voice_obj and text_content:
        _cc_txt = text_content.strip()
        if _cc_txt == "🗺️ Registra Carico":
            _capo_fields = _get_assigned_harvesting_fields_for_capo(company_state, matched_cs)
            if not _capo_fields:
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    "⚠️ Al momento non hai campi in raccolta assegnati.\nChiedi alla direzione di assegnarti un campo attivo.",
                    reply_markup=build_caposquadra_persistent_keyboard(),
                )
                return {"ok": True}
            await send_telegram_message(bot_token, chat_id, "🗺️ Avvio registrazione carico...", reply_markup={"remove_keyboard": True})
            CAPOSQUADRA_LOAD_SESSIONS[user_id_str] = {
                "step": "field",
                "ts": datetime.now().timestamp(),
            }
            await send_telegram_message(
                bot_token,
                chat_id,
                "🗺️ <b>Registra Carico — Step 1/4</b>\n\nSeleziona il <b>campo</b> di provenienza:",
                reply_markup=_cc_step1_kb(_capo_fields),
            )
            return {"ok": True}

        _cc_sess = CAPOSQUADRA_LOAD_SESSIONS.get(user_id_str)
        if _cc_sess and (datetime.now().timestamp() - float(_cc_sess.get("ts") or 0)) < 600:
            if _cc_sess.get("step") == "qty":
                if not re.fullmatch(r"\d{1,5}", _cc_txt) or int(_cc_txt) <= 0:
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        "⚠️ Inserisci un <b>numero intero positivo</b> di contenitori (es. <code>120</code>):",
                        reply_markup=_cc_cancel_kb(),
                    )
                    return {"ok": True}
                _cc_sess["qty"] = int(_cc_txt)
                _cc_sess["step"] = "confirm"
                _cc_sess["ts"] = datetime.now().timestamp()
                _prod_cc_lbl = _cc_sess.get("prodotto") or ""
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    (
                        f"📋 <b>Riepilogo Carico — Step 4/4</b>\n\n"
                        f"🗺️ Campo: <b>{_cc_sess['campo']}</b>" + (f" ({_prod_cc_lbl})" if _prod_cc_lbl else "") + "\n"
                        f"📦 Contenitore: <b>{_cc_sess.get('contenitore', '')}</b>\n"
                        f"🔢 Quantità: <b>{_cc_sess['qty']}</b>\n\n"
                        f"Confermi la registrazione?"
                    ),
                    reply_markup=_cc_step4_kb(),
                )
                return {"ok": True}

    # --- FLUSSO GUIDATO "⚖️ Registra Pesata" SOLO PER MULETTISTA ---
    if ROLE_MAGAZZINO in allowed_roles and _is_mulettista_person(matched_cs, mansione_label) and not voice_obj and text_content:
        _mw_txt = text_content.strip()
        if _mw_txt == "🚜 Ordini da Movimentare":
            MULETTISTA_WEIGH_SESSIONS.pop(user_id_str, None)
            all_ords_mul = database.list_ordini_lavorazione(azienda_id, limit=100)
            to_move = [
                o for o in all_ords_mul
                if str(o.get("inviato_mulettista") or "").strip()
                and not str(o.get("consegnato_linea") or "").strip()
                and o.get("stato") == "IN_LAVORAZIONE"
            ]
            if not to_move:
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    "✅ Nessun ordine da movimentare al momento.",
                    reply_markup=build_mulettista_persistent_keyboard(azienda_id, user_id_str),
                )
                return {"ok": True}
            await send_telegram_message(bot_token, chat_id, "🚜 Apertura ordini da movimentare...", reply_markup={"remove_keyboard": True})
            lines_m = ["🚜 <b>Ordini da Movimentare</b>\n"]
            kb_m = []
            for o in to_move[:15]:
                o_num = _get_order_display_num(all_ords_mul, o["id_ordine"])
                ln_m = str(o.get("linea_assegnata") or "Linea").strip()
                ped_m = o.get("pedane_assegnate") or 0
                lines_m.append(
                    f"• <b>Ordine {o_num}</b> ({o.get('cliente_canale', '')})\n"
                    f"  Portare <b>{ped_m} pedane</b> di <b>{o.get('prodotto', '')}</b> → <b>{ln_m}</b>"
                )
                kb_m.append([{"text": f"🚚 Consegnata {o_num} → {ln_m}", "callback_data": f"mg_mul_delivered:{o['id_ordine']}"}])
            kb_m.append([{"text": "❌ Annulla", "callback_data": "mg_mul_list_cancel"}])
            await send_telegram_message(
                bot_token,
                chat_id,
                "\n".join(lines_m) + "\n\nTocca l'ordine quando lo hai consegnato alla linea:",
                reply_markup={"inline_keyboard": kb_m},
            )
            return {"ok": True}

        if _mw_txt == "⚖️ Registra Pesata":
            _h_fields = _get_harvesting_fields_for_weighing(company_state)
            if not _h_fields:
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    "⚠️ Al momento non ci sono campi in raccolta attivi.\nChiedi alla direzione di impostare il prodotto in raccolta su almeno un campo.",
                    reply_markup=build_mulettista_persistent_keyboard(),
                )
                return {"ok": True}
            MULETTISTA_WEIGH_SESSIONS[user_id_str] = {
                "step": "field",
                "ts": datetime.now().timestamp(),
            }
            await send_telegram_message(bot_token, chat_id, "⚖️ Avvio registrazione pesata...", reply_markup={"remove_keyboard": True})
            await send_telegram_message(
                bot_token,
                chat_id,
                "⚖️ <b>Registra Pesata — Step 1/5</b>\n\nSeleziona il <b>campo</b> di provenienza:",
                reply_markup=_mw_step1_kb(_h_fields),
            )
            return {"ok": True}

        _mw_sess = MULETTISTA_WEIGH_SESSIONS.get(user_id_str)
        if _mw_sess and (datetime.now().timestamp() - float(_mw_sess.get("ts") or 0)) < 600:
            if _mw_sess.get("step") == "cassette":
                if not re.fullmatch(r"\d{1,4}", _mw_txt) or int(_mw_txt) <= 0:
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        "⚠️ Inserisci un <b>numero intero positivo</b> di cassette (es. <code>48</code>):",
                        reply_markup=_mw_cancel_kb(),
                    )
                    return {"ok": True}
                _mw_sess["cassette"] = int(_mw_txt)
                _mw_sess["step"] = "peso"
                _mw_sess["ts"] = datetime.now().timestamp()
                if _mw_sess.get("msg_id"):
                    await edit_telegram_message_text(
                        bot_token,
                        chat_id,
                        _mw_sess["msg_id"],
                        f"⚖️ <b>Registra Pesata — Step 3/5</b>\n📦 Cassette inserite: <b>{_mw_sess['cassette']}</b>",
                        reply_markup={"inline_keyboard": []},
                    )
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    (
                        f"⚖️ <b>Registra Pesata — Step 4/5</b>\n"
                        f"🌱 Campo: <b>{_mw_sess['campo']}</b>\n"
                        f"🪵 Supporto: <b>1 Pedana ({_mw_sess['cassette']} cassette)</b>\n\n"
                        f"Scrivi il <b>peso lordo rilevato in quintali (q.li)</b> (es. <code>4,85</code>):"
                    ),
                    reply_markup=_mw_cancel_kb(),
                )
                return {"ok": True}

            if _mw_sess.get("step") == "peso":
                _p_norm = _mw_txt.replace(",", ".").replace("q.li", "").replace("qli", "").replace("q", "").strip()
                try:
                    _p_val = float(_p_norm)
                except Exception:
                    _p_val = -1.0
                if _p_val <= 0 or _p_val > 500:
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        "⚠️ Inserisci un <b>peso lordo valido in quintali (q.li)</b> (es. <code>4,85</code> oppure <code>7.20</code>):",
                        reply_markup=_mw_cancel_kb(),
                    )
                    return {"ok": True}
                _mw_sess["peso_qli"] = round(_p_val, 3)
                _mw_sess["step"] = "confirm"
                _mw_sess["ts"] = datetime.now().timestamp()
                _lordo_kg_p = round(_mw_sess["peso_qli"] * 100.0, 2)
                _prod_lbl = _mw_sess.get("prodotto") or get_crop_for_field(_mw_sess["campo"], company_state) or ""
                _tare_prev = resolve_magazzino_tare_breakdown(
                    {
                        "mezzo_trasporto": "Pedana" if _mw_sess.get("is_pedana") else "Bins",
                        "numero_mezzi": int(_mw_sess.get("num_supporti") or 1),
                        "unita": int(_mw_sess.get("cassette") or 1) if _mw_sess.get("is_pedana") else int(_mw_sess.get("num_supporti") or 1),
                        "contenitore": "casse" if _mw_sess.get("is_pedana") else "bins",
                        "peso_lordo_kg": _lordo_kg_p,
                    },
                    company_state,
                    prodotto_nome=_prod_lbl,
                )
                _t_tot_p = round(float(_tare_prev.get("tara_totale") or 0.0), 2)
                _netto_kg_p = round(float(_tare_prev.get("peso_netto_kg") if _tare_prev.get("peso_netto_kg") is not None else max(0.0, _lordo_kg_p - _t_tot_p)), 2)
                _lordo_str = f"{_mw_sess['peso_qli']:.3f}".replace(".", ",")
                _tara_str = f"{_t_tot_p:.1f}".replace(".", ",")
                _netto_str = f"{(_netto_kg_p / 100.0):.3f}".replace(".", ",")
                _cass_line = f"\n🧺 Cassette sulla pedana: <b>{_mw_sess['cassette']}</b>" if _mw_sess.get("is_pedana") else ""
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    (
                        f"📋 <b>Riepilogo Pesata — Step 5/5</b>\n\n"
                        f"🌱 Campo: <b>{_mw_sess['campo']}</b>" + (f" ({_prod_lbl})" if _prod_lbl else "") + "\n"
                        f"📦 Supporto: <b>{_mw_sess.get('supporto_label', '')}</b>"
                        f"{_cass_line}\n"
                        f"⚖️ Peso lordo: <b>{_lordo_str} Q.li</b>\n"
                        f"➖ Tara stimata: <b>{_tara_str} kg</b>\n"
                        f"✅ Peso netto: <b>{_netto_str} Q.li</b>\n\n"
                        f"Confermi la registrazione?"
                    ),
                    reply_markup=_mw_step5_kb(),
                )
                return {"ok": True}

    # --- FLUSSO GUIDATO MAGAZZINIERE ("📋 Lavorazioni Non Gestite" & "📊 Stato Avanzamento") ---
    if ROLE_MAGAZZINO in allowed_roles and _is_magazziniere_person(matched_cs, mansione_label) and not voice_obj and text_content:
        _mg_txt = text_content.strip()
        if _mg_txt == "📋 Lavorazioni Non Gestite":
            MAGAZZINIERE_FLOW_SESSIONS.pop(user_id_str, None)
            all_ords = database.list_ordini_lavorazione(azienda_id, limit=100)
            pending_ords = [
                o for o in all_ords
                if o.get("stato") == "DA_LAVORARE" and not str(o.get("linea_assegnata") or "").strip()
            ]
            if not pending_ords:
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    "✅ Nessuna lavorazione non gestita al momento.",
                    reply_markup=build_magazziniere_persistent_keyboard(),
                )
                return {"ok": True}
            lines_txt = ["📋 <b>Lavorazioni Non Gestite</b>\n"]
            kb_rows = []
            for o in pending_ords[:15]:
                o_num = _get_order_display_num(all_ords, o["id_ordine"])
                st_s = _get_warehouse_stock_summary(company_state, o.get("prodotto", ""), o.get("quantita", ""), all_ords)
                lines_txt.append(
                    f"• <b>Ordine {o_num}</b> — {o.get('cliente_canale', '')}\n"
                    f"  Prodotto: <b>{o.get('prodotto', '')}</b> ({o.get('quantita', '')})\n"
                    f"  Fabbisogno teorico: <b>{st_s['fabbisogno_pedane']} pedane</b> | Magazzino: <b>{st_s['pedane_disp']} pedane</b> ({st_s['qli_fmt']} Q.li)"
                )
                kb_rows.append([{"text": f"📦 Ordine {o_num} — {str(o.get('cliente_canale', ''))[:24]}", "callback_data": f"mg_ord:{o['id_ordine']}"}])
            kb_rows.append([{"text": "❌ Annulla", "callback_data": "mg_cancel"}])
            await send_telegram_message(
                bot_token,
                chat_id,
                "\n".join(lines_txt) + "\n\nSeleziona un ordine da gestire:",
                reply_markup={"inline_keyboard": kb_rows},
            )
            return {"ok": True}

        if _mg_txt == "📊 Stato Avanzamento":
            MAGAZZINIERE_FLOW_SESSIONS.pop(user_id_str, None)
            all_ords = database.list_ordini_lavorazione(azienda_id, limit=100)
            by_line = {}
            for o in all_ords:
                ln = str(o.get("linea_assegnata") or "").strip()
                if ln and o.get("stato") in ("IN_LAVORAZIONE", "PRONTO_PER_SPEDIZIONE"):
                    by_line.setdefault(ln, []).append(o)
            if not by_line:
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    "ℹ️ Nessuna lavorazione attiva sulle linee al momento.",
                    reply_markup=build_magazziniere_persistent_keyboard(),
                )
                return {"ok": True}
            lines_txt = ["📊 <b>Stato Avanzamento Linee Attive</b>\n"]
            kb_rows = []
            for ln in sorted(by_line.keys()):
                o = by_line[ln][0]
                fase = "🟡 In lavorazione" if o.get("stato") == "IN_LAVORAZIONE" else "🟢 Pronto per spedizione"
                lines_txt.append(
                    f"🏭 <b>{ln}</b> — {fase}\n"
                    f"  • Ordine: <b>{o['id_ordine']}</b> ({o.get('cliente_canale', '')})\n"
                    f"  • Prodotto: <b>{o.get('prodotto', '')}</b> • Pedane: <b>{o.get('pedane_assegnate') or 0}</b>"
                )
                kb_rows.append([{"text": f"🏭 {ln}", "callback_data": f"mg_stat_line:{ln[:40]}"}])
            kb_rows.append([{"text": "❌ Annulla", "callback_data": "mg_cancel"}])
            await send_telegram_message(
                bot_token,
                chat_id,
                "\n".join(lines_txt) + "\n\nSeleziona una linea per dettagli o aggiornamento:",
                reply_markup={"inline_keyboard": kb_rows},
            )
            return {"ok": True}

        _mg_sess = MAGAZZINIERE_FLOW_SESSIONS.get(user_id_str)
        if _mg_sess and _mg_sess.get("step") == "scarto":
            if (datetime.now().timestamp() - float(_mg_sess.get("ts") or 0)) > 600:
                MAGAZZINIERE_FLOW_SESSIONS.pop(user_id_str, None)
            else:
                raw_sc = _mg_txt.replace(",", ".").replace("kg", "").replace("KG", "").strip()
                try:
                    sc_val = float(raw_sc)
                    if sc_val < 0:
                        raise ValueError()
                except Exception:
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        "⚠️ Inserisci un <b>peso valido in kg</b> per lo scarto (es. <code>12</code>, <code>12,5</code> oppure <code>0</code>):",
                        reply_markup=_mg_cancel_kb(),
                    )
                    return {"ok": True}
                MAGAZZINIERE_FLOW_SESSIONS.pop(user_id_str, None)
                id_ord_sc = _mg_sess["id_ordine"]
                o_num_sc = _mg_sess.get("ord_num") or id_ord_sc
                ln_sc = _mg_sess.get("linea") or "Linea"
                sc_fmt = f"{sc_val:.1f}".replace(".", ",")
                nome_short_sc = _format_short_person_name(matched_cs.get("nome", sender_name))
                database.complete_ordine_lavorazione(azienda_id, id_ord_sc, pedane_o_lotto=str(_mg_sess.get("pedane") or ""), kg_scarto=sc_val)
                done_sc_msg = (
                    f"🟢 <b>ORDINE PRONTO PER SPEDIZIONE</b>\n\n"
                    f"• Linea: <b>{ln_sc}</b>\n"
                    f"• Ordine: <b>{o_num_sc}</b> — {_mg_sess.get('cliente', '')}\n"
                    f"• Prodotto: <b>{_mg_sess.get('prodotto', '')}</b>\n"
                    f"• Pedane: <b>{_mg_sess.get('pedane') or 0}</b>\n"
                    f"• Scarto lavorazione: <b>{sc_fmt} kg</b>"
                )
                if _mg_sess.get("msg_id"):
                    try:
                        await edit_telegram_message_text(bot_token, chat_id, _mg_sess["msg_id"], done_sc_msg, reply_markup={"inline_keyboard": []})
                    except Exception:
                        pass
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    done_sc_msg,
                    reply_markup=build_magazziniere_persistent_keyboard(),
                )
                notif_sc = (
                    f"🟢 <b>ORDINE PRONTO PER SPEDIZIONE ({ln_sc})</b>\n"
                    f"• Operatore: <b>{nome_short_sc}</b>\n"
                    f"• Ordine: <b>{o_num_sc}</b> — {_mg_sess.get('cliente', '')}\n"
                    f"• Prodotto: <b>{_mg_sess.get('prodotto', '')}</b> • Pedane: <b>{_mg_sess.get('pedane') or 0}</b> • Scarto: <b>{sc_fmt} kg</b>"
                )
                await notify_supervisors_realtime(company_state, bot_token, notif_sc, exclude_chat_id=user_id_str)
                for m_rec in _get_mulettista_chat_ids(company_state):
                    if m_rec["chat_id"] != user_id_str:
                        await send_telegram_message(
                            bot_token,
                            m_rec["chat_id"],
                            notif_sc,
                            reply_markup=build_mulettista_persistent_keyboard(azienda_id, m_rec["chat_id"]),
                        )
                return {"ok": True}

        if _mg_sess and _mg_sess.get("step") == "pedane":
            if (datetime.now().timestamp() - float(_mg_sess.get("ts") or 0)) > 600:
                MAGAZZINIERE_FLOW_SESSIONS.pop(user_id_str, None)
            else:
                m_ped = re.match(r"^\s*(\d+)\s*$", _mg_txt)
                if not m_ped or int(m_ped.group(1)) <= 0:
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        "⚠️ Inserisci un <b>numero intero valido di pedane</b> maggiore di 0 (es. <code>2</code>):",
                        reply_markup=_mg_cancel_kb(),
                    )
                    return {"ok": True}
                ped_val = int(m_ped.group(1))
                _mg_sess["pedane_scelte"] = ped_val
                _mg_sess["step"] = "confirm"
                _mg_sess["ts"] = datetime.now().timestamp()
                recap_txt = (
                    f"📋 <b>Riepilogo Assegnazione Lavorazione</b>\n\n"
                    f"• Ordine: <b>{_mg_sess['id_ordine']}</b> — {_mg_sess['cliente']}\n"
                    f"• Prodotto: <b>{_mg_sess['prodotto']}</b>\n"
                    f"• Pedane assegnate: <b>{ped_val}</b> (fabbisogno teorico: {_mg_sess['fabbisogno_pedane']})\n"
                    f"• Linea: <b>{_mg_sess['linea']}</b>\n\n"
                    f"Confermi l'assegnazione e l'invio al Mulettista?"
                )
                kb_confirm = {
                    "inline_keyboard": [
                        [
                            {"text": "✅ Conferma e Invia", "callback_data": "mg_confirm"},
                            {"text": "❌ Annulla", "callback_data": "mg_cancel"},
                        ]
                    ]
                }
                await send_telegram_message(bot_token, chat_id, recap_txt, reply_markup=kb_confirm)
                return {"ok": True}

    # --- GESTIONE RAPIDA MODIFICA / DELTA ULTIMO CARICO (+10, -5, =174 oppure numero secco dopo tasto ✏️ Modifica) ---
    if ROLE_CAMPO in allowed_roles and not voice_obj and text_content:
        pending_lot_id = PENDING_LOT_EDIT.get(user_id_str)
        m_delta = re.match(r"^\s*([+\-=])\s*(\d+)\b", text_content)
        m_plain_edit = re.match(r"^\s*(\d+)\s*$", text_content) if pending_lot_id else None
        if m_delta or m_plain_edit:
            lang_c = USER_LAST_LANG.get(user_id_str, "it")
            tr = get_i18n(lang_c)
            op_campo_hint = (matched_cs.get("campoAssegnato") or matched_cs.get("assegnazione") or "") if matched_cs else ""
            lot_obj = find_last_lot_for_operator(
                azienda_id,
                company_state,
                username,
                nome_ufficiale,
                lot_id_hint=pending_lot_id or "",
                today_only=not bool(pending_lot_id),
                campo_assegnato=op_campo_hint,
            )
            if not lot_obj:
                PENDING_LOT_EDIT.pop(user_id_str, None)
                await send_telegram_message(bot_token, chat_id, tr["no_last_lot"])
                return {"ok": True}
            if m_delta:
                sym, num_s = m_delta.group(1), int(m_delta.group(2))
                act = "add" if sym == "+" else ("subtract" if sym == "-" else "set")
                val_num = num_s
            else:
                act = "set"
                val_num = int(m_plain_edit.group(1))
            res_mod = apply_harvest_lot_modification(azienda_id, company_state, lot_obj, act, val_num)
            PENDING_LOT_EDIT.pop(user_id_str, None)
            cont_lbl = translate_container_label(res_mod["contenitore"], lang_c)
            daily_block = format_daily_totals_block(azienda_id, company_state, res_mod["campo"], res_mod["contenitore"], lang_c)
            if res_mod["action"] == "cancel":
                reply_mod = (
                    f"{tr['ok_cancelled']}\n"
                    f"{tr['cancelled_detail'].format(lot_id=res_mod['lot_id'], units=res_mod['old_units'], cont=cont_lbl, field=res_mod['campo'])}\n\n"
                    f"{daily_block}"
                )
                await send_telegram_message(bot_token, chat_id, reply_mod, reply_markup={"remove_keyboard": True})
            else:
                kg_fmt = f"{res_mod['new_kg']:.1f}".replace(".", ",") if lang_c == "it" else f"{res_mod['new_kg']:.1f}"
                reply_mod = (
                    f"{tr['ok_updated']}\n\n"
                    f"🔄 <b>{tr['before_after']}:</b> <s>{res_mod['old_units']}</s> → <b>{res_mod['new_units']} {cont_lbl}</b> (~{kg_fmt} kg)\n"
                    f"📍 <b>{tr['field']}:</b> <b>{res_mod['campo']}</b>\n\n"
                    f"{daily_block}"
                )
                await send_telegram_message(bot_token, chat_id, reply_mod, reply_markup=build_lot_action_keyboard(res_mod["lot_id"], lang_c))

            # Notifica in tempo reale ai Supervisori / Bot Titolare
            sup_daily = format_supervisor_daily_total(azienda_id, company_state, res_mod["campo"], res_mod["contenitore"])
            now_dt = datetime.now()
            _, c_icon_mod = resolve_field_crop_info(res_mod["campo"], company_state)
            if res_mod["action"] == "cancel":
                sup_mod_msg = (
                    f"🗑️ <b>CARICO ANNULLATO DAL CAMPO</b>\n"
                    f"• Data {now_dt.strftime('%d/%m/%Y')} alle ore {now_dt.strftime('%H:%M')}\n"
                    f"• {mansione_label} {nome_display} - <b>{res_mod['campo']}</b> • {c_icon_mod} <b>{res_mod['coltura']}</b>\n"
                    f"• Carico rimosso: <b>{res_mod['old_units']} {res_mod['contenitore']}</b>\n\n"
                    f"{sup_daily}"
                )
            else:
                kg_it = f"{res_mod['new_kg']:.1f}".replace(".", ",")
                sup_mod_msg = (
                    f"✏️ <b>CARICO MODIFICATO DAL CAMPO</b>\n"
                    f"• Data {now_dt.strftime('%d/%m/%Y')} alle ore {now_dt.strftime('%H:%M')}\n"
                    f"• {mansione_label} {nome_display} - <b>{res_mod['campo']}</b> • {c_icon_mod} <b>{res_mod['coltura']}</b>\n"
                    f"• Variazione: <s>{res_mod['old_units']}</s> → <b>{res_mod['new_units']} {res_mod['contenitore']}</b> (~{kg_it} kg)\n\n"
                    f"{sup_daily}"
                )
            await notify_supervisors_realtime(company_state, bot_token, sup_mod_msg, exclude_chat_id=user_id_str)
            return {"ok": True}
    
    audio_bytes = None
    audio_mime = "audio/ogg"

    # Gestione vocale Telegram (voice note OGG/Opus o file audio)
    if voice_obj:
        file_id = voice_obj.get("file_id")
        audio_mime = voice_obj.get("mime_type", "audio/ogg")
        audio_bytes = await download_telegram_voice_file(bot_token, file_id)

    # Riconoscimento rapido campo da tag (@campo1) o testo esplicito (es: "campo 2", "nel campo 2")
    detected_field = None
    if text_content:
        campo_match = re.search(r'(?:@campo|nel campo|su campo|al campo|campo)\s*(\d+)', text_content, re.IGNORECASE)
        if campo_match:
            c_num = campo_match.group(1)
            detected_field = f"Campo {c_num}"
            
            OPERATOR_FIELD_SELECTIONS[str(chat_id)] = {
                "campo": detected_field,
                "timestamp": datetime.now().isoformat()
            }

            # Verifica se il messaggio è SOLO la pressione del pulsante di selezione campo
            cleaned = re.sub(r'@campo\s*\d+', '', text_content, flags=re.IGNORECASE)
            cleaned = re.sub(r'campo\s*\d+', '', cleaned, flags=re.IGNORECASE)
            cleaned = re.sub(r'\([^)]*\)', '', cleaned)
            cleaned = re.sub(r'[^\w\s]', '', cleaned).strip()

            if not cleaned and not voice_obj:
                ack_msg = (
                    f"{greeting_header}\n\n"
                    f"✅ <b>{detected_field} selezionato!</b>\n\n"
                    f"🚚 <b>Carico Camion:</b>\n"
                    f"Ora invia una <b>nota vocale 🎙️</b> o scrivi il numero di casse caricate sul camion.\n"
                    f"<i>(Es: \"Caricate 120 casse sul camion\")</i>"
                )
                await send_telegram_message(bot_token, chat_id, ack_msg, reply_markup={"remove_keyboard": True})
                return {"ok": True}

    # Se il collaboratore ha un campo assegnato (ruolo Campo o Titolare con campo predefinito) e non è stato digitato un altro campo
    assigned_dest_raw = (matched_cs.get("campoAssegnato") or (matched_cs.get("assegnazione") if ROLE_CAMPO in allowed_roles and role == ROLE_CAMPO else "")) if matched_cs else ""
    assigned_fields_list = [f.strip() for f in str(assigned_dest_raw or "").split(",") if f.strip() and f.strip().lower() != "caposquadra"]
    assigned_dest = assigned_fields_list[0] if len(assigned_fields_list) == 1 else ""
    if not detected_field and matched_cs and assigned_dest and ROLE_CAMPO in allowed_roles:
        detected_field = assigned_dest
        assigned_crop = get_crop_for_field(detected_field, company_state)
        active_field_ctx = {
            "campo": detected_field,
            "coltura": assigned_crop,
            "caposquadra": nome_ufficiale,
            "mansione": mansione_label
        }
    elif not detected_field and len(assigned_fields_list) > 1 and ROLE_CAMPO in allowed_roles:
        # Caposquadra assegnato a più campi: passiamo la lista all'AI così capisce quale campo viene nominato
        active_field_ctx = {
            "campo": ", ".join(assigned_fields_list),
            "campi_assegnati": assigned_fields_list,
            "coltura": "",
            "caposquadra": nome_ufficiale,
            "mansione": mansione_label
        }
    else:
        active_field_ctx = OPERATOR_FIELD_SELECTIONS.get(str(chat_id)) if ROLE_CAMPO in allowed_roles else None
        if detected_field and ROLE_CAMPO in allowed_roles:
            assigned_crop = get_crop_for_field(detected_field, company_state)
            active_field_ctx = {
                "campo": detected_field,
                "coltura": assigned_crop,
                "caposquadra": nome_ufficiale,
                "mansione": mansione_label
            }
        elif active_field_ctx:
            active_field_ctx = {**active_field_ctx, "caposquadra": nome_ufficiale, "mansione": mansione_label}

    # Ultimo carico registrato OGGI da QUESTO operatore sul SUO campo (evita di toccare altri operatori/campi o giorni precedenti)
    pending_edit_lot_id = PENDING_LOT_EDIT.get(user_id_str)
    op_campo_for_ctx = (
        (active_field_ctx.get("campo") if active_field_ctx else "")
        or ((matched_cs.get("campoAssegnato") or matched_cs.get("assegnazione") or "") if matched_cs else "")
    )
    last_lot_for_ctx = find_last_lot_for_operator(
        azienda_id,
        company_state,
        username,
        nome_ufficiale,
        lot_id_hint=pending_edit_lot_id or "",
        today_only=not bool(pending_edit_lot_id),
        campo_assegnato=op_campo_for_ctx,
    ) if (ROLE_CAMPO in allowed_roles) else None

    # Flusso rapido Caposquadra con bottone singolo del contenitore + inserimento numero
    ai_result = None
    _pending_hf_fast = PENDING_HARVEST_FIELD.get(user_id_str)
    if (
        _pending_hf_fast
        and text_content
        and not audio_bytes
        and (datetime.now().timestamp() - float(_pending_hf_fast.get("ts") or 0)) < 300
    ):
        PENDING_HARVEST_FIELD.pop(user_id_str, None)
        _spoken_fast = text_content.strip()
        _m_num_fast = re.match(r"^\s*(\d+)\s*$", _spoken_fast)
        _m_campo_fast = re.search(r"\bcampo\s*(\d+)\b", _spoken_fast, re.IGNORECASE)
        if _m_num_fast:
            _chosen_fast = f"Campo {_m_num_fast.group(1)}"
        elif _m_campo_fast:
            _chosen_fast = f"Campo {_m_campo_fast.group(1)}"
        else:
            _chosen_fast = _spoken_fast
        if _chosen_fast:
            ai_result = {
                "intent": "raccolto",
                "target_role": ROLE_CAMPO,
                "language_code": _pending_hf_fast.get("lang_code") or "it",
                "transcription": _spoken_fast,
                "italian_summary": f"{_chosen_fast}: {_pending_hf_fast.get('unita')} {_pending_hf_fast.get('tipo_contenitore')}",
                "reply_to_user": "",
                "raccolto": {
                    "campo_nome": _chosen_fast,
                    "coltura_nome": _pending_hf_fast.get("coltura_nome") or "",
                    "unita_raccolte": int(_pending_hf_fast.get("unita") or 0),
                    "tipo_contenitore": _pending_hf_fast.get("tipo_contenitore") or "casse",
                    "kg_stimati": 0,
                },
            }
            text_content = f"{_chosen_fast} {_pending_hf_fast.get('unita')} {_pending_hf_fast.get('tipo_contenitore')}"

    if ai_result is None and role == ROLE_CAMPO and text_content and not audio_bytes:
        _txt_stripped = text_content.strip()
        _m_btn = re.match(r"^(?:(?:🗃️|🗃|📦|📥|🧺)\s*)?carica\s+(.+)$", _txt_stripped, re.IGNORECASE)
        if _m_btn:
            _c_icon, _c_name = _get_caposquadra_field_container(company_state, op_campo_for_ctx)
            CAMPO_QTY_SESSIONS[user_id_str] = {
                "campo": op_campo_for_ctx,
                "contenitore": _c_name,
                "ts": datetime.now().timestamp(),
            }
            _campo_lbl = op_campo_for_ctx or "Campo assegnato"
            _prompt_qty = (
                f"{_c_icon} <b>{_campo_lbl} — {_c_name}</b>\n\n"
                f"🚚 Quanti <b>{_c_name}</b> hai caricato sul camion?\n"
                f"<i>Scrivi solo il numero (es. 120):</i>"
            )
            await send_telegram_message(
                bot_token,
                chat_id,
                _prompt_qty,
                reply_markup=build_campo_container_keyboard(company_state, op_campo_for_ctx),
            )
            return {"ok": True}

        if re.fullmatch(r"\d{1,5}", _txt_stripped):
            _qty_int = int(_txt_stripped)
            if _qty_int > 0:
                _sess = CAMPO_QTY_SESSIONS.pop(user_id_str, None)
                _c_name = (_sess or {}).get("contenitore") or _get_caposquadra_field_container(company_state, op_campo_for_ctx)[1]
                _fb_num = extract_harvest_fallback(f"{_qty_int} {_c_name}", active_field_ctx, company_state)
                if _fb_num and _fb_num.get("intent") == "raccolto":
                    _fb_num["transcription"] = f"{_qty_int} {_c_name}"
                    ai_result = _fb_num

    # Invia a Gemini Flash multilingua (se non già risolto dal flusso rapido numerico)
    if ai_result is None:
        ai_result = await process_user_input(
            audio_bytes=audio_bytes,
            audio_mime=audio_mime,
            text_content=text_content if not audio_bytes else None,
            role=role,
            company_context=company_state,
            active_field_context=active_field_ctx,
            last_lot_context=last_lot_for_ctx,
            allowed_roles=allowed_roles,
        )

    # 1. Esegui l'azione sul database dell'azienda e costruisci la risposta NELLA LINGUA RICONOSCIUTA
    tb_config = company_state.get("telegramBots", {})
    now_iso = datetime.now().astimezone().isoformat(timespec="seconds")
    lot_code = None
    reply_markup_to_send = (
        build_campo_container_keyboard(company_state, op_campo_for_ctx)
        if role == ROLE_CAMPO
        else {"remove_keyboard": True}
    )
    ai_reply_raw = (ai_result.get("reply_to_user") or "").strip()
    lang_code = normalize_lang_code(
        ai_result.get("language_code"),
        ai_result.get("detected_language"),
        fallback=USER_LAST_LANG.get(user_id_str, "it"),
    )
    USER_LAST_LANG[user_id_str] = lang_code
    tr = get_i18n(lang_code)
    detected_lang = str(ai_result.get("detected_language") or "Italiano").strip().lower()
    is_non_italian = (lang_code != "it") or bool(detected_lang and not detected_lang.startswith("ital"))
    intent_ai = str(ai_result.get("intent") or "generico").strip().lower()

    # Controllo richiesta riepilogo da nota vocale o AI
    trasc_tit = " ".join([
        str(text_content or ""),
        str(ai_result.get("transcription") or ""),
        str(ai_result.get("italian_summary") or ""),
    ])
    if intent_ai == "riepilogo" or is_supervisor_summary_request(trasc_tit):
        if ROLE_TITOLARE in allowed_roles:
            parts = build_supervisor_four_part_summary(azienda_id, company_state)
            for p_msg in parts:
                await send_telegram_message(bot_token, chat_id, p_msg, reply_markup={"remove_keyboard": True})
            return {"ok": True}
        intent_ai = "fuori_competenza"
        ai_result["requested_role"] = ROLE_TITOLARE

    # Paracadute deterministico: richieste di preparazione da Titolare / Ragioniere / Commerciale -> nuovo ordine da preparare
    if role in (ROLE_TITOLARE, ROLE_COMMERCIALE) and intent_ai not in ("riepilogo", "errore"):
        spoken_ord = " ".join([
            str(text_content or ""),
            str(ai_result.get("transcription") or "") if voice_obj else "",
        ]).strip()
        fb_ord = extract_production_order_fallback(spoken_ord, company_state)
        ai_ord = ai_result.get("ordine") if isinstance(ai_result.get("ordine"), dict) else {}
        ai_has_rows = bool([r for r in (ai_ord.get("righe") or []) if isinstance(r, dict) and (r.get("coltura") or r.get("prodotto"))])
        if fb_ord and (intent_ai in ("generico", "chiacchiera", "controllo_giacenze", "lavorazione_ordine", "fuori_competenza", "analisi_direzionale") or (intent_ai == "nuovo_ordine" and not ai_has_rows)):
            if intent_ai == "nuovo_ordine" and ai_ord.get("cliente") and not fb_ord.get("cliente"):
                fb_ord["cliente"] = ai_ord.get("cliente")
            intent_ai = "nuovo_ordine"
            ai_result["intent"] = "nuovo_ordine"
            ai_result["target_role"] = ROLE_COMMERCIALE
            ai_result["ordine"] = fb_ord
            ai_reply_raw = ""

    # Recupero falso positivo Caposquadra: se l'AI blocca erroneamente con "peso_non_consentito"
    # ma il testo trascritto contiene solo contenitori ammessi (es. "250 cassette") e NESSUN peso
    if (
        role == ROLE_CAMPO
        and intent_ai == "fuori_competenza"
        and str(ai_result.get("reason_code") or "") == "peso_non_consentito"
    ):
        spoken_campo = " ".join([str(text_content or ""), str(ai_result.get("transcription") or "")]).strip()
        if (
            spoken_campo
            and not contains_weight_mention(spoken_campo)
            and not contains_non_harvest_order_intent(spoken_campo)
        ):
            fb_campo = extract_harvest_fallback(spoken_campo, active_field_ctx, company_state)
            if fb_campo and fb_campo.get("intent") == "raccolto":
                intent_ai = "raccolto"
                ai_result["intent"] = "raccolto"
                ai_result["reason_code"] = None
                ai_result["requested_role"] = None
                ai_result["raccolto"] = fb_campo.get("raccolto")
                ai_result["italian_summary"] = fb_campo.get("italian_summary") or ai_result.get("italian_summary")
                ai_reply_raw = fb_campo.get("reply_to_user") or ""

    # Guardrail deterministico Caposquadra: solo cassette, cartoni e cassoni (bins); mai pesi
    if (
        role == ROLE_CAMPO
        and ROLE_TITOLARE not in allowed_roles
        and ROLE_MAGAZZINO not in allowed_roles
        and intent_ai in ("raccolto", "modifica_ultimo_carico")
    ):
        user_spoken_text = " ".join([str(text_content or ""), str(ai_result.get("transcription") or "")]).strip()
        cont_chk = str(
            (ai_result.get("raccolto") or {}).get("tipo_contenitore")
            or (ai_result.get("modifica_carico") or {}).get("tipo_contenitore")
            or ""
        ).strip().lower()
        is_forbidden_unit = cont_chk in (
            "kg", "kilo", "kilos", "kili", "chili", "chilo",
            "chilogrammi", "chilogrammo", "kilogrammi", "kilograms",
            "peso", "quintali", "quintale", "q.li", "qli",
            "tonnellate", "tonnellata", "grammi", "grammo",
            "lb", "lbs", "libbre", "pedane", "pedana", "pallet",
        )
        if contains_weight_mention(user_spoken_text) or is_forbidden_unit:
            intent_ai = "fuori_competenza"
            ai_result["intent"] = "fuori_competenza"
            ai_result["requested_role"] = ROLE_MAGAZZINO
            ai_result["reason_code"] = "peso_non_consentito"
            ai_reply_raw = ""
        elif intent_ai == "raccolto" and contains_non_harvest_order_intent(user_spoken_text):
            intent_ai = "fuori_competenza"
            ai_result["intent"] = "fuori_competenza"
            ai_result["requested_role"] = ROLE_COMMERCIALE
            ai_reply_raw = ""

    # --- FILTRO MESSAGGI IN INGRESSO PER RUOLO AUTORIZZATO ---
    if role != ROLE_TITOLARE and intent_ai != "errore" and (
        intent_ai == "fuori_competenza" or intent_ai not in ROLE_ALLOWED_INTENTS.get(role, set())
    ):
        out_msg = build_out_of_scope_message(
            role,
            mansione_label,
            nome_ufficiale,
            lang_code=lang_code,
            requested_role=str(ai_result.get("requested_role") or ""),
            ai_reply=ai_reply_raw,
            reason_code=str(ai_result.get("reason_code") or ""),
        )
        await send_telegram_message(bot_token, chat_id, out_msg, reply_markup={"remove_keyboard": True})
        blocked_feed = {
            "id": f"tg_{message.get('message_id', 0)}_{int(datetime.now().timestamp())}",
            "timestamp": now_iso,
            "role": role,
            "sender": sender_name,
            "username": username,
            "type": "voice" if voice_obj else "text",
            "text": text_content if not voice_obj else (ai_result.get("transcription") or ai_result.get("italian_summary") or "🎙️ Nota Vocale Telegram"),
            "aiSummary": f"⛔ Non pertinente al ruolo ({get_channel_display_name(role)}): {ai_result.get('italian_summary') or text_content}",
            "intent": "fuori_competenza",
            "reply": out_msg,
            "campo": "",
            "prodotto": "",
            "quantita": "",
            "kg": 0,
        }
        company_state.setdefault("telegramFeed", []).insert(0, blocked_feed)
        company_state["telegramFeed"] = company_state["telegramFeed"][:200]
        try:
            database.save_telegram_feed_message(blocked_feed, azienda_id=azienda_id)
        except Exception as e:
            print(f"[DB] Errore salvataggio feed fuori_competenza nel DB: {e}")
        save_company_state_file(azienda_id, company_state)
        print(f"[TELEGRAM] Messaggio filtrato (fuori_competenza) per {nome_ufficiale} (ruolo={role}, intent={intent_ai})")
        return {"ok": True}

    # Fix lingua per messaggi brevi tipo "240 bins" (prestito linguistico inglese usato in italiano)
    if not voice_obj and text_content and re.match(
        r"^\s*\d+\s*(?:bins|bin|casse|cassette|cassa|cassetta|cassoni|cassone|platoncini|padelline|colli)\s*$",
        text_content.strip(),
        re.IGNORECASE,
    ):
        lang_code = "it"
        is_non_italian = False

    # Separazione netta Caposquadra (raccolto: SOLO contenitori, MAI peso) vs Mulettista (pesatura: SEMPRE peso)
    if intent_ai == "pesatura_stoccaggio" and (role in (ROLE_CAMPO, ROLE_TITOLARE) or ROLE_CAMPO in allowed_roles):
        p_chk = ai_result.get("pesatura") or {}
        try:
            peso_chk = float(p_chk.get("peso_lordo_kg") or 0)
        except Exception:
            peso_chk = 0.0
        spoken_chk = " ".join([str(text_content or ""), str(ai_result.get("transcription") or "")]).strip()
        if peso_chk <= 0 and not contains_weight_mention(spoken_chk):
            intent_ai = "raccolto"
            ai_result["intent"] = "raccolto"
            ai_result["target_role"] = ROLE_CAMPO
            if not ai_result.get("raccolto"):
                qty_chk = int(p_chk.get("unita") or p_chk.get("numero_mezzi") or 0)
                if qty_chk <= 0:
                    m_qty = re.search(r"\b(\d+)\b", spoken_chk)
                    qty_chk = int(m_qty.group(1)) if m_qty else 0
                cont_val = str(p_chk.get("contenitore") or p_chk.get("tipo_contenitore") or "").strip()
                if not cont_val and re.search(r"\bbins?\b", spoken_chk, re.IGNORECASE):
                    cont_val = "bins"
                ai_result["raccolto"] = {
                    "campo_nome": str(p_chk.get("campo_provenienza") or "").strip(),
                    "coltura_nome": str(p_chk.get("prodotto") or "").strip(),
                    "unita_raccolte": qty_chk,
                    "tipo_contenitore": cont_val or "casse",
                    "kg_stimati": 0,
                }

    # Se avevamo chiesto "A quale campo appartengono queste X casse/bins?",
    # la risposta (es. "1", "2", "Campo 2") completa subito il carico come Caposquadra (anche per Titolare in test!)
    _pending_hf = PENDING_HARVEST_FIELD.get(user_id_str)
    if _pending_hf and (datetime.now().timestamp() - float(_pending_hf.get("ts") or 0)) < 300:
        PENDING_HARVEST_FIELD.pop(user_id_str, None)
        _spoken_hf = str(text_content or ai_result.get("transcription") or "").strip()
        _m_num_only = re.match(r"^\s*(\d+)\s*$", _spoken_hf)
        _m_campo_num = re.search(r"\bcampo\s*(\d+)\b", _spoken_hf, re.IGNORECASE)
        if _m_num_only:
            _chosen_field = f"Campo {_m_num_only.group(1)}"
        elif _m_campo_num:
            _chosen_field = f"Campo {_m_campo_num.group(1)}"
        else:
            _chosen_field = _spoken_hf
        if _chosen_field:
            intent_ai = "raccolto"
            ai_result["intent"] = "raccolto"
            ai_result["target_role"] = ROLE_CAMPO
            lang_code = _pending_hf.get("lang_code") or lang_code
            ai_result["raccolto"] = {
                "campo_nome": _chosen_field,
                "coltura_nome": _pending_hf.get("coltura_nome") or "",
                "unita_raccolte": int(_pending_hf.get("unita") or 0),
                "tipo_contenitore": _pending_hf.get("tipo_contenitore") or "casse",
                "kg_stimati": 0,
            }
            text_content = f"{_chosen_field} {_pending_hf.get('unita')} {_pending_hf.get('tipo_contenitore')}"

    # Determina il reparto esecutivo (per il Titolare viene dedotto automaticamente dal messaggio!)
    if role == ROLE_TITOLARE:
        target_role_ai = str(ai_result.get("target_role") or "").strip().lower()
        if intent_ai in ("raccolto", "modifica_ultimo_carico", "problema_campo") or (target_role_ai == ROLE_CAMPO and ai_result.get("raccolto")):
            execution_role = ROLE_CAMPO
        elif intent_ai in ("pesatura_stoccaggio", "lavorazione_ordine", "richiesta_giacenza") or (target_role_ai == ROLE_MAGAZZINO and (ai_result.get("pesatura") or ai_result.get("lavorazione"))):
            execution_role = ROLE_MAGAZZINO
        elif intent_ai in ("nuovo_ordine", "controllo_giacenze") or (target_role_ai == ROLE_COMMERCIALE and ai_result.get("ordine")):
            execution_role = ROLE_COMMERCIALE
        else:
            execution_role = ROLE_TITOLARE
    elif role == ROLE_COMMERCIALE and intent_ai == "lavorazione_ordine":
        # Il Responsabile della Linea Produttiva aggiorna avvio / chiusura della preparazione
        execution_role = ROLE_MAGAZZINO
    else:
        execution_role = role

    reply_text = ai_reply_raw if (is_non_italian and ai_reply_raw) else f"{greeting_header}\n\n{ai_reply_raw or '✅ Comunicazione registrata.'}"
    feed_lav_override = None

    if execution_role == ROLE_CAMPO:
        # Se l'operatore aveva cliccato "Modifica ultimo carico" e manda un vocale con il nuovo numero, trattalo come modifica!
        if pending_edit_lot_id and intent_ai == "raccolto" and ai_result.get("raccolto"):
            intent_ai = "modifica_ultimo_carico"
            ai_result["modifica_carico"] = {
                "azione": "set",
                "valore": int(ai_result["raccolto"].get("unita_raccolte") or 0),
                "tipo_contenitore": ai_result["raccolto"].get("tipo_contenitore"),
            }

        if intent_ai == "modifica_ultimo_carico":
            mod_info = ai_result.get("modifica_carico") or {}
            action = str(mod_info.get("azione") or "set").strip().lower()
            if action not in ("set", "add", "subtract", "cancel"):
                action = "set"
            val_num = mod_info.get("valore")
            if val_num is None and ai_result.get("raccolto"):
                val_num = ai_result["raccolto"].get("unita_raccolte")

            target_lot = last_lot_for_ctx
            PENDING_LOT_EDIT.pop(user_id_str, None)
            # Se oggi non ci sono ancora carichi per questo operatore/campo ma ha dichiarato una quantità positiva, registralo come nuovo carico di oggi sul suo campo!
            if not target_lot and action != "cancel" and int(val_num or 0) > 0:
                intent_ai = "raccolto"
                r_prev = ai_result.get("raccolto") if isinstance(ai_result.get("raccolto"), dict) else {}
                ai_result["raccolto"] = {
                    "campo_nome": (active_field_ctx.get("campo") if active_field_ctx else None) or r_prev.get("campo_nome"),
                    "coltura_nome": (active_field_ctx.get("coltura") if active_field_ctx else None) or r_prev.get("coltura_nome"),
                    "unita_raccolte": int(val_num or 0),
                    "tipo_contenitore": mod_info.get("tipo_contenitore") or r_prev.get("tipo_contenitore") or "casse",
                    "kg_stimati": 0,
                }
            elif not target_lot:
                reply_text = ai_reply_raw if (is_non_italian and ai_reply_raw) else tr["no_last_lot"]
            elif not _is_lot_within_edit_window(target_lot):
                reply_text = _lot_edit_expired_msg(lang_code)
            else:
                res_mod = apply_harvest_lot_modification(
                    azienda_id,
                    company_state,
                    target_lot,
                    action=action,
                    value=int(val_num or 0),
                    new_container=mod_info.get("tipo_contenitore"),
                )
                lot_code = res_mod["lot_id"]
                cont_lbl = translate_container_label(res_mod["contenitore"], lang_code)
                daily_block = format_daily_totals_block(azienda_id, company_state, res_mod["campo"], res_mod["contenitore"], lang_code)
                if res_mod["action"] == "cancel":
                    reply_text = (
                        f"{tr['ok_cancelled']}\n"
                        + (f"{ai_reply_raw}\n" if ai_reply_raw else "")
                        + f"{tr['cancelled_detail'].format(lot_id=res_mod['lot_id'], units=res_mod['old_units'], cont=cont_lbl, field=res_mod['campo'])}\n\n"
                        + f"{daily_block}"
                    )
                else:
                    kg_fmt = f"{res_mod['new_kg']:.1f}".replace(".", ",") if lang_code == "it" else f"{res_mod['new_kg']:.1f}"
                    reply_text = (
                        f"{tr['ok_updated']}\n"
                        + (f"💬 {ai_reply_raw}\n\n" if ai_reply_raw else "\n")
                        + f"🔄 <b>{tr['before_after']}:</b> <s>{res_mod['old_units']}</s> → <b>{res_mod['new_units']} {cont_lbl}</b> (~{kg_fmt} kg)\n"
                        + f"📍 <b>{tr['field']}:</b> <b>{res_mod['campo']}</b>\n\n"
                        + f"{daily_block}"
                    )
                    reply_markup_to_send = build_lot_action_keyboard(res_mod["lot_id"], lang_code)

                # Notifica in tempo reale al Bot Titolare / Supervisori
                sup_daily = format_supervisor_daily_total(azienda_id, company_state, res_mod["campo"], res_mod["contenitore"])
                now_dt = datetime.now()
                _, c_icon_mod = resolve_field_crop_info(res_mod["campo"], company_state)
                if res_mod["action"] == "cancel":
                    sup_msg = (
                        f"🗑️ <b>CARICO ANNULLATO DAL CAMPO</b>\n"
                        f"• Data {now_dt.strftime('%d/%m/%Y')} alle ore {now_dt.strftime('%H:%M')}\n"
                        f"• {mansione_label} {nome_display} - <b>{res_mod['campo']}</b> • {c_icon_mod} <b>{res_mod['coltura']}</b>\n"
                        f"• Carico rimosso: <b>{res_mod['old_units']} {res_mod['contenitore']}</b>\n\n"
                        f"{sup_daily}"
                    )
                else:
                    kg_it = f"{res_mod['new_kg']:.1f}".replace(".", ",")
                    sup_msg = (
                        f"✏️ <b>CARICO MODIFICATO DAL CAMPO</b>\n"
                        f"• Data {now_dt.strftime('%d/%m/%Y')} alle ore {now_dt.strftime('%H:%M')}\n"
                        f"• {mansione_label} {nome_display} - <b>{res_mod['campo']}</b> • {c_icon_mod} <b>{res_mod['coltura']}</b>\n"
                        f"• Variazione: <s>{res_mod['old_units']}</s> → <b>{res_mod['new_units']} {res_mod['contenitore']}</b> (~{kg_it} kg)\n\n"
                        f"{sup_daily}"
                    )
                await notify_supervisors_realtime(company_state, bot_token, sup_msg, exclude_chat_id=user_id_str)

        if intent_ai == "raccolto" and ai_result.get("raccolto"):
            r_info = ai_result["raccolto"]
            lot_code = f"car_{datetime.now().strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}"

            # Controlla se il caposquadra ha ESPLICITAMENTE nominato un contenitore quando il campo ne ha più di uno
            _raw_spoken = (text_content or ai_result.get("transcription") or ai_result.get("italian_summary") or "").lower()
            _explicit_cont_mentioned = bool(
                re.search(r"\b(cassa|casse|cassetta|cassette|bins?|casson[ei]|cst|platoncin[oi]|padellin[ae]|carton[ei]|colli?)\b", _raw_spoken)
            )
            if execution_role == ROLE_CAMPO and not _explicit_cont_mentioned:
                _cfg_conts = _get_configured_containers_for_fields(company_state, assigned_fields_list)
                if len(_cfg_conts) > 1:
                    _u_tmp_c = int(r_info.get("unita_raccolte") or 0)
                    PENDING_HARVEST_CONTAINER[user_id_str] = {
                        "unita": _u_tmp_c,
                        "containers": _cfg_conts,
                        "assigned_fields": assigned_fields_list,
                        "coltura_nome": r_info.get("coltura_nome") or "",
                        "lang_code": lang_code,
                        "ts": datetime.now().timestamp(),
                    }
                    _cancel_btn_hc = {"en": "🗑️ Cancel load", "ro": "🗑️ Anulează", "es": "🗑️ Anular carga", "fr": "🗑️ Annuler", "ar": "🗑️ إلغاء الحمولة"}.get(lang_code, "🗑️ Annulla carico")
                    _hc_rows = [[{"text": f"📦 {c}", "callback_data": f"sel_hcont:{idx}"}] for idx, c in enumerate(_cfg_conts)]
                    _hc_rows.append([{"text": _cancel_btn_hc, "callback_data": "cancel_pending_harvest"}])
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        f"📦 Quale contenitore hai utilizzato per questi <b>{_u_tmp_c}</b>?",
                        reply_markup={"inline_keyboard": _hc_rows},
                    )
                    return {"ok": True}

            # Controlla se il caposquadra ha ESPLICITAMENTE nominato un campo nel testo/vocale
            _explicit_field_mentioned = bool(
                re.search(r"\b(campo|campi|field|serra|tunnel|appezzamento|câmp|champ|حقل)\b", _raw_spoken)
                or any(f.lower() in _raw_spoken for f in assigned_fields_list)
            )
            if execution_role == ROLE_CAMPO and not _explicit_field_mentioned:
                _u_tmp = int(r_info.get("unita_raccolte") or 0)
                _c_tmp = translate_container_label(r_info.get("tipo_contenitore") or "casse", lang_code)
                _fld_hint = ", ".join(assigned_fields_list) if assigned_fields_list else "—"
                _ask_field_map = {
                    "en": f"📍 Which field are these <b>{_u_tmp} {_c_tmp}</b> from?\nPlease reply with the field name (e.g. <b>{_fld_hint}</b>).",
                    "ro": f"📍 Pentru ce câmp sunt aceste <b>{_u_tmp} {_c_tmp}</b>?\nTe rog indică câmpul (ex. <b>{_fld_hint}</b>).",
                    "es": f"📍 ¿De qué campo son estas <b>{_u_tmp} {_c_tmp}</b>?\nIndica el campo (ej. <b>{_fld_hint}</b>).",
                    "fr": f"📍 De quel champ proviennent ces <b>{_u_tmp} {_c_tmp}</b> ?\nMerci d'indiquer le champ (ex. <b>{_fld_hint}</b>).",
                    "ar": f"📍 لأي حقل تتبع هذه <b>{_u_tmp} {_c_tmp}</b>؟\nيرجى ذكر اسم الحقل (مثال: <b>{_fld_hint}</b>).",
                }
                PENDING_HARVEST_FIELD[user_id_str] = {
                    "unita": _u_tmp,
                    "tipo_contenitore": r_info.get("tipo_contenitore") or "casse",
                    "coltura_nome": r_info.get("coltura_nome") or "",
                    "lang_code": lang_code,
                    "ts": datetime.now().timestamp(),
                }
                _cancel_btn_lbl = {"en": "🗑️ Cancel load", "ro": "🗑️ Anulează", "es": "🗑️ Anular carga", "fr": "🗑️ Annuler", "ar": "🗑️ إلغاء الحمولة"}.get(lang_code, "🗑️ Annulla carico")
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    _ask_field_map.get(lang_code, f"📍 A quale campo appartengono queste <b>{_u_tmp} {_c_tmp}</b>?\nSpecifica il campo (es. <b>{_fld_hint}</b>)."),
                    reply_markup={"inline_keyboard": [[{"text": _cancel_btn_lbl, "callback_data": "cancel_pending_harvest"}]]},
                )
                return {"ok": True}

            c_nome = r_info.get("campo_nome")
            if len(assigned_fields_list) > 1:
                # Verifica se il campo indicato dall'AI corrisponde a uno dei campi assegnati
                ai_c_low = str(c_nome or "").strip().lower()
                matched_assigned = next(
                    (f for f in assigned_fields_list if f.lower() == ai_c_low or ai_c_low in f.lower() or f.lower() in ai_c_low),
                    None
                ) if ai_c_low and "," not in ai_c_low else None
                if matched_assigned:
                    c_nome = matched_assigned
                else:
                    ask_map = {
                        "en": f"📍 Which field are these containers from? Please specify: <b>{', '.join(assigned_fields_list)}</b>.",
                        "ro": f"📍 Din ce câmp provin? Te rog specifică: <b>{', '.join(assigned_fields_list)}</b>.",
                        "es": f"📍 ¿De qué campo son? Por favor indica: <b>{', '.join(assigned_fields_list)}</b>.",
                        "fr": f"📍 De quel champ proviennent-ils ? Merci de préciser : <b>{', '.join(assigned_fields_list)}</b>.",
                        "ar": f"📍 من أي حقل هذه الصناديق؟ يرجى تحديد الحقل: <b>{', '.join(assigned_fields_list)}</b>.",
                    }
                    ask_msg = ask_map.get(
                        lang_code,
                        f"📍 Da quale campo provengono questi contenitori? Specifica il campo: <b>{', '.join(assigned_fields_list)}</b>."
                    )
                    await send_telegram_message(bot_token, chat_id, ask_msg)
                    return {"ok": True}
            elif not c_nome and active_field_ctx:
                c_nome = active_field_ctx.get("campo", c_nome)
            c_nome = normalize_field_name(c_nome, company_state)

            # Guard 1: il Caposquadra può registrare SOLO sui propri campi assegnati (mai sovrascrivere Campo 1 con Campo 2!)
            if execution_role == ROLE_CAMPO and (role == ROLE_CAMPO or assigned_fields_list):
                if not assigned_fields_list:
                    _no_fld_map = {
                        "en": "⛔ You currently have no assigned fields. Contact management.",
                        "ro": "⛔ Momentan nu ai niciun câmp alocat. Contactează conducerea.",
                        "es": "⛔ Actualmente no tienes ningún campo asignado. Contacta con la dirección.",
                        "fr": "⛔ Vous n'avez actuellement aucun champ assigné. Contactez la direction.",
                        "ar": "⛔ ليس لديك حالياً أي حقل مخصص. تواصل مع الإدارة.",
                    }
                    await send_telegram_message(bot_token, chat_id, _no_fld_map.get(lang_code, "⛔ Al momento non hai nessun campo assegnato. Contatta la direzione."))
                    return {"ok": True}
                _allowed_low = {f.lower() for f in assigned_fields_list}
                if str(c_nome or "").strip().lower() not in _allowed_low:
                    _u_tmp2 = int(r_info.get("unita_raccolte") or 0)
                    _c_tmp2 = translate_container_label(r_info.get("tipo_contenitore") or "casse", lang_code)
                    _fld_hint2 = ", ".join(assigned_fields_list)
                    PENDING_HARVEST_FIELD[user_id_str] = {
                        "unita": _u_tmp2,
                        "tipo_contenitore": r_info.get("tipo_contenitore") or "casse",
                        "coltura_nome": r_info.get("coltura_nome") or "",
                        "lang_code": lang_code,
                        "ts": datetime.now().timestamp(),
                    }
                    _wrong_fld_map = {
                        "en": f"⛔ You are not assigned to <b>{c_nome}</b>.\n📍 Which field do you want to assign these <b>{_u_tmp2} {_c_tmp2}</b> to? (e.g. <b>{_fld_hint2}</b>)",
                        "ro": f"⛔ Nu ești alocat pe <b>{c_nome}</b>.\n📍 Cărui câmp vrei să atribui aceste <b>{_u_tmp2} {_c_tmp2}</b>? (ex. <b>{_fld_hint2}</b>)",
                        "es": f"⛔ No estás asignado a <b>{c_nome}</b>.\n📍 ¿A qué campo quieres asignar estas <b>{_u_tmp2} {_c_tmp2}</b>? (ej. <b>{_fld_hint2}</b>)",
                        "fr": f"⛔ Vous n'êtes pas assigné à <b>{c_nome}</b>.\n📍 À quel champ voulez-vous attribuer ces <b>{_u_tmp2} {_c_tmp2}</b> ? (ex. <b>{_fld_hint2}</b>)",
                        "ar": f"⛔ أنت غير مخصص لـ <b>{c_nome}</b>.\n📍 لأي حقل تريد تخصيص هذه <b>{_u_tmp2} {_c_tmp2}</b>؟ (مثال: <b>{_fld_hint2}</b>)",
                    }
                    _cancel_btn_lbl2 = {"en": "🗑️ Cancel load", "ro": "🗑️ Anulează", "es": "🗑️ Anular carga", "fr": "🗑️ Annuler", "ar": "🗑️ إلغاء الحمولة"}.get(lang_code, "🗑️ Annulla carico")
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        _wrong_fld_map.get(lang_code, f"⛔ Non sei assegnato a <b>{c_nome}</b>.\n📍 A quale campo vuoi assegnare queste <b>{_u_tmp2} {_c_tmp2}</b>? (es. <b>{_fld_hint2}</b>)"),
                        reply_markup={"inline_keyboard": [[{"text": _cancel_btn_lbl2, "callback_data": "cancel_pending_harvest"}]]},
                    )
                    return {"ok": True}

            # Guard 2: il campo deve avere un prodotto attualmente in raccolta (raccoltoDestinato)
            _ff_list = company_state.get("farmFields") or []
            _ff_match = next(
                (f for f in _ff_list if isinstance(f, dict) and str(f.get("name") or "").strip().lower() == str(c_nome or "").strip().lower()),
                None
            )
            if _ff_match is not None and not str(_ff_match.get("raccoltoDestinato") or "").strip():
                _u_tmp3 = int(r_info.get("unita_raccolte") or 0)
                _c_tmp3 = translate_container_label(r_info.get("tipo_contenitore") or "casse", lang_code)
                _fld_hint3 = ", ".join(assigned_fields_list) if assigned_fields_list else "Campo 2"
                PENDING_HARVEST_FIELD[user_id_str] = {
                    "unita": _u_tmp3,
                    "tipo_contenitore": r_info.get("tipo_contenitore") or "casse",
                    "coltura_nome": r_info.get("coltura_nome") or "",
                    "lang_code": lang_code,
                    "ts": datetime.now().timestamp(),
                }
                _not_harv_map = {
                    "en": f"⛔ <b>{c_nome}</b> is not currently in harvest (no product assigned).\n📍 Which field do you want to assign these <b>{_u_tmp3} {_c_tmp3}</b> to? (e.g. <b>{_fld_hint3}</b>)",
                    "ro": f"⛔ <b>{c_nome}</b> nu este în recoltare momentan (niciun produs alocat).\n📍 Cărui câmp vrei să atribui aceste <b>{_u_tmp3} {_c_tmp3}</b>? (ex. <b>{_fld_hint3}</b>)",
                    "es": f"⛔ <b>{c_nome}</b> no está actualmente en cosecha (sin producto asignado).\n📍 ¿A qué campo quieres asignar estas <b>{_u_tmp3} {_c_tmp3}</b>? (ej. <b>{_fld_hint3}</b>)",
                    "fr": f"⛔ <b>{c_nome}</b> n'est pas en récolte actuellement (aucun produit assigné).\n📍 À quel champ voulez-vous attribuer ces <b>{_u_tmp3} {_c_tmp3}</b> ? (ex. <b>{_fld_hint3}</b>)",
                    "ar": f"⛔ <b>{c_nome}</b> ليس في موسم الحصاد حالياً (لا يوجد منتج مخصص).\n📍 لأي حقل تريد تخصيص هذه <b>{_u_tmp3} {_c_tmp3}</b>؟ (مثال: <b>{_fld_hint3}</b>)",
                }
                _cancel_btn_lbl3 = {"en": "🗑️ Cancel load", "ro": "🗑️ Anulează", "es": "🗑️ Anular carga", "fr": "🗑️ Annuler", "ar": "🗑️ إلغاء الحمولة"}.get(lang_code, "🗑️ Annulla carico")
                await send_telegram_message(
                    bot_token,
                    chat_id,
                    _not_harv_map.get(lang_code, f"⛔ <b>{c_nome}</b> non è attualmente in raccolta (nessun prodotto assegnato).\n📍 A quale campo vuoi assegnare queste <b>{_u_tmp3} {_c_tmp3}</b>? (es. <b>{_fld_hint3}</b>)"),
                    reply_markup={"inline_keyboard": [[{"text": _cancel_btn_lbl3, "callback_data": "cancel_pending_harvest"}]]},
                )
                return {"ok": True}
            
            colt_nome = r_info.get("coltura_nome")
            if not colt_nome or str(colt_nome).lower() in ["fragole", "coltura", "none", "null"]:
                colt_nome = get_crop_for_field(c_nome, company_state)
            _, c_icon = resolve_field_crop_info(c_nome, company_state)

            unita_val = int(r_info.get("unita_raccolte") or 0)
            cont_val = r_info.get("tipo_contenitore") or "casse"
            unit_w = get_container_weight_for_crop(colt_nome, company_state)
            # Tara contenitore raccolta da magazzinoSetup.tareRighe (snapshot al momento della registrazione)
            tara_cont_unit_kg = 0.0
            mag_setup_r = company_state.get("magazzinoSetup") if isinstance(company_state.get("magazzinoSetup"), dict) else {}
            tare_righe_r = mag_setup_r.get("tareRighe") or []
            colt_low_r = str(colt_nome or "").strip().lower()
            if tare_righe_r and colt_low_r:
                tr_match = next(
                    (r for r in tare_righe_r if isinstance(r, dict) and str(r.get("prodotto") or "").strip().lower() == colt_low_r),
                    None
                )
                if tr_match and tr_match.get("taraContenitoreKg") is not None:
                    tara_cont_unit_kg = float(tr_match.get("taraContenitoreKg") or 0.0)

            if unit_w and float(unit_w) > 0:
                net_unit_w = max(0.0, float(unit_w) - tara_cont_unit_kg)
                kg_val = round(unita_val * net_unit_w, 1)
            else:
                kg_val = float(r_info.get("kg_stimati") or 0)

            nuovo_lotto = {
                "id": lot_code,
                "timestamp": now_iso,
                "campo": c_nome,
                "coltura": colt_nome,
                "unita": unita_val,
                "contenitore": cont_val,
                "pesoLordoUnitKg": float(unit_w) if unit_w else 0.0,
                "taraContenitoreUnitKg": tara_cont_unit_kg,
                "kgStimati": kg_val,
                "snapshotLocked": True,
                "stato": "In Viaggio Verso Magazzino",
                "linguaRilevata": ai_result.get("detected_language", "Italiano"),
                "operaio": sender_name,
                "username": username,
                "tipoCanale": "voice" if voice_obj else "text",
                "testoTrascritto": text_content if not voice_obj else (ai_result.get("transcription") or ai_result.get("italian_summary") or "Nota vocale Telegram"),
                "note": ai_result.get("italian_summary", "")
            }
            if "lottiRaccolto" not in company_state or not isinstance(company_state["lottiRaccolto"], list):
                company_state["lottiRaccolto"] = []
            company_state["lottiRaccolto"].insert(0, nuovo_lotto)

            # SALVATAGGIO PERSISTENTE NEL DATABASE
            try:
                database.save_harvest_lot(nuovo_lotto, azienda_id=azienda_id)
            except Exception as e:
                print(f"[DB] Errore salvataggio lotto nel DB: {e}")

            cont_lbl = translate_container_label(cont_val, lang_code)
            reply_text = (
                f"{tr['ok_load']}\n"
                f"📦 <b>{unita_val} {cont_lbl}</b> — {c_icon} <b>{colt_nome}</b>\n"
                f"📍 <b>{tr['field']}:</b> <b>{c_nome}</b>"
            )
            reply_markup_to_send = build_lot_action_keyboard(lot_code, lang_code)

            # Aggiorna dettagli per il feed
            ai_result["raccolto"]["campo_nome"] = c_nome
            ai_result["raccolto"]["coltura_nome"] = colt_nome
            ai_result["raccolto"]["kg_stimati"] = kg_val

            # Notifica in tempo reale al Bot Titolare / Supervisori (formato pulito richiesto)
            now_dt = datetime.now()
            data_str = now_dt.strftime("%d/%m/%Y")
            ora_str = now_dt.strftime("%H:%M")
            kg_it = f"{kg_val:.1f}".replace(".", ",")
            sup_daily = format_supervisor_daily_total(azienda_id, company_state, c_nome, cont_val)
            notif_titolare = (
                f"🌱 <b>NUOVO CARICO PARZIALE REGISTRATO</b>\n"
                f"• Data {data_str} alle ore {ora_str}\n"
                f"• {mansione_label} {nome_display} - <b>{c_nome}</b> • {c_icon} <b>{colt_nome}</b>\n"
                f"• Quantità: <b>{unita_val} {cont_val}</b> (~{kg_it} kg)\n\n"
                f"{sup_daily}"
            )
            await notify_supervisors_realtime(company_state, bot_token, notif_titolare, exclude_chat_id=user_id_str)

        elif intent_ai == "problema_campo":
            prob = ai_result.get("problema_campo", {})
            c_prob = active_field_ctx.get("campo") if active_field_ctx else (assigned_dest or "Campo aziendale")
            desc_prob = prob.get("descrizione") or ai_result.get("italian_summary") or text_content
            reply_text = (
                f"{greeting_header}\n\n"
                f"⚠️ <b>Segnalazione registrata:</b> {desc_prob}\n"
                f"📍 <b>Campo:</b> <b>{c_prob}</b>\n"
                f"🔔 Il titolare è stato avvisato."
            )
            if is_non_italian and ai_reply_raw:
                reply_text += f"\n\n💬 {ai_reply_raw}"

            # Alert urgente a TUTTI i Supervisori / Bot Titolare!
            alert_msg = (
                f"⚠️ <b>SEGNALAZIONE GUASTO / PROBLEMA DAL CAMPO</b>\n"
                f"• <b>Segnalato da:</b> {mansione_label} {nome_display}\n"
                f"• <b>Campo:</b> <b>{c_prob}</b>\n"
                f"• <b>Descrizione:</b> {desc_prob}\n"
                f"• <b>Urgenza:</b> {prob.get('urgenza', 'alta').upper()}\n"
                f"• <b>Lingua operatore:</b> {ai_result.get('detected_language')}"
            )
            await notify_supervisors_realtime(company_state, bot_token, alert_msg, exclude_chat_id=user_id_str)

    elif execution_role == ROLE_MAGAZZINO:
        if intent_ai == "pesatura_stoccaggio" and ai_result.get("pesatura"):
            p_info = dict(ai_result["pesatura"])
            lotti = company_state.get("lottiRaccolto", [])
            campo_prov_raw = p_info.get("campo_provenienza") or (lotti[0].get("campo") if lotti else "")
            campo_prov = normalize_field_name(campo_prov_raw, company_state) if campo_prov_raw else "Magazzino"
            prodotto_pesato = p_info.get("prodotto") or (get_crop_for_field(campo_prov, company_state) if campo_prov_raw else "")
            dest_stocc = p_info.get("destinazione_stoccaggio") or "Cella Frigorifera"

            # Regole bilancia Mulettista:
            # - Pedane: 1 pedana per volta
            # - Bins: fino a 3 bins insieme
            _raw_cont = str(p_info.get("contenitore") or p_info.get("tipo_contenitore") or "").lower()
            _raw_mezzo = str(p_info.get("mezzo_trasporto") or "").lower()
            _is_bins = ("bin" in _raw_cont) or ("bin" in _raw_mezzo) or ("casson" in _raw_cont) or ("casson" in _raw_mezzo)
            if _is_bins:
                _n_bins = int(p_info.get("unita") or p_info.get("numero_mezzi") or 1)
                if _n_bins > 3:
                    _err_bins_map = {
                        "en": "⚠️ You can weigh at most <b>3 bins</b> together on the scale. Please send a new weighing (1 to 3 bins).",
                        "ro": "⚠️ Poți cântări maximum <b>3 bins</b> împreună pe cântar. Trimite o nouă cântărire (1–3 bins).",
                        "es": "⚠️ Puedes pesar como máximo <b>3 bins</b> juntos en la báscula. Envía un nuevo pesaje (1 a 3 bins).",
                        "fr": "⚠️ Vous pouvez peser au maximum <b>3 bins</b> ensemble sur la balance. Envoyez une nouvelle pesée (1 à 3 bins).",
                        "ar": "⚠️ يمكنك وزن <b>3 صناديق كبيرة (bins)</b> كحد أقصى معاً على الميزان. أرسل وزنة جديدة (من 1 إلى 3).",
                    }
                    await send_telegram_message(
                        bot_token,
                        chat_id,
                        _err_bins_map.get(lang_code, "⚠️ Sulla bilancia puoi pesare al massimo <b>3 bins</b> insieme. Invia una nuova pesata (da 1 a 3 bins).")
                    )
                    return {"ok": True}
            else:
                # Pedane pesate 1 per volta
                p_info["numero_mezzi"] = 1

            tare_res = resolve_magazzino_tare_breakdown(p_info, company_state, prodotto_pesato)
            p_lordo = tare_res["peso_lordo_kg"]
            p_tara_mezzo = tare_res["tara_mezzo_kg"]
            p_tara_imballi = tare_res["tara_imballi_kg"]
            p_tara = tare_res["tara_kg"]
            p_netto = tare_res["peso_netto_kg"]
            mezzo_tr = tare_res["mezzo_trasporto"]
            num_mezzi = tare_res["numero_mezzi"]
            unita_pes = tare_res["unita"]
            cont_pes = tare_res["contenitore"] or ""

            if lotti and campo_prov_raw:
                lotto_target = next((l for l in lotti if str(l.get("campo") or "").lower() == campo_prov.lower()), lotti[0])
                lotto_target["pesoLordo"] = p_lordo
                lotto_target["taraMezzo"] = p_tara_mezzo
                lotto_target["taraImballi"] = p_tara_imballi
                lotto_target["tara"] = p_tara
                lotto_target["mezzoTrasporto"] = mezzo_tr
                lotto_target["pesoNettoReale"] = p_netto
                lotto_target["cellaStoccaggio"] = dest_stocc
                lotto_target["stato"] = "Pesato in Magazzino"

            pesata_rec = {
                "id": f"pes_{datetime.now().strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}",
                "timestamp": now_iso,
                "operatore": f"{nome_ufficiale} ({mansione_label})",
                "username": username,
                "campo": campo_prov,
                "prodotto": prodotto_pesato or "Merce",
                "mezzoTrasporto": mezzo_tr,
                "numeroMezzi": num_mezzi,
                "unita": unita_pes,
                "contenitore": cont_pes,
                "pesoLordo": p_lordo,
                "taraMezzo": p_tara_mezzo,
                "taraImballi": p_tara_imballi,
                "tara": p_tara,
                "pesoNetto": p_netto,
                "snapshotLocked": True,
                "cellaStoccaggio": dest_stocc,
                "tipoCanale": "voice" if voice_obj else "text",
                "testoTrascritto": text_content if not voice_obj else (ai_result.get("transcription") or ai_result.get("italian_summary") or "Nota vocale Telegram"),
                "note": ai_result.get("italian_summary", ""),
            }
            if "pesateMagazzino" not in company_state or not isinstance(company_state["pesateMagazzino"], list):
                company_state["pesateMagazzino"] = []
            company_state["pesateMagazzino"].insert(0, pesata_rec)
            company_state["pesateMagazzino"] = company_state["pesateMagazzino"][:300]

            netto_txt = f"{float(p_netto):.1f}".replace(".", ",") if (p_netto is not None and lang_code == "it") else (f"{float(p_netto):.1f}" if p_netto is not None else "—")
            lordo_txt = f"{float(p_lordo):.1f}".replace(".", ",") if (p_lordo is not None and lang_code == "it") else (f"{float(p_lordo):.1f}" if p_lordo is not None else "—")
            tara_txt = f"{float(p_tara or 0):.1f}".replace(".", ",") if lang_code == "it" else f"{float(p_tara or 0):.1f}"
            cont_lbl_m = translate_container_label(cont_pes or ("bins" if _is_bins else "casse"), lang_code)
            prod_line = f" • <b>{prodotto_pesato}</b>" if prodotto_pesato else ""
            tara_det = f" (Lordo {lordo_txt} kg − Tara {tara_txt} kg)" if p_lordo is not None else ""

            _w_i18n = {
                "it": ("✅ <b>Pesata registrata!</b>", "Lordo", "Tara", "Netto", "1 pedana"),
                "en": ("✅ <b>Weight recorded!</b>", "Gross", "Tare", "Net", "1 pallet"),
                "ro": ("✅ <b>Cântărire înregistrată!</b>", "Brut", "Tară", "Net", "1 palet"),
                "es": ("✅ <b>¡Pesaje registrado!</b>", "Bruto", "Tara", "Neto", "1 palet"),
                "fr": ("✅ <b>Pesée enregistrée !</b>", "Brut", "Tare", "Net", "1 palette"),
                "ar": ("✅ <b>تم تسجيل الوزن!</b>", "إجمالي", "وزن فارغ", "صافي", "طبلية واحدة"),
            }
            _w_ok, _w_lordo, _w_tara, _w_netto, _w_ped = _w_i18n.get(lang_code, _w_i18n["it"])
            if _is_bins:
                _n_b = unita_pes or num_mezzi or 1
                _desc_pack = f"<b>{_n_b} bins</b>"
            else:
                _desc_pack = f"<b>{unita_pes} {cont_lbl_m}</b> ({_w_ped})" if unita_pes else f"<b>{_w_ped}</b>"
            _prod_suffix = f" — <b>{prodotto_pesato}</b>" if prodotto_pesato else ""
            reply_text = (
                f"{_w_ok}\n"
                f"📦 {_desc_pack}{_prod_suffix}\n"
                f"⚖️ {_w_lordo}: <b>{lordo_txt} kg</b> | {_w_tara}: <b>{tara_txt} kg</b> | {_w_netto}: <b>{netto_txt} kg</b>"
            )

            # Notifica in tempo reale al Bot Titolare / Supervisori
            now_dt = datetime.now()
            notif_mag_sup = (
                f"⚖️ <b>PESATA MAGAZZINO REGISTRATA</b>\n"
                f"• Data {now_dt.strftime('%d/%m/%Y')} alle ore {now_dt.strftime('%H:%M')}\n"
                f"• {mansione_label} {nome_display} - <b>{campo_prov}</b>{prod_line}\n"
                f"• Peso Netto Prodotto: <b>{netto_txt} kg</b>{tara_det}"
                + (f"\n• Mezzo: <b>{num_mezzi or 1}× {mezzo_tr}</b>" if mezzo_tr else "")
                + (f"\n• Imballi: <b>{unita_pes} {cont_pes}</b>" if unita_pes else "")
                + f"\n• Stoccaggio: <b>{dest_stocc}</b>"
            )
            await notify_supervisors_realtime(company_state, bot_token, notif_mag_sup, exclude_chat_id=user_id_str)

        elif intent_ai == "lavorazione_ordine" and ai_result.get("lavorazione"):
            l_info = ai_result["lavorazione"]
            lav_list = company_state.setdefault("lavorazioniMagazzino", [])
            cli_raw = str(l_info.get("cliente") or "").strip()
            cli_low = cli_raw.lower()
            stato_raw = str(l_info.get("stato") or "in_lavorazione").strip().lower()
            stato_norm = "pronto_spedizione" if ("pront" in stato_raw or "finit" in stato_raw or "complet" in stato_raw or "chius" in stato_raw) else "in_lavorazione"

            target_ord = None
            if cli_low:
                target_ord = next(
                    (o for o in lav_list if isinstance(o, dict) and o.get("stato") != "pronto_spedizione" and (cli_low in str(o.get("cliente") or "").lower() or str(o.get("cliente") or "").lower() in cli_low)),
                    None,
                )
            if not target_ord:
                target_ord = next((o for o in lav_list if isinstance(o, dict) and o.get("stato") == "in_lavorazione"), None)
            prod_hint = str(l_info.get("prodotto") or "").strip().lower()
            if not target_ord and prod_hint:
                target_ord = next(
                    (o for o in reversed(lav_list) if isinstance(o, dict) and o.get("stato") == "da_lavorare"
                     and any(prod_hint in str(r.get("prodotto") or "").lower() or str(r.get("prodotto") or "").lower() in prod_hint for r in (o.get("righe") or []) if isinstance(r, dict))),
                    None,
                )
            if not target_ord:
                target_ord = next((o for o in reversed(lav_list) if isinstance(o, dict) and o.get("stato") == "da_lavorare"), None)

            prod_nome = str(l_info.get("prodotto") or "").strip()
            g_kg = l_info.get("peso_grezzo_kg")
            n_kg = l_info.get("peso_netto_kg")
            s_kg = l_info.get("peso_scarto_kg")
            g_val = float(g_kg) if g_kg is not None else None
            n_val = float(n_kg) if n_kg is not None else None
            s_val = float(s_kg) if s_kg is not None else None
            if g_val is not None and n_val is not None and s_val is None:
                s_val = round(max(0.0, g_val - n_val), 2)
            elif n_val is not None and s_val is not None and g_val is None:
                g_val = round(n_val + s_val, 2)
            elif g_val is not None and s_val is not None and n_val is None:
                n_val = round(max(0.0, g_val - s_val), 2)

            if not target_ord:
                target_ord = {
                    "id": f"lav_{datetime.now().strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}",
                    "cliente": cli_raw or "Ordine Telegram",
                    "dataConsegna": datetime.now().strftime("%Y-%m-%d"),
                    "canale": "Telegram Magazzino",
                    "stato": stato_norm,
                    "righe": [{"prodotto": prod_nome or "Ortofrutta", "colli": int(l_info.get("colli") or 0), "imballo": l_info.get("contenitore") or "colli", "pesoRichiestoKg": n_val or g_val or 0}],
                    "pesoRichiestoTotKg": float(n_val or g_val or 0),
                    "pesoGrezzoPrelevatoKg": float(g_val or 0),
                    "pesoNettoLavoratoKg": float(n_val or 0),
                    "pesoScartoKg": float(s_val or 0),
                    "pedane": int(l_info.get("pedane") or 1),
                    "mezzoTrasporto": l_info.get("mezzo_trasporto") or "Pedana in EPAL",
                    "colli": int(l_info.get("colli") or 0),
                    "operatore": f"{nome_ufficiale} ({mansione_label})",
                    "note": str(l_info.get("note") or ai_result.get("italian_summary") or ""),
                    "inviatoTelegram": True,
                    "timestamp": now_iso,
                    "updatedAt": now_iso,
                }
                lav_list.insert(0, target_ord)
                company_state["lavorazioniMagazzino"] = lav_list[:200]
            else:
                target_ord["stato"] = stato_norm
                if g_val is not None:
                    target_ord["pesoGrezzoPrelevatoKg"] = g_val
                if n_val is not None:
                    target_ord["pesoNettoLavoratoKg"] = n_val
                if s_val is not None:
                    target_ord["pesoScartoKg"] = s_val
                if l_info.get("pedane") is not None:
                    target_ord["pedane"] = int(l_info.get("pedane") or 1)
                if l_info.get("mezzo_trasporto"):
                    target_ord["mezzoTrasporto"] = str(l_info["mezzo_trasporto"])
                if l_info.get("colli") is not None:
                    target_ord["colli"] = int(l_info.get("colli") or 0)
                if l_info.get("note"):
                    target_ord["note"] = str(l_info["note"])
                target_ord["operatore"] = f"{nome_ufficiale} ({mansione_label})"
                target_ord["updatedAt"] = now_iso

            if target_ord["stato"] == "pronto_spedizione":
                sync_lavorazione_to_spedizioni(company_state, target_ord)

            net_q = f"{float(target_ord.get('pesoNettoLavoratoKg') or 0) / 100:.2f}".replace(".", ",")
            grez_q = f"{float(target_ord.get('pesoGrezzoPrelevatoKg') or 0) / 100:.2f}".replace(".", ",")
            scar_q = f"{float(target_ord.get('pesoScartoKg') or 0) / 100:.2f}".replace(".", ",")
            scar_pct = (
                f" ({(float(target_ord.get('pesoScartoKg') or 0) / float(target_ord.get('pesoGrezzoPrelevatoKg') or 1)) * 100:.1f}%)"
                if float(target_ord.get("pesoGrezzoPrelevatoKg") or 0) > 0 else ""
            )
            stato_lbl = "✅ PRONTA PER SPEDIZIONE" if target_ord["stato"] == "pronto_spedizione" else "⚙️ IN LAVORAZIONE"
            reply_text = (
                f"{greeting_header}\n\n"
                f"📦 <b>Lavorazione {stato_lbl}</b>\n"
                f"• <b>Cliente:</b> {target_ord.get('cliente')}\n"
                f"• <b>Grezzo prelevato:</b> {grez_q} Q.li\n"
                f"• <b>Netto spedibile:</b> <b>{net_q} Q.li</b> ({target_ord.get('pedane', 1)} ped. • {target_ord.get('colli', 0)} colli)\n"
                f"• <b>Scarto lavorazione:</b> {scar_q} Q.li{scar_pct}"
            )
            feed_lav_override = {
                "campo": target_ord.get("cliente") or "",
                "prodotto": ", ".join(str(r.get("prodotto") or "") for r in (target_ord.get("righe") or []) if isinstance(r, dict)),
                "quantita": "Pronta spedizione" if target_ord["stato"] == "pronto_spedizione" else "In lavorazione",
                "kg": float(target_ord.get("pesoNettoLavoratoKg") or target_ord.get("pesoRichiestoTotKg") or 0),
            }
            await notify_supervisors_realtime(company_state, bot_token, reply_text, exclude_chat_id=user_id_str)

    elif execution_role == ROLE_COMMERCIALE:
        ora_str = datetime.now().strftime("%H:%M")
        sint_comm = ai_result.get("italian_summary") or text_content
        if intent_ai == "nuovo_ordine" and ai_result.get("ordine"):
            ord_raw = ai_result["ordine"] or {}
            cliente_ord = str(ord_raw.get("cliente") or "").strip()
            if not cliente_ord or cliente_ord.lower() in ("null", "none", "cliente", "cliente telegram"):
                cliente_ord = "Richiesta Produzione"
            data_cons = str(ord_raw.get("data_consegna") or datetime.now().strftime("%Y-%m-%d")).strip()
            if data_cons.lower() in ("null", "none", ""):
                data_cons = datetime.now().strftime("%Y-%m-%d")
            righe_norm = []
            peso_tot = 0.0
            colli_tot = 0
            for r in (ord_raw.get("righe") or []):
                if not isinstance(r, dict):
                    continue
                prod_in = str(r.get("coltura") or r.get("prodotto") or "Ortofrutta").strip()
                prod_name, cont_name, unit_w = _crop_container_info(prod_in, company_state)
                try:
                    q_val = float(r.get("quantita") or 0)
                except Exception:
                    q_val = 0.0
                imb_in = str(r.get("tipo_imballo") or "").strip()
                imb_low = imb_in.lower()
                try:
                    peso_in = float(r.get("peso_kg")) if r.get("peso_kg") not in (None, "", "null") else None
                except Exception:
                    peso_in = None
                if imb_low.startswith("quintal") or imb_low in ("q", "q.li", "qli", "ql"):
                    peso_riga = q_val * 100.0
                    colli_r = int(round(peso_riga / unit_w)) if unit_w else 0
                    imb_out = cont_name
                elif imb_low in ("kg", "chili", "chilo", "kili", "chilogrammi"):
                    peso_riga = q_val
                    colli_r = int(round(peso_riga / unit_w)) if unit_w else 0
                    imb_out = cont_name
                else:
                    peso_riga = peso_in if (peso_in and peso_in > 0) else q_val * unit_w
                    colli_r = int(q_val) if q_val else 0
                    imb_out = imb_in or cont_name
                peso_tot += peso_riga
                colli_tot += colli_r
                righe_norm.append({
                    "prodotto": prod_name,
                    "colli": colli_r,
                    "imballo": imb_out,
                    "pesoRichiestoKg": round(peso_riga, 2),
                })
            richiedente = f"{nome_ufficiale} ({mansione_label})"
            ordine_rec = {
                "id": f"lav_{datetime.now().strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}",
                "cliente": cliente_ord,
                "dataConsegna": data_cons,
                "canale": f"Telegram {mansione_label}",
                "richiedente": richiedente,
                "ruoloRichiedente": mansione_label,
                "messaggioOriginale": text_content if not voice_obj else (ai_result.get("transcription") or ai_result.get("italian_summary") or ""),
                "stato": "da_lavorare",
                "righe": righe_norm,
                "pesoRichiestoTotKg": round(peso_tot, 2),
                "pesoGrezzoPrelevatoKg": 0.0,
                "pesoNettoLavoratoKg": 0.0,
                "pesoScartoKg": 0.0,
                "pedane": 1,
                "mezzoTrasporto": "Pedana in EPAL",
                "colli": colli_tot,
                "operatore": richiedente,
                "note": str(ord_raw.get("note") or sint_comm or "").strip(),
                "inviatoTelegram": True,
                "timestamp": now_iso,
                "updatedAt": now_iso,
            }
            lav_list = company_state.setdefault("lavorazioniMagazzino", [])
            lav_list.insert(0, ordine_rec)
            company_state["lavorazioniMagazzino"] = lav_list[:200]
            tg_fwd = await send_work_order_to_magazzino_telegram(company_state, ordine_rec, exclude_chat_id=user_id_str)
            ordine_rec["notificaLinea"] = {
                "sent": bool(tg_fwd.get("sent")),
                "recipients": int(tg_fwd.get("recipients") or 0),
                "names": tg_fwd.get("names") or [],
                "at": now_iso,
            }
            feed_lav_override = {
                "prodotto": ", ".join(r["prodotto"] for r in righe_norm),
                "quantita": ", ".join(f"{r['colli']} {r['imballo']}" for r in righe_norm if r.get("colli")),
                "kg": round(peso_tot, 2),
                "campo": cliente_ord,
            }
            righe_txt = "\n".join(
                f"  • <b>{r['prodotto']}</b>: {r['colli']} {r['imballo']} ({str(round(r['pesoRichiestoKg'] / 100, 2)).replace('.', ',')} Q.li)"
                for r in righe_norm
            )
            dest_names = ", ".join(tg_fwd.get("names") or [])
            reply_text = (
                f"{greeting_header}\n\n"
                f"⚙️ <b>Ordine da preparare registrato!</b>\n"
                f"• <b>Cliente / Destinazione:</b> {cliente_ord}\n"
                f"• <b>Consegna:</b> {data_cons}\n"
                + (righe_txt + "\n" if righe_txt else "")
                + (f"\n📲 Inviato su Telegram alla Linea Produttiva ({dest_names or tg_fwd.get('recipients')})." if tg_fwd.get("sent") else "\n⚠️ Salvato in Lavorazioni in Preparazione (nessun Responsabile Linea Produttiva collegato a Telegram).")
            )
        if sint_comm:
            notif_comm_sup = (
                f"🚚 <b>AGGIORNAMENTO COMMERCIALE / SPEDIZIONI ({ora_str})</b>\n"
                f"• <b>Operatore:</b> {mansione_label} {nome_display}\n"
                f"• <b>Dettaglio:</b> {sint_comm}"
            )
            await notify_supervisors_realtime(company_state, bot_token, notif_comm_sup, exclude_chat_id=user_id_str)

    # 2. Invia risposta su Telegram all'utente abilitato (con eventuali pulsanti rapidi Modifica / Annulla)
    if reply_markup_to_send is None and role == ROLE_MAGAZZINO and _is_mulettista_person(matched_cs, mansione_label):
        reply_markup_to_send = build_mulettista_persistent_keyboard(azienda_id, user_id_str)
    elif reply_markup_to_send is None and role == ROLE_MAGAZZINO and _is_magazziniere_person(matched_cs, mansione_label):
        reply_markup_to_send = build_magazziniere_persistent_keyboard()
    await send_telegram_message(bot_token, chat_id, reply_text, reply_markup=reply_markup_to_send)

    # Registra nel Feed Telegram in tempo reale
    if "telegramFeed" not in company_state or not isinstance(company_state["telegramFeed"], list):
        company_state["telegramFeed"] = []
    
    r_detail = ai_result.get("raccolto") or {}
    p_detail = ai_result.get("pesatura") or {}
    feed_campo = r_detail.get("campo_nome") or p_detail.get("campo_provenienza") or ""
    feed_prodotto = r_detail.get("coltura_nome") or p_detail.get("prodotto") or ""
    if execution_role == ROLE_MAGAZZINO and p_detail:
        feed_quantita = f"{p_detail.get('unita') or ''} {p_detail.get('contenitore') or ''}".strip() or str(p_detail.get("destinazione_stoccaggio") or "")
        feed_kg = float(p_detail.get("peso_netto_kg") or p_detail.get("peso_lordo_kg") or 0)
    else:
        feed_quantita = f"{r_detail.get('unita_raccolte', '')} {r_detail.get('tipo_contenitore', '')}".strip()
        feed_kg = r_detail.get("kg_stimati", 0)
    feed_item = {
        "id": f"tg_{message.get('message_id', 0)}_{int(datetime.now().timestamp())}",
        "timestamp": now_iso,
        "role": execution_role,
        "sender": sender_name,
        "username": username,
        "type": "voice" if voice_obj else "text",
        "text": text_content if not voice_obj else (ai_result.get("transcription") or ai_result.get("italian_summary") or "🎙️ Nota Vocale Telegram"),
        "aiSummary": ai_result.get("italian_summary", ""),
        "intent": ai_result.get("intent", "info"),
        "reply": reply_text,
        "campo": feed_campo,
        "prodotto": feed_prodotto,
        "quantita": feed_quantita,
        "kg": feed_kg
    }
    if feed_lav_override:
        feed_item.update(feed_lav_override)
    if feed_item.get("intent") != intent_ai and intent_ai in ("nuovo_ordine", "lavorazione_ordine"):
        feed_item["intent"] = intent_ai
    if intent_ai in ("nuovo_ordine", "lavorazione_ordine"):
        feed_item["sender"] = f"{nome_ufficiale} · {mansione_label}"
        feed_item["category"] = "lavorazione"
    company_state["telegramFeed"].insert(0, feed_item)
    company_state["telegramFeed"] = company_state["telegramFeed"][:200]
    
    # SALVATAGGIO PERSISTENTE FEED NEL DATABASE
    try:
        database.save_telegram_feed_message(feed_item, azienda_id=azienda_id)
    except Exception as e:
        print(f"[DB] Errore salvataggio feed nel DB: {e}")
    
    save_company_state_file(azienda_id, company_state)
    return {"ok": True}

@app.get("/api/raccolte/live")
async def get_live_raccolte(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)
    
    tb_campo = state.get("telegramBots", {}).get("botCampo", {})
    
    # Recupera i dati direttamente dal Database persistente
    db_lots = []
    db_feed = []
    try:
        db_lots = database.get_harvest_lots(azienda_id=azienda_id)
        db_feed = database.get_telegram_feed_messages(azienda_id=azienda_id)
    except Exception as e:
        print(f"[LIVE] Errore lettura DB: {e}")
    
    # Se il DB ha dati, usa i dati persistenti dal DB; altrimenti fallback al JSON
    lots_to_return = db_lots if db_lots else state.get("lottiRaccolto", [])
    feed_to_return = db_feed if db_feed else state.get("telegramFeed", [])
    
    return JSONResponse(content={
        "ok": True,
        "botConfig": {
            "name": tb_campo.get("name", "RossiCampo_bot"),
            "token": tb_campo.get("token", ""),
            "active": tb_campo.get("active", False)
        },
        "lottiRaccolto": lots_to_return,
        "pesateMagazzino": state.get("pesateMagazzino", []),
        "lavorazioniMagazzino": state.get("lavorazioniMagazzino", []),
        "spedizioniLive": state.get("spedizioniLive", []),
        "frigoRettifiche": state.get("frigoRettifiche", {"campo": {}, "lavorato": {}}),
        "telegramFeed": feed_to_return,
        "personale": state.get("personale", []),
        "capisquadra": [p for p in state.get("personale", []) if p.get("reparto") == "campo"] or state.get("capisquadra", [])
    })


def _load_company_state_for_api(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)
    return azienda_id, state


@app.post("/api/magazzino/lavorazioni/invia_telegram")
async def invia_lavorazione_telegram(request: Request):
    azienda_id, state = _load_company_state_for_api(request)
    body = await request.json()
    lav_list = state.setdefault("lavorazioniMagazzino", [])
    order_id = str(body.get("id") or "").strip()
    now_iso = datetime.now().isoformat()

    existing = next((o for o in lav_list if isinstance(o, dict) and o.get("id") == order_id), None) if order_id else None
    if existing:
        ordine_rec = existing
        ordine_rec["inviatoTelegram"] = True
        ordine_rec["updatedAt"] = now_iso
    else:
        righe = body.get("righe") or []
        if not righe and body.get("prodotto"):
            prod_name, cont_name, unit_w = _crop_container_info(str(body.get("prodotto")).strip(), state)
            colli_b = int(body.get("colli") or 0)
            kg_b = float(body.get("pesoRichiestoKg") or 0) or round(colli_b * unit_w, 2)
            righe = [{
                "prodotto": prod_name,
                "colli": colli_b,
                "imballo": str(body.get("imballo") or cont_name).strip(),
                "pesoRichiestoKg": kg_b,
            }]
        peso_tot = sum(float(r.get("pesoRichiestoKg") or 0) for r in righe) or float(body.get("pesoRichiestoKg") or 0)
        colli_tot = sum(int(r.get("colli") or 0) for r in righe) or int(body.get("colli") or 0)
        richiedente = str(body.get("richiedente") or "Titolare (Dashboard)").strip()
        ordine_rec = {
            "id": f"lav_{datetime.now().strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}",
            "cliente": str(body.get("cliente") or "").strip() or "Richiesta Produzione",
            "dataConsegna": str(body.get("dataConsegna") or datetime.now().strftime("%Y-%m-%d")).strip(),
            "canale": str(body.get("canale") or "Dashboard Titolare").strip(),
            "richiedente": richiedente,
            "ruoloRichiedente": str(body.get("ruoloRichiedente") or "Titolare").strip(),
            "stato": "da_lavorare",
            "righe": righe,
            "pesoRichiestoTotKg": round(peso_tot, 2),
            "pesoGrezzoPrelevatoKg": 0.0,
            "pesoNettoLavoratoKg": 0.0,
            "pesoScartoKg": 0.0,
            "pedane": int(body.get("pedane") or 1),
            "mezzoTrasporto": str(body.get("mezzoTrasporto") or "Pedana in EPAL"),
            "colli": colli_tot,
            "operatore": str(body.get("operatore") or richiedente),
            "note": str(body.get("note") or "").strip(),
            "inviatoTelegram": True,
            "timestamp": now_iso,
            "updatedAt": now_iso,
        }
        lav_list.insert(0, ordine_rec)
        state["lavorazioniMagazzino"] = lav_list[:200]

    tg_res = await send_work_order_to_magazzino_telegram(state, ordine_rec)
    ordine_rec["notificaLinea"] = {
        "sent": bool(tg_res.get("sent")),
        "recipients": int(tg_res.get("recipients") or 0),
        "names": tg_res.get("names") or [],
        "at": now_iso,
    }
    prod_lbl = ", ".join(str(r.get("prodotto") or "") for r in (ordine_rec.get("righe") or []) if isinstance(r, dict))
    colli_lbl = ", ".join(f"{r.get('colli')} {r.get('imballo') or 'colli'}" for r in (ordine_rec.get("righe") or []) if isinstance(r, dict) and r.get("colli"))
    dest_lbl = ", ".join(tg_res.get("names") or [])
    feed_item = {
        "id": f"tg_lav_{int(datetime.now().timestamp())}_{secrets.token_hex(2)}",
        "timestamp": now_iso,
        "role": ROLE_COMMERCIALE,
        "sender": f"{ordine_rec.get('richiedente') or 'Titolare'} · Dashboard" if not existing else f"{ordine_rec.get('richiedente') or 'Direzione'} · Reinvio",
        "username": "",
        "type": "text",
        "text": ("Reinvio ordine da preparare: " if existing else "Da preparare: ") + f"{colli_lbl or prod_lbl} {('di ' + prod_lbl) if colli_lbl else ''} per {ordine_rec['cliente']} (" + f"{float(ordine_rec.get('pesoRichiestoTotKg') or 0)/100:.3f}".replace(".", ",") + " Q.li)",
        "aiSummary": ordine_rec.get("note") or "",
        "intent": "nuovo_ordine",
        "reply": (f"📲 Inviato su Telegram alla Linea Produttiva ({dest_lbl})." if tg_res.get("sent") else "⚠️ Registrato in Lavorazioni (nessun Responsabile Linea Produttiva collegato a Telegram)."),
        "campo": ordine_rec["cliente"],
        "prodotto": prod_lbl,
        "quantita": colli_lbl,
        "kg": ordine_rec.get("pesoRichiestoTotKg", 0),
        "category": "lavorazione",
    }
    state.setdefault("telegramFeed", []).insert(0, feed_item)
    state["telegramFeed"] = state["telegramFeed"][:200]
    try:
        database.save_telegram_feed_message(feed_item, azienda_id=azienda_id)
    except Exception as e:
        print(f"[DB] Errore salvataggio feed lavorazione: {e}")
    save_company_state_file(azienda_id, state)
    return JSONResponse(content={"ok": True, "ordine": ordine_rec, "telegram": tg_res, "lavorazioniMagazzino": state["lavorazioniMagazzino"]})


@app.post("/api/magazzino/lavorazioni/aggiorna")
async def aggiorna_lavorazione_magazzino(request: Request):
    azienda_id, state = _load_company_state_for_api(request)
    body = await request.json()
    order_id = str(body.get("id") or "").strip()
    action = str(body.get("action") or "update").strip()
    lav_list = state.setdefault("lavorazioniMagazzino", [])

    if action == "delete":
        state["lavorazioniMagazzino"] = [o for o in lav_list if not (isinstance(o, dict) and o.get("id") == order_id)]
        state["spedizioniLive"] = [s for s in state.get("spedizioniLive", []) if not (isinstance(s, dict) and s.get("lavorazioneId") == order_id)]
        save_company_state_file(azienda_id, state)
        return JSONResponse(content={"ok": True, "lavorazioniMagazzino": state["lavorazioniMagazzino"], "spedizioniLive": state["spedizioniLive"]})

    target = next((o for o in lav_list if isinstance(o, dict) and o.get("id") == order_id), None)
    if not target:
        return JSONResponse(status_code=404, content={"ok": False, "error": "Ordine non trovato"})

    for fld in ("stato", "mezzoTrasporto", "note", "operatore", "cliente", "dataConsegna"):
        if body.get(fld) is not None:
            target[fld] = str(body[fld])
    for num_fld in ("pesoGrezzoPrelevatoKg", "pesoNettoLavoratoKg", "pesoScartoKg"):
        if body.get(num_fld) is not None:
            target[num_fld] = round(max(0.0, float(body[num_fld])), 2)
    for int_fld in ("pedane", "colli"):
        if body.get(int_fld) is not None:
            target[int_fld] = max(0, int(body[int_fld]))

    # Ricalcola scarto automaticamente se grezzo >= netto e scarto non forzato esplicitamente
    if body.get("pesoScartoKg") is None and float(target.get("pesoGrezzoPrelevatoKg") or 0) > 0 and float(target.get("pesoNettoLavoratoKg") or 0) > 0:
        target["pesoScartoKg"] = round(max(0.0, float(target["pesoGrezzoPrelevatoKg"]) - float(target["pesoNettoLavoratoKg"])), 2)

    target["updatedAt"] = datetime.now().isoformat()
    if target.get("stato") == "pronto_spedizione":
        sync_lavorazione_to_spedizioni(state, target)

    save_company_state_file(azienda_id, state)
    return JSONResponse(content={
        "ok": True,
        "ordine": target,
        "lavorazioniMagazzino": state["lavorazioniMagazzino"],
        "spedizioniLive": state.get("spedizioniLive", []),
    })


@app.get("/api/ordini-lavorazione")
async def api_list_ordini_lavorazione(request: Request, stato: Optional[str] = None):
    azienda_id, _ = _load_company_state_for_api(request)
    items = database.list_ordini_lavorazione(azienda_id=azienda_id, stato=stato)
    return JSONResponse(content={"ok": True, "ordini": items})


@app.post("/api/ordini-lavorazione")
async def api_create_ordine_lavorazione(request: Request):
    azienda_id, state = _load_company_state_for_api(request)
    try:
        body = await request.json()
    except Exception:
        body = {}
    required = ["cliente_canale", "prodotto", "formato_confezione", "quantita", "scadenza_consegna"]
    missing = [k for k in required if not str(body.get(k) or "").strip()]
    if missing:
        return JSONResponse(status_code=400, content={"ok": False, "error": f"Campi obbligatori mancanti: {', '.join(missing)}"})

    ordine = database.create_ordine_lavorazione(azienda_id, {
        "cliente_canale": body.get("cliente_canale"),
        "prodotto": body.get("prodotto"),
        "formato_confezione": body.get("formato_confezione"),
        "quantita": body.get("quantita"),
        "scadenza_consegna": body.get("scadenza_consegna"),
        "id_ragioniere": body.get("id_ragioniere") or "dashboard",
        "ragioniere_chat_id": body.get("ragioniere_chat_id") or "",
        "ragioniere_nome": body.get("ragioniere_nome") or "Ragioniere",
    })

    tb = state.get("telegramBots", {}) if isinstance(state.get("telegramBots"), dict) else {}
    bot_token = str((tb.get("botCampo") or {}).get("token") or "").strip()
    notified = 0
    if bot_token:
        notified = await _notify_responsabili_linea_nuovo_ordine(bot_token, state, ordine)
        if notified == 0:
            all_ords_chk = database.list_ordini_lavorazione(azienda_id, limit=100)
            o_num_chk = _get_order_display_num(all_ords_chk, ordine.get("id_ordine", ""))
            warn_msg = (
                f"⚠️ <b>ATTENZIONE — NESSUN MAGAZZINIERE ASSEGNATO</b>\n\n"
                f"È stato inviato l'<b>Ordine {o_num_chk}</b> ({ordine.get('prodotto', '')} — {ordine.get('cliente_canale', '')}), "
                f"ma non risulta alcun <b>Magazziniere</b> assegnato o attivo su Telegram.\n\n"
                f"👉 Assegna un Magazziniere dalla sezione <b>Personale &amp; Ruoli</b> in dashboard."
            )
            await notify_supervisors_realtime(state, bot_token, warn_msg)
    return JSONResponse(content={
        "ok": True,
        "ordine": ordine,
        "notified_responsabili": notified,
        "warning_no_magazziniere": notified == 0,
    })


@app.put("/api/ordini-lavorazione/{id_ordine}")
async def api_update_ordine_lavorazione(id_ordine: str, request: Request):
    azienda_id, state = _load_company_state_for_api(request)
    try:
        body = await request.json()
    except Exception:
        return JSONResponse(status_code=400, content={"ok": False, "error": "JSON non valido"})
    existing = database.get_ordine_lavorazione(azienda_id, id_ordine)
    if not existing:
        return JSONResponse(status_code=404, content={"ok": False, "error": "Ordine non trovato"})
    stato_cur = str(existing.get("stato") or "").upper()
    if stato_cur in ("PRONTO_PER_SPEDIZIONE", "COMPLETATO", "SPEDITO"):
        return JSONResponse(status_code=400, content={"ok": False, "error": "Ordine già pronto o spedito: non è più modificabile."})
    prodotto = str(body.get("prodotto") or "").strip()
    formato = str(body.get("formato_confezione") or "").strip()
    quantita = str(body.get("quantita") or "").strip()
    if not (prodotto and formato and quantita):
        return JSONResponse(status_code=400, content={"ok": False, "error": "Campi obbligatori mancanti"})
    updated = database.update_ordine_lavorazione_fields(azienda_id, id_ordine, prodotto, formato, quantita)
    if not updated:
        return JSONResponse(status_code=404, content={"ok": False, "error": "Ordine non trovato"})

    # Notifica Telegram ai Magazzinieri della modifica dell'ordine
    tb = state.get("telegramBots", {}) if isinstance(state.get("telegramBots"), dict) else {}
    bot_token = str((tb.get("botCampo") or {}).get("token") or "").strip()
    notified = 0
    if bot_token:
        recipients = _get_order_role_recipients(state, "RESPONSABILE_LINEA")
        if recipients:
            msg_mod = _format_order_card_text(updated, header_prefix="✏️ <b>ORDINE DI LAVORAZIONE MODIFICATO</b>")
            for rec in recipients:
                await send_telegram_message(bot_token, rec["chat_id"], msg_mod)
                notified += 1
    return JSONResponse(content={"ok": True, "ordine": updated, "notified_responsabili": notified})


@app.delete("/api/ordini-lavorazione/{id_ordine}")
async def api_delete_ordine_lavorazione(id_ordine: str, request: Request):
    azienda_id, _ = _load_company_state_for_api(request)
    ok = database.delete_ordine_lavorazione(azienda_id, id_ordine)
    if not ok:
        return JSONResponse(status_code=404, content={"ok": False, "error": "Ordine non trovato"})
    return JSONResponse(content={"ok": True, "deleted": id_ordine})


@app.post("/api/ordini-lavorazione/{id_ordine}/spedisci")
async def api_spedisci_ordine_lavorazione(id_ordine: str, request: Request):
    azienda_id, _ = _load_company_state_for_api(request)
    updated = database.mark_ordine_spedito(azienda_id, id_ordine)
    if not updated:
        return JSONResponse(status_code=404, content={"ok": False, "error": "Ordine non trovato"})
    return JSONResponse(content={"ok": True, "ordine": updated})


@app.post("/api/magazzino/chat/svuota")
async def svuota_chat_magazzino(request: Request):
    azienda_id, state = _load_company_state_for_api(request)
    try:
        body = await request.json()
        if not isinstance(body, dict):
            body = {}
    except Exception:
        body = {}

    is_mag_msg = lambda m: isinstance(m, dict) and (
        str(m.get("role") or "").lower() == "magazzino"
        or str(m.get("reparto") or "").lower() == "magazzino"
        or "magazzino" in str(m.get("channel") or "").lower()
    )

    feed = state.get("telegramFeed")
    if not isinstance(feed, list):
        feed = []

    req_ids = [str(x).strip() for x in (body.get("msgIds") or []) if str(x or "").strip()]
    state_mag_ids = [str(m.get("id")).strip() for m in feed if is_mag_msg(m) and m.get("id")]
    all_mag_ids = list(set(req_ids + state_mag_ids))

    if all_mag_ids:
        try:
            database.clear_telegram_feed_messages(azienda_id=azienda_id, msg_ids=all_mag_ids)
        except Exception as e:
            print(f"[DB] Errore svuotamento chat Magazzino: {e}")

    id_set = set(all_mag_ids)
    new_feed = [
        m for m in feed
        if not is_mag_msg(m) and str((m or {}).get("id") or "") not in id_set
    ]
    state["telegramFeed"] = new_feed
    save_company_state_file(azienda_id, state)
    return JSONResponse(content={"ok": True, "telegramFeed": new_feed})


@app.post("/api/magazzino/pesate/elimina")
async def elimina_pesate_magazzino(request: Request):
    azienda_id, state = _load_company_state_for_api(request)
    try:
        body = await request.json()
    except Exception:
        body = {}
    pesate = state.get("pesateMagazzino")
    if not isinstance(pesate, list):
        pesate = []

    if body.get("clearAll"):
        ids_to_remove = set(str(x) for x in (body.get("ids") or []) if x)
        if ids_to_remove:
            pesate = [p for p in pesate if str((p or {}).get("id") or "") not in ids_to_remove]
        else:
            pesate = []
    elif body.get("pesataId"):
        pid = str(body.get("pesataId"))
        pesate = [p for p in pesate if str((p or {}).get("id") or "") != pid]

    state["pesateMagazzino"] = pesate
    save_company_state_file(azienda_id, state)
    return JSONResponse(content={"ok": True, "pesateMagazzino": pesate})


@app.post("/api/magazzino/frigo/aggiorna")
async def aggiorna_frigo_magazzino(request: Request):
    azienda_id, state = _load_company_state_for_api(request)
    body = await request.json()
    tipo = "lavorato" if str(body.get("tipo") or "").strip().lower() == "lavorato" else "campo"
    crop_id = str(body.get("cropId") or "").strip()
    if not crop_id:
        return JSONResponse(status_code=400, content={"ok": False, "error": "cropId mancante"})
    target_kg = max(0.0, float(body.get("targetKg") or 0))
    raw_kg = max(0.0, float(body.get("currentRawKg") or 0))
    rett = state.setdefault("frigoRettifiche", {"campo": {}, "lavorato": {}})
    if not isinstance(rett.get(tipo), dict):
        rett[tipo] = {}
    rett[tipo][crop_id] = round(target_kg - raw_kg, 2)
    save_company_state_file(azienda_id, state)
    return JSONResponse(content={"ok": True, "frigoRettifiche": rett})

# --- ENDPOINT GESTIONE PERSONALE OPERATIVO & CAPISQUADRA TELEGRAM ---

@app.get("/api/personale")
async def get_personale(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)
    personale = state.get("personale", [])
    capisquadra = [p for p in personale if p.get("reparto") == "campo"] or state.get("capisquadra", [])
    tb = state.get("telegramBots") if isinstance(state.get("telegramBots"), dict) else {}
    return JSONResponse(content={
        "ok": True,
        "personale": personale,
        "capisquadra": capisquadra,
        "supervisori": tb.get("supervisori", []) if isinstance(tb.get("supervisori"), list) else [],
        "ownerTelegram": tb.get("ownerTelegram", ""),
        "revokedContacts": tb.get("revokedContacts", []) if isinstance(tb.get("revokedContacts"), list) else [],
    })

@app.post("/api/personale")
async def save_personale(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)
            
    body = await request.json()
    if "personale" not in state or not isinstance(state["personale"], list):
        state["personale"] = []

    # Supporto sostituzione lista completa: { "personale": [...] }
    if isinstance(body, dict) and isinstance(body.get("personale"), list):
        old_personale = [p for p in state.get("personale", []) if isinstance(p, dict)]
        clean_list = [p for p in body["personale"] if isinstance(p, dict) and not ("personale" in p and "nome" not in p)]
        new_ids = {str(p.get("id") or "") for p in clean_list if p.get("id")}
        removed_records = [p for p in old_personale if p.get("id") and str(p.get("id")) not in new_ids]
        state["personale"] = clean_list
        state["capisquadra"] = [p for p in clean_list if p.get("reparto") == "campo"]
        save_company_state_file(azienda_id, state)
        notified = await _notify_telegram_role_removed(state, removed_records) if removed_records else []
        return JSONResponse(content={"ok": True, "personale": state["personale"], "capisquadra": state["capisquadra"], "notifiedRemoved": notified})

    # Pulizia preventiva di eventuali record malformati precedenti
    state["personale"] = [p for p in state["personale"] if isinstance(p, dict) and not ("personale" in p and "nome" not in p)]

    p_id = body.get("id")
    if not p_id:
        p_id = f"pers_{int(datetime.now().timestamp())}"
        body["id"] = p_id
        state["personale"].append(body)
    else:
        found = False
        for idx, p in enumerate(state["personale"]):
            if p.get("id") == p_id:
                state["personale"][idx] = {**p, **body}
                found = True
                break
        if not found:
            state["personale"].append(body)
            
    # Sincronizza anche capisquadra se reparto è campo
    if body.get("reparto") == "campo" or "campoAssegnato" in body:
        if "capisquadra" not in state or not isinstance(state["capisquadra"], list):
            state["capisquadra"] = []
        cs_found = False
        for idx, cs in enumerate(state["capisquadra"]):
            if cs.get("id") == p_id:
                state["capisquadra"][idx] = {**cs, **body}
                cs_found = True
                break
        if not cs_found:
            state["capisquadra"].append(body)

    # Se l'operatore viene salvato come attivo e non revocato, rimuove eventuali vecchi blocchi in revokedContacts
    if body.get("attivo", True) is not False and body.get("canaleRevocato") is not True:
        tb = state.get("telegramBots")
        if isinstance(tb, dict) and isinstance(tb.get("revokedContacts"), list):
            p_user = (body.get("telegramUsername") or body.get("username") or "").strip().lstrip("@").lower()
            p_chat = str(body.get("telegramChatId") or body.get("chatId") or "").strip()
            p_nome = (body.get("nome") or "").strip().lower()
            def _matches_revoked(r):
                if not isinstance(r, dict):
                    return False
                if p_id and str(r.get("contactId") or "").strip() == str(p_id):
                    return True
                if p_user and str(r.get("username") or "").strip().lstrip("@").lower() == p_user:
                    return True
                if p_chat and str(r.get("chatId") or "").strip() == p_chat:
                    return True
                if p_nome and str(r.get("nome") or "").strip().lower() == p_nome:
                    return True
                return False
            tb["revokedContacts"] = [r for r in tb["revokedContacts"] if not _matches_revoked(r)]

    _clear_operator_ram_sessions(str(body.get("telegramChatId") or body.get("chatId") or ""))
    _sanitize_company_rbac_state(azienda_id, state)
    save_company_state_file(azienda_id, state)
    return JSONResponse(content={"ok": True, "personale": state["personale"], "capisquadra": state.get("capisquadra", []), "saved": body})

@app.post("/api/personale/assegna")
async def assegna_personale(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)
            
    body = await request.json()
    target_id = body.get("id") or body.get("caposquadraId")
    if "assegnazione" in body:
        nuova_assegnazione = str(body.get("assegnazione") or "").strip()
    elif "campo" in body:
        nuova_assegnazione = str(body.get("campo") or "").strip()
    else:
        nuova_assegnazione = ""

    personale = state.get("personale", [])
    updated = None
    vecchia_assegnazione = ""
    for p in personale:
        if p.get("id") == target_id:
            vecchia_assegnazione = str(p.get("campoAssegnato") or p.get("assegnazione") or "").strip()
            p["assegnazione"] = nuova_assegnazione
            if p.get("reparto") == "campo":
                p["campoAssegnato"] = nuova_assegnazione
            updated = p
            break

    capisquadra = state.get("capisquadra", [])
    for cs in capisquadra:
        if cs.get("id") == target_id:
            if not vecchia_assegnazione:
                vecchia_assegnazione = str(cs.get("campoAssegnato") or cs.get("assegnazione") or "").strip()
            cs["campoAssegnato"] = nuova_assegnazione
            cs["assegnazione"] = nuova_assegnazione
            break

    save_company_state_file(azienda_id, state)

    # Notifica Telegram al caposquadra se ha già il bot attivo (senza revocare né richiedere nuovo invito)
    telegram_notified = False
    if updated and str(updated.get("reparto") or "").strip().lower() == "campo":
        chat_id = str(updated.get("telegramChatId") or updated.get("chatId") or "").strip()
        token = get_central_bot_token(state)
        if chat_id and token:
            old_fields = [f.strip() for f in vecchia_assegnazione.split(",") if f.strip() and f.strip().lower() != "caposquadra"]
            new_fields = [f.strip() for f in nuova_assegnazione.split(",") if f.strip() and f.strip().lower() != "caposquadra"]
            old_low = {f.lower() for f in old_fields}
            new_low = {f.lower() for f in new_fields}
            added = [f for f in new_fields if f.lower() not in old_low]
            removed = [f for f in old_fields if f.lower() not in new_low]

            if added or removed:
                import html as _html
                short_name = _format_short_person_name(updated.get("nome") or "Caposquadra")
                def _build_crops_lines(fields_arr):
                    lines = []
                    for cf in fields_arr:
                        c_name, c_icon = resolve_field_crop_info(cf, state)
                        if c_name:
                            lines.append(f"{c_icon} <b>Raccolta {_html.escape(cf)}:</b> <b>{_html.escape(c_name)}</b>")
                    return ("\n" + "\n".join(lines)) if lines else ""

                if added and not removed:
                    msg = (
                        f"🗺️ <b>Aggiornamento Campo Assegnato</b>\n\n"
                        f"👋 Ciao <b>{_html.escape(short_name)}</b>, sei stato assegnato come <b>Caposquadra</b> su: "
                        f"<b>{_html.escape(', '.join(added))}</b>.\n"
                        f"📋 <b>Campi attivi:</b> <b>{_html.escape(', '.join(new_fields))}</b>"
                        f"{_build_crops_lines(new_fields)}"
                    )
                elif removed and not added:
                    msg = (
                        f"🗺️ <b>Aggiornamento Campo Assegnato</b>\n\n"
                        f"👋 Ciao <b>{_html.escape(short_name)}</b>, non sei più assegnato come <b>Caposquadra</b> su: "
                        f"<b>{_html.escape(', '.join(removed))}</b>."
                    )
                    if new_fields:
                        msg += f"\n📋 <b>Campi attivi:</b> <b>{_html.escape(', '.join(new_fields))}</b>{_build_crops_lines(new_fields)}"
                    else:
                        msg += "\nℹ️ Al momento non hai campi assegnati. Resti comunque attivo sul bot per future assegnazioni."
                else:
                    msg = (
                        f"🗺️ <b>Cambio Campo Assegnato</b>\n\n"
                        f"👋 Ciao <b>{_html.escape(short_name)}</b>, non sei più Caposquadra su "
                        f"<b>{_html.escape(', '.join(removed))}</b> e sei stato assegnato su: "
                        f"<b>{_html.escape(', '.join(added))}</b>."
                    )
                    if new_fields:
                        msg += f"\n📋 <b>Campi attivi:</b> <b>{_html.escape(', '.join(new_fields))}</b>{_build_crops_lines(new_fields)}"
                try:
                    async with httpx.AsyncClient(timeout=8.0) as client:
                        resp = await client.post(
                            f"https://api.telegram.org/bot{token}/sendMessage",
                            json={"chat_id": chat_id, "text": msg, "parse_mode": "HTML"}
                        )
                        telegram_notified = (resp.status_code == 200)
                except Exception as exc:
                    print(f"[PERSONALE ASSEGNA] Errore notifica Telegram: {exc}")

    return JSONResponse(content={
        "ok": True,
        "personale": updated,
        "personaleList": personale,
        "capisquadraList": capisquadra,
        "telegramNotified": telegram_notified
    })

@app.post("/api/personale/elimina")
async def elimina_personale(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)
            
    body = await request.json()
    target_id = str(body.get("id") or body.get("caposquadraId") or "").strip()
    target_nome = str(body.get("nome") or "").strip().lower()
    target_user = str(body.get("telegramUsername") or "").strip().lstrip("@").lower()

    def _matches_target(item: dict) -> bool:
        if not isinstance(item, dict):
            return False
        item_id = str(item.get("id") or "").strip()
        if target_id:
            return item_id == target_id
        item_nome = str(item.get("nome") or "").strip().lower()
        item_user = str(item.get("telegramUsername") or "").strip().lstrip("@").lower()
        if target_user and item_user:
            return item_user == target_user and (not target_nome or item_nome == target_nome)
        return bool(target_nome and item_nome == target_nome)

    pers_list = state.get("personale", []) if isinstance(state.get("personale"), list) else []
    cs_list = state.get("capisquadra", []) if isinstance(state.get("capisquadra"), list) else []
    removed_records = [p for p in pers_list if _matches_target(p)]
    state["personale"] = [p for p in pers_list if not _matches_target(p)]
    state["capisquadra"] = [cs for cs in cs_list if not _matches_target(cs)]

    # Pulizia completa riferimenti legacy (supervisori, ownerTelegram, botTitolare/botCentrale), inviti SQLite e sessioni RAM
    tb_del = state.get("telegramBots")
    removed_chats = {
        str(r.get("telegramChatId") or r.get("chatId") or "").strip()
        for r in removed_records
        if str(r.get("telegramChatId") or r.get("chatId") or "").strip()
    }
    removed_users = {
        str(r.get("telegramUsername") or r.get("username") or "").strip().lstrip("@").lower()
        for r in removed_records
        if str(r.get("telegramUsername") or r.get("username") or "").strip()
    }
    removed_phones = {
        normalize_phone_digits(r.get("telefono") or r.get("phone"))
        for r in removed_records
        if len(normalize_phone_digits(r.get("telefono") or r.get("phone"))) >= 9
    }
    if removed_phones:
        state["capisquadra"] = [
            cs for cs in state["capisquadra"]
            if normalize_phone_digits(cs.get("telefono") or cs.get("phone")) not in removed_phones
        ]
    if isinstance(tb_del, dict):
        if isinstance(tb_del.get("supervisori"), list):
            tb_del["supervisori"] = [
                s for s in tb_del["supervisori"]
                if not _matches_target(s)
                and str(s.get("telegramChatId") or s.get("chatId") or "").strip() not in removed_chats
                and normalize_phone_digits(s.get("telefono") or s.get("phone")) not in removed_phones
            ]
        if isinstance(tb_del.get("extraContacts"), list):
            tb_del["extraContacts"] = [
                e for e in tb_del["extraContacts"]
                if not _matches_target(e)
                and str(e.get("telegramChatId") or e.get("chatId") or "").strip() not in removed_chats
                and normalize_phone_digits(e.get("telefono") or e.get("phone")) not in removed_phones
            ]
        if str(tb_del.get("ownerTelegram") or "").strip().lstrip("@").lower() in removed_users:
            tb_del["ownerTelegram"] = ""
        for bk_name in ("botTitolare", "botCentrale"):
            bk_obj = tb_del.get(bk_name)
            if isinstance(bk_obj, dict) and str(bk_obj.get("chatId") or "").strip() in removed_chats:
                bk_obj["chatId"] = ""

    for r in removed_records:
        r_pid = str(r.get("id") or "").strip()
        r_cid = str(r.get("telegramChatId") or r.get("chatId") or "").strip()
        _clear_operator_ram_sessions(r_cid)
        try:
            database.revoke_telegram_invites_for_person(azienda_id, person_id=r_pid, chat_id=r_cid)
        except Exception as exc:
            print(f"[PERSONALE ELIMINA] Errore revoca inviti SQLite: {exc}")

    _sanitize_company_rbac_state(azienda_id, state)
    save_company_state_file(azienda_id, state)
    notified = []
    if removed_records:
        try:
            notified = await _notify_telegram_role_removed(state, removed_records)
        except Exception as exc:
            print(f"[PERSONALE ELIMINA] Errore notifica Telegram rimozione: {exc}")
    return JSONResponse(content={"ok": True, "personale": state["personale"], "capisquadra": state["capisquadra"], "notifiedRemoved": notified})

@app.post("/api/personale/notifica-turno")
async def notifica_inizio_turno(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)

    body = await request.json()
    reparto = body.get("reparto", "all")
    testo_fallback = body.get("messaggio", "").strip()
    nota_extra = body.get("notaGenerale", "").strip()

    tb = state.get("telegramBots", {})
    central_tok = get_central_bot_token(state)
    central_handle = get_central_bot_handle(state)
    tokens = {
        "campo": central_tok or tb.get("botCampo", {}).get("token", ""),
        "magazzino": central_tok or tb.get("botMagazzino", {}).get("token", "") or tb.get("botCampo", {}).get("token", ""),
        "ordini": central_tok or tb.get("botCommerciale", {}).get("token", "") or tb.get("botCampo", {}).get("token", ""),
        "direzione": central_tok or tb.get("botTitolare", {}).get("token", "") or tb.get("botCampo", {}).get("token", ""),
    }
    default_token = central_tok or tb.get("botCampo", {}).get("token", "")

    personale = state.get("personale", [])
    target_personale = personale if reparto == "all" else [p for p in personale if p.get("reparto") == reparto]

    # Mappa di notifiche individuali dedicate
    custom_notifs = {}
    if "notificheIndividuali" in body and isinstance(body["notificheIndividuali"], list):
        for n in body["notificheIndividuali"]:
            if n.get("id"):
                custom_notifs[n["id"]] = n.get("messaggio")
            if n.get("nome"):
                custom_notifs[n["nome"]] = n.get("messaggio")

    inviati = []
    falliti = []
    d_str = datetime.now().strftime("%d/%m/%Y")

    revoked_list = tb.get("revokedContacts", []) if isinstance(tb.get("revokedContacts"), list) else []
    revoked_ids = {str(r.get("contactId", "")) for r in revoked_list if r.get("contactId")}
    revoked_users = {str(r.get("username", "")).lower().lstrip("@") for r in revoked_list if r.get("username")}

    for p in target_personale:
        p_chat_id = (p.get("telegramChatId") or "").strip()
        p_rep = p.get("reparto", "campo")
        tok = tokens.get(p_rep) or default_token
        p_nome = p.get("nome", "Collaboratore")
        p_id = p.get("id")
        p_user_clean = str(p.get("telegramUsername") or "").lower().lstrip("@")

        if p.get("canaleRevocato") or (p_id and str(p_id) in revoked_ids) or (p_user_clean and p_user_clean in revoked_users):
            falliti.append({"nome": p_nome, "motivo": "Accesso al canale Telegram revocato dalla direzione"})
            continue

        if not tok:
            falliti.append({"nome": p_nome, "motivo": f"Token Bot Telegram non configurato per {p_rep}"})
            continue

        if not p_chat_id:
            falliti.append({"nome": p_nome, "motivo": f"Chat ID non collegato. L'utente @{p.get('telegramUsername')} deve prima premere AVVIA (/start) sul Bot Telegram"})
            continue

        # Determina messaggio dedicato: solo il proprio campo/mansione assegnata
        if p_id in custom_notifs:
            testo_personale = custom_notifs[p_id]
        elif p_nome in custom_notifs:
            testo_personale = custom_notifs[p_nome]
        elif testo_fallback and not ("•" in testo_fallback and ":" in testo_fallback):
            testo_personale = testo_fallback
        else:
            p_campo = p.get("campoAssegnato") or p.get("assegnazione") or p.get("ruolo", "Reparto")
            handle_bot = f"@{central_handle}" if central_handle else "Bot Centrale AiGrario"
            c_name, c_icon = resolve_field_crop_info(p_campo, state)
            testo_personale = (
                f"☀️ <b>AiGrario — BRIEFING INIZIO TURNO</b>\n"
                f"📅 <i>{d_str}</i>\n\n"
                f"🌾 Ciao <b>{_format_short_person_name(p_nome)}</b>!\n"
                f"📍 <b>Oggi ti occuperai esclusivamente di:</b>\n"
                f"👉 <b>{p_campo}</b>\n"
                f"{c_icon} <b>Tipo di Raccolto:</b> <b>{c_name}</b>\n\n"
                f"🤖 <b>Bot Telegram Aziendale:</b> {handle_bot}\n"
            )
            if nota_extra:
                testo_personale += f"\n📢 <b>Istruzioni direzione:</b>\n<i>{nota_extra}</i>\n"
            testo_personale += f"\n💬 <i>Invia note vocali o messaggi al bot appena completata ogni operazione. Buon lavoro!</i>"

        try:
            url = f"https://api.telegram.org/bot{tok}/sendMessage"
            p_campo_kb = p.get("campoAssegnato") or p.get("assegnazione") or ""
            notif_markup = (
                build_campo_container_keyboard(state, p_campo_kb)
                if p_rep == "campo"
                else {"remove_keyboard": True}
            )
            payload = {"chat_id": str(p_chat_id), "text": testo_personale, "parse_mode": "HTML", "reply_markup": notif_markup}
            async with httpx.AsyncClient(verify=False, timeout=8.0) as client:
                res = await client.post(url, json=payload)
                if res.status_code == 200 and res.json().get("ok"):
                    inviati.append(p_nome)
                else:
                    err_desc = res.json().get("description") if res.status_code == 200 else res.text
                    falliti.append({"nome": p_nome, "motivo": f"Telegram API error: {err_desc}"})
        except Exception as e:
            falliti.append({"nome": p_nome, "motivo": str(e)})

    feed_item = {
        "id": f"notif_{int(datetime.now().timestamp())}",
        "tipo": "notifica_inizio_turno",
        "reparto": reparto,
        "messaggio": testo_fallback or "Notifiche mirate per singolo caposquadra",
        "inviati": inviati,
        "falliti": falliti,
        "timestamp": datetime.now().isoformat(),
        "canale": "Telegram Broadcast"
    }
    if "telegramFeed" not in state or not isinstance(state["telegramFeed"], list):
        state["telegramFeed"] = []
    state["telegramFeed"].insert(0, feed_item)
    state["telegramFeed"] = state["telegramFeed"][:50]
    save_company_state_file(azienda_id, state)

    return JSONResponse(content={
        "ok": True,
        "inviati": inviati,
        "falliti": falliti,
        "totaleInviati": len(inviati),
        "totaleFalliti": len(falliti),
        "feed": feed_item
    })

@app.post("/api/raccolte/registra-manuale")
async def registra_carico_manuale(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)

    body = await request.json()
    now_iso = datetime.now().astimezone().isoformat(timespec="seconds")
    lot_code = f"car_{datetime.now().strftime('%y%m%d%H%M%S')}_{secrets.token_hex(2)}"

    nuovo_lotto = {
        "id": lot_code,
        "timestamp": now_iso,
        "campo": body.get("campo", "Campo 1"),
        "coltura": body.get("coltura", "Fragole"),
        "unita": int(body.get("unita", 1)),
        "contenitore": body.get("contenitore", "cassetta"),
        "kgStimati": float(body.get("kgStimati", 0)),
        "stato": "In Viaggio Verso Magazzino",
        "linguaRilevata": "Italiano",
        "operaio": body.get("operaio", "Caposquadra Campo"),
        "username": body.get("username", ""),
        "tipoCanale": body.get("tipoCanale", "text"),
        "testoTrascritto": body.get("messaggio", ""),
        "note": body.get("note", "Carico registrato da portale")
    }

    # Salva su DB persistente
    try:
        database.save_harvest_lot(nuovo_lotto, azienda_id=azienda_id)
    except Exception as e:
        print(f"[DB] Errore salvataggio lotto manuale: {e}")

    if "lottiRaccolto" not in state or not isinstance(state["lottiRaccolto"], list):
        state["lottiRaccolto"] = []
    state["lottiRaccolto"].insert(0, nuovo_lotto)

    feed_item = {
        "id": f"manual_{int(datetime.now().timestamp())}",
        "timestamp": now_iso,
        "role": ROLE_CAMPO,
        "sender": body.get("operaio", "Caposquadra"),
        "username": body.get("username", ""),
        "type": body.get("tipoCanale", "text"),
        "text": body.get("messaggio", f"Registrato carico: {nuovo_lotto['unita']} {nuovo_lotto['contenitore']} di {nuovo_lotto['coltura']}"),
        "aiSummary": f"Carico su {nuovo_lotto['campo']}: {nuovo_lotto['unita']} {nuovo_lotto['contenitore']} (~{nuovo_lotto['kgStimati']} kg)",
        "intent": "raccolto",
        "reply": "✅ Carico registrato correttamente.",
        "campo": nuovo_lotto["campo"],
        "prodotto": nuovo_lotto["coltura"],
        "quantita": f"{nuovo_lotto['unita']} {nuovo_lotto['contenitore']}",
        "kg": nuovo_lotto["kgStimati"]
    }
    try:
        database.save_telegram_feed_message(feed_item, azienda_id=azienda_id)
    except Exception as e:
        print(f"[DB] Errore salvataggio feed manuale: {e}")

    if "telegramFeed" not in state or not isinstance(state["telegramFeed"], list):
        state["telegramFeed"] = []
    state["telegramFeed"].insert(0, feed_item)

    save_company_state_file(azienda_id, state)
    return JSONResponse(content={"ok": True, "lotto": nuovo_lotto})

@app.post("/api/raccolte/modifica")
async def modifica_carico(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    body = await request.json()
    lot_id = body.get("id")
    if not lot_id:
        return JSONResponse({"ok": False, "error": "ID lotto mancante"}, status_code=400)
    
    # 1. Modifica nel Database persistente
    try:
        database.update_harvest_lot(lot_id, body, azienda_id=azienda_id)
    except Exception as e:
        print(f"[DB] Errore modifica lotto: {e}")
    
    # 2. Aggiorna mirror JSON
    state_file, _ = get_company_paths(azienda_id)
    if os.path.exists(state_file):
        try:
            with open(state_file, "r", encoding="utf-8") as f:
                c_data = json.load(f)
            for l in c_data.get("lottiRaccolto", []):
                if l.get("id") == lot_id:
                    if "unita" in body: l["unita"] = int(body["unita"])
                    if "contenitore" in body: l["contenitore"] = str(body["contenitore"])
                    if "kgStimati" in body: l["kgStimati"] = float(body["kgStimati"])
                    if "note" in body: l["note"] = str(body["note"])
                    break
            save_company_state_file(azienda_id, c_data)
        except Exception as e:
            print(f"[EDIT] Errore mirror json: {e}")
            
    return JSONResponse({"ok": True, "lotId": lot_id})

@app.post("/api/raccolte/elimina-singolo")
async def elimina_singolo_carico(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    body = await request.json()
    lot_id = body.get("id")
    if not lot_id:
        return JSONResponse({"ok": False, "error": "ID lotto mancante"}, status_code=400)
    
    # 1. Elimina dal Database persistente
    try:
        database.delete_harvest_lot(lot_id, azienda_id=azienda_id)
    except Exception as e:
        print(f"[DB] Errore cancellazione lotto: {e}")
    
    # 2. Elimina dal mirror JSON
    state_file, _ = get_company_paths(azienda_id)
    if os.path.exists(state_file):
        try:
            with open(state_file, "r", encoding="utf-8") as f:
                c_data = json.load(f)
            c_data["lottiRaccolto"] = [l for l in c_data.get("lottiRaccolto", []) if l.get("id") != lot_id]
            save_company_state_file(azienda_id, c_data)
        except Exception:
            pass
            
    return JSONResponse({"ok": True, "lotId": lot_id})

@app.post("/api/raccolte/svuota")
async def svuota_raccolte(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    try:
        body = await request.json()
        if not isinstance(body, dict):
            body = {}
    except Exception:
        body = {}

    campo = str(body.get("campo") or "").strip()
    field_id = str(body.get("fieldId") or "").strip()
    lot_ids = [str(x).strip() for x in (body.get("lotIds") or []) if str(x or "").strip()] if isinstance(body.get("lotIds"), list) else []

    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)

    if campo or lot_ids:
        try:
            database.clear_harvest_lots_for_field(campo, azienda_id=azienda_id, lot_ids=lot_ids)
        except Exception as e:
            print(f"[DB] Errore svuotamento campo {campo}: {e}")

        def _norm_f(val: Any) -> str:
            return str(val or "").strip().lower().replace(" ", "").lstrip("@")

        campo_norm = _norm_f(campo)
        field_id_norm = _norm_f(field_id)
        lot_id_set = set(lot_ids)

        def _should_remove_lot(l: Any) -> bool:
            if not isinstance(l, dict):
                return False
            if str(l.get("id") or "").strip() in lot_id_set:
                return True
            if campo_norm and _norm_f(l.get("campo") or l.get("fieldName")) == campo_norm:
                return True
            if field_id_norm and (_norm_f(l.get("fieldId")) == field_id_norm or _norm_f(l.get("campo")) == field_id_norm):
                return True
            return False

        state["lottiRaccolto"] = [l for l in state.get("lottiRaccolto", []) if not _should_remove_lot(l)]
        save_company_state_file(azienda_id, state)
        return JSONResponse(content={"ok": True, "campo": campo, "message": f"Registro carichi di {campo} svuotato"})

    # 1. Svuota il database persistente
    try:
        database.clear_all_harvest_lots(azienda_id=azienda_id)
    except Exception as e:
        print(f"[DB] Errore svuotamento DB: {e}")

    # 2. Svuota mirror JSON
    state["lottiRaccolto"] = []
    state["telegramFeed"] = []
    save_company_state_file(azienda_id, state)
    return JSONResponse(content={"ok": True, "message": "Registro carichi svuotato"})


@app.post("/api/raccolte/svuota-chat")
async def svuota_chat_raccolte(request: Request):
    user = get_current_company(request)
    azienda_id = user["id"] if user else "rossi"
    try:
        body = await request.json()
        if not isinstance(body, dict):
            body = {}
    except Exception:
        body = {}

    campo = str(body.get("campo") or "").strip()
    msg_ids = [str(x).strip() for x in (body.get("msgIds") or []) if str(x or "").strip()] if isinstance(body.get("msgIds"), list) else []
    timestamps = [str(x).strip() for x in (body.get("timestamps") or []) if str(x or "").strip()] if isinstance(body.get("timestamps"), list) else []

    deleted = 0
    try:
        deleted = database.clear_telegram_feed_messages(azienda_id=azienda_id, msg_ids=msg_ids, campo=campo)
    except Exception as e:
        print(f"[DB] Errore svuotamento chat Telegram: {e}")

    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    elif os.path.exists(TEMPLATE_STATE_PATH):
        with open(TEMPLATE_STATE_PATH, "r", encoding="utf-8") as f:
            state = json.load(f)

    if msg_ids or timestamps or campo:
        id_set = set(msg_ids)
        ts_set = set(timestamps)
        campo_norm = campo.lower().replace(" ", "").lstrip("@")

        def _should_remove_msg(m: Any) -> bool:
            if not isinstance(m, dict):
                return False
            if str(m.get("id") or "").strip() in id_set:
                return True
            if str(m.get("timestamp") or "").strip() in ts_set:
                return True
            if campo_norm:
                m_campo = str(m.get("campo") or "").strip().lower().replace(" ", "").lstrip("@")
                if m_campo and m_campo == campo_norm:
                    return True
            return False

        state["telegramFeed"] = [m for m in state.get("telegramFeed", []) if not _should_remove_msg(m)]
    else:
        state["telegramFeed"] = []

    save_company_state_file(azienda_id, state)
    return JSONResponse(content={"ok": True, "deleted": deleted, "campo": campo})

# Endpoint per generare link di invito personale monouso + link diretto WhatsApp
@app.post("/api/telegram/genera-invito-whatsapp")
async def api_genera_invito_whatsapp(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")

    azienda_id = user["id"]
    body = await request.json()
    nome = (body.get("nome") or "").strip()
    telefono_raw = (body.get("telefono") or "").strip()
    telefono_digits = normalize_phone_digits(telefono_raw)
    role_key = (body.get("roleKey") or "botCampo").strip()
    ruolo = (body.get("ruolo") or "").strip()
    campo_assegnato = (body.get("campoAssegnato") or "").strip()
    contact_id = str(body.get("contactId") or "").strip()
    contact_source = (body.get("contactSource") or "personale").strip()

    if role_key not in ("botCampo", "botMagazzino", "botCommerciale", "botTitolare"):
        raise HTTPException(status_code=400, detail="Canale bot non valido")
    if not nome:
        raise HTTPException(status_code=400, detail="Inserisci il nome del collaboratore da invitare")

    state_file, _ = get_company_paths(azienda_id)
    with open(state_file, "r", encoding="utf-8") as f:
        state = json.load(f)

    tb = state.setdefault("telegramBots", {})
    central_cfg = tb.get("botCentrale") if isinstance(tb.get("botCentrale"), dict) else {}
    role_cfg = tb.get(role_key) if isinstance(tb.get(role_key), dict) else {}
    bot_cfg = central_cfg if ((central_cfg.get("token") or "").strip() or (central_cfg.get("name") or "").strip()) else get_central_bot_config(state)
    bot_handle = (bot_cfg.get("name") or role_cfg.get("name") or "").strip().lstrip("@")
    bot_token = (bot_cfg.get("token") or role_cfg.get("token") or "").strip()

    # Se manca lo username del bot ma c'è il token, recuperalo automaticamente da Telegram getMe
    if not bot_handle and bot_token and ":" in bot_token:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                me_res = await client.get(f"https://api.telegram.org/bot{bot_token}/getMe")
                me_data = me_res.json()
                if me_data.get("ok") and me_data.get("result", {}).get("username"):
                    bot_handle = me_data["result"]["username"]
                    tb.setdefault("botCentrale", {})["name"] = "@" + bot_handle
        except Exception:
            pass

    if not bot_handle:
        raise HTTPException(
            status_code=400,
            detail="Configura prima lo username (o il Token) del Bot Telegram Centrale in Configurazione Canale Telegram."
        )

    # Determina il reparto coerente con roleKey
    rep_map = {
        "botCampo": "campo",
        "botMagazzino": "magazzino",
        "botCommerciale": "ordini",
        "botTitolare": "supervisore",
    }
    reparto = (body.get("reparto") or rep_map[role_key]).strip().lower()
    if not ruolo:
        ruolo = {
            "botCampo": "Caposquadra Raccolta",
            "botMagazzino": "Addetto Magazzino",
            "botCommerciale": "Addetto Spedizioni & Vendite",
            "botTitolare": "Supervisore / Gestione",
        }[role_key]

    # Assicura che il collaboratore sia presente/aggiornato nello stato aziendale (e rimosso da eventuali revokedContacts)
    person_id = contact_id
    if reparto in ("supervisore", "titolare", "direzione") and contact_source != "personale":
        sup_list = tb.setdefault("supervisori", [])
        found = None
        for s in sup_list:
            if (person_id and str(s.get("id") or "") == person_id) or (telefono_digits and phones_match(s.get("telefono"), telefono_digits)):
                found = s
                break
        if found:
            found["nome"] = nome
            found["ruolo"] = ruolo
            if telefono_raw:
                found["telefono"] = telefono_raw
            found["attivo"] = True
            person_id = str(found.get("id") or person_id)
        else:
            person_id = person_id or f"sup_{int(datetime.now().timestamp())}"
            sup_list.append({
                "id": person_id,
                "nome": nome,
                "ruolo": ruolo,
                "reparto": "supervisore",
                "telefono": telefono_raw,
                "telegramUsername": "",
                "telegramChatId": "",
                "attivo": True,
                "isSupervisor": True,
            })
    else:
        pers_list = state.setdefault("personale", [])
        found = None
        if person_id:
            for p in pers_list:
                if isinstance(p, dict) and str(p.get("id") or "") == person_id:
                    found = p
                    break
        if not found and telefono_digits:
            for p in pers_list:
                if isinstance(p, dict) and _person_matches_role_key(p, role_key) and phones_match(p.get("telefono"), telefono_digits):
                    if reparto != "campo" or not campo_assegnato or str(p.get("campoAssegnato") or p.get("assegnazione") or "").strip().lower() == campo_assegnato.strip().lower():
                        found = p
                        break
        if found:
            found["nome"] = nome
            found["reparto"] = reparto
            found["ruolo"] = ruolo
            if telefono_raw:
                found["telefono"] = telefono_raw
            if campo_assegnato:
                found["campoAssegnato"] = campo_assegnato
                found["assegnazione"] = campo_assegnato
            found["attivo"] = True
            found.pop("canaleRevocato", None)
            person_id = str(found.get("id") or person_id)
        else:
            person_id = person_id or f"pers_{int(datetime.now().timestamp())}"
            new_p = {
                "id": person_id,
                "reparto": reparto,
                "nome": nome,
                "ruolo": ruolo,
                "telegramUsername": "",
                "telegramChatId": "",
                "assegnazione": campo_assegnato or ("Magazzino Centrale" if reparto == "magazzino" else ("Ufficio Spedizioni" if reparto == "ordini" else "Campo Generale")),
                "campoAssegnato": campo_assegnato if reparto == "campo" else "",
                "telefono": telefono_raw,
                "attivo": True,
                "note": "Invitato tramite WhatsApp",
            }
            pers_list.append(new_p)
        # Sincronizza capisquadra se reparto campo
        state["capisquadra"] = [p for p in pers_list if isinstance(p, dict) and p.get("reparto") == "campo"]

    # Rimuovi eventuale vecchio blocco in revokedContacts per questo canale/contatto/telefono
    if isinstance(tb.get("revokedContacts"), list):
        tb["revokedContacts"] = [
            r for r in tb["revokedContacts"]
            if not (
                isinstance(r, dict)
                and (not r.get("roleKey") or r.get("roleKey") == role_key)
                and (
                    (person_id and str(r.get("contactId") or "") == person_id)
                    or (telefono_digits and phones_match(r.get("telefono"), telefono_digits))
                )
            )
        ]

    save_company_state_file(azienda_id, state)

    # Genera codice invito monouso (valido 24 ore)
    inv_code = "inv_" + secrets.token_hex(5)
    expires_iso = (datetime.utcnow() + timedelta(hours=24)).isoformat()
    database.create_telegram_invite(
        code=inv_code,
        azienda_id=azienda_id,
        role_key=role_key,
        nome=nome,
        telefono=telefono_digits,
        ruolo=ruolo,
        campo_assegnato=campo_assegnato,
        contact_id=person_id,
        contact_source=contact_source,
        created_by=user.get("username", ""),
        expires_at_iso=expires_iso,
    )

    invite_url = f"https://t.me/{bot_handle}?start={inv_code}"
    cp = state.get("companyProfile") if isinstance(state.get("companyProfile"), dict) else {}
    company_name = (
        str(cp.get("ragioneSociale") or "").strip()
        or str(cp.get("denominazione") or "").strip()
        or str(cp.get("nomeAzienda") or "").strip()
        or str(cp.get("nome") or "").strip()
        or str(user.get("nome") or "").strip()
        or "AiGrario"
    )
    nome_short_inv = _format_short_person_name(nome)
    channel_labels = {
        "botCampo": "Canale Campo & Raccolta",
        "botMagazzino": "Canale Magazzino & Pesatura",
        "botCommerciale": "Canale Commerciale & Spedizioni",
        "botTitolare": "Canale Direzione & Supervisione",
    }
    ch_label = channel_labels[role_key]
    dest_part = f" ({campo_assegnato})" if campo_assegnato else ""
    verify_step = (
        "2) Premi AVVIA (/start) per attivarti subito."
    )
    custom_text = (body.get("customText") or "").strip()
    if not custom_text and isinstance(tb.get("customInviteTexts"), dict):
        custom_text = str(tb["customInviteTexts"].get(role_key) or "").strip()

    if custom_text:
        rendered = (
            custom_text
            .replace("{nome}", nome_short_inv)
            .replace("{azienda}", company_name)
            .replace("{canale}", ch_label)
            .replace("{campo}", campo_assegnato or "")
            .replace("{ruolo}", ruolo)
        )
        # Se il testo personalizzato non cita già il campo/postazione assegnata, specificalo chiaramente
        extra_dest = ""
        if campo_assegnato and campo_assegnato.lower() not in rendered.lower():
            extra_dest = f"\n📍 Assegnazione: {campo_assegnato} — {ruolo}"
        if "{link}" in rendered:
            msg_text = rendered.replace("{link}", invite_url) + extra_dest
        else:
            msg_text = f"{rendered}{extra_dest}\n\n{invite_url}"
    else:
        msg_text = (
            f"Ciao {nome_short_inv}! 👋\n"
            f"{company_name} ti ha abilitato su AiGrario ({ch_label}{dest_part} — {ruolo}).\n\n"
            f"Per collegarti subito:\n"
            f"1) Apri questo link su Telegram: {invite_url}\n"
            f"{verify_step}\n\n"
            f"(Link personale monouso valido 24 ore)"
        )

    from urllib.parse import quote
    wa_url = f"https://wa.me/{telefono_digits}?text={quote(msg_text)}" if telefono_digits else f"https://wa.me/?text={quote(msg_text)}"

    # Se l'azienda ha WhatsApp collegato via QR Code sul bridge, invia direttamente senza passare da WhatsApp Web
    send_direct = body.get("sendDirect", True)
    sent_directly = False
    wa_connected = False
    direct_from_phone = None
    direct_error = None

    if send_direct and telefono_digits:
        wa_status = await _wa_bridge_request("GET", f"/status/{azienda_id}", timeout=4.0)
        if wa_status.get("ok") and wa_status.get("data", {}).get("connected"):
            wa_connected = True
            direct_from_phone = wa_status["data"].get("phone")
            send_res = await _wa_bridge_request(
                "POST",
                f"/send/{azienda_id}",
                payload={"phone": telefono_digits, "text": msg_text},
                timeout=20.0,
            )
            if send_res.get("ok") and send_res.get("data", {}).get("success"):
                sent_directly = True
            else:
                direct_error = send_res.get("error") or "Errore durante l'invio diretto su WhatsApp."

    return {
        "success": True,
        "code": inv_code,
        "personId": person_id,
        "botUsername": "@" + bot_handle,
        "inviteUrl": invite_url,
        "whatsappUrl": wa_url,
        "messageText": msg_text,
        "waConnected": wa_connected,
        "sentDirectly": sent_directly,
        "directFromPhone": direct_from_phone,
        "directError": direct_error,
    }


# --- WHATSAPP BRIDGE MULTI-TENANT (QR CODE + INVIO DIRETTO SENZA WHATSAPP WEB) ---
WA_BRIDGE_URL = os.environ.get("WA_BRIDGE_URL", "http://127.0.0.1:8091").rstrip("/")
WA_BRIDGE_SECRET = os.environ.get("WA_BRIDGE_SECRET", "").strip()


async def _wa_bridge_request(method: str, path: str, payload: dict = None, timeout: float = 15.0) -> dict:
    headers = {"Content-Type": "application/json"}
    if WA_BRIDGE_SECRET:
        headers["X-WA-Secret"] = WA_BRIDGE_SECRET
    url = f"{WA_BRIDGE_URL}{path}"
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            if method.upper() == "GET":
                resp = await client.get(url, headers=headers)
            else:
                resp = await client.post(url, headers=headers, json=(payload or {}))
        try:
            data = resp.json()
        except Exception:
            data = {"raw": resp.text}
        if 200 <= resp.status_code < 300:
            return {"ok": True, "status": resp.status_code, "data": data}
        return {"ok": False, "status": resp.status_code, "error": data.get("error") or f"HTTP {resp.status_code}", "data": data}
    except Exception as e:
        return {"ok": False, "status": 503, "error": f"Servizio WhatsApp Bridge non raggiungibile ({e})"}


def _ensure_whatsapp_owner_supervisor(azienda_id: str, phone_raw: str, push_name: str = "") -> list:
    """
    Quando un'azienda collega il proprio account WhatsApp via QR Code,
    registra automaticamente quel numero tra i Supervisori Autorizzati se non è già presente.
    """
    phone_digits = normalize_phone_digits(phone_raw)
    if not phone_digits:
        return []
    try:
        state_file, _ = get_company_paths(azienda_id)
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
        tb = state.setdefault("telegramBots", {})
        sups = tb.setdefault("supervisori", [])
        if not isinstance(sups, list):
            sups = []
            tb["supervisori"] = sups

        found = None
        for s in sups:
            if isinstance(s, dict) and phones_match(s.get("telefono"), phone_digits):
                found = s
                break

        changed = False
        tit_chat_id = str((tb.get("botTitolare") or {}).get("chatId") or "").strip()
        if found:
            if not found.get("fromWhatsAppQR"):
                found["fromWhatsAppQR"] = True
                changed = True
            if tit_chat_id and not str(found.get("telegramChatId") or found.get("chatId") or "").strip():
                found["telegramChatId"] = tit_chat_id
                found["chatId"] = tit_chat_id
                changed = True
        else:
            revoked_list = tb.get("revokedContacts") if isinstance(tb.get("revokedContacts"), list) else []
            wa_sup_id = f"sup_wa_{phone_digits}"
            already_revoked = any(
                isinstance(r, dict)
                and (not r.get("roleKey") or r.get("roleKey") == "botTitolare")
                and (
                    (r.get("telefono") and phones_match(r.get("telefono"), phone_digits))
                    or str(r.get("contactId") or "").strip() == wa_sup_id
                )
                for r in revoked_list
            )
            if already_revoked:
                return sups
            # Se il numero è già presente in personale con un ruolo non-Titolare, non auto-promuoverlo a Titolare
            pers_list = state.get("personale") if isinstance(state.get("personale"), list) else []
            if any(
                isinstance(p, dict)
                and phones_match(p.get("telefono"), phone_digits)
                and infer_role_from_person(p) != ROLE_TITOLARE
                for p in pers_list
            ):
                return sups
            owner_handle = str(tb.get("ownerTelegram") or "").strip().lstrip("@")
            sups.insert(0, {
                "id": f"sup_wa_{phone_digits}",
                "nome": (push_name or "Titolare").strip(),
                "ruolo": "Titolare / Supervisore (WhatsApp)",
                "reparto": "supervisore",
                "telefono": "+" + phone_digits,
                "telegramUsername": owner_handle,
                "telegramChatId": tit_chat_id,
                "chatId": tit_chat_id,
                "attivo": True,
                "isSupervisor": True,
                "fromWhatsAppQR": True,
            })
            changed = True

        if changed:
            save_company_state_file(azienda_id, state)
        return sups
    except Exception as e:
        print(f"[WA] Errore auto-registrazione supervisore per {azienda_id}: {e}")
        return []


@app.get("/api/whatsapp/status")
async def api_whatsapp_status(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    res = await _wa_bridge_request("GET", f"/status/{user['id']}", timeout=6.0)
    if not res["ok"]:
        return {
            "status": "unavailable",
            "connected": False,
            "qrDataUrl": None,
            "phone": None,
            "pushName": None,
            "error": res.get("error") or "Bridge WhatsApp non attivo",
        }
    data = dict(res["data"] or {})
    if data.get("connected") and data.get("phone"):
        sups = _ensure_whatsapp_owner_supervisor(user["id"], data.get("phone"), data.get("pushName") or "")
        if sups:
            data["supervisori"] = sups
    return data


@app.post("/api/whatsapp/connect")
async def api_whatsapp_connect(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    try:
        body = await request.json()
    except Exception:
        body = {}
    res = await _wa_bridge_request("POST", f"/connect/{user['id']}", payload={"forceNew": bool(body.get("forceNew"))}, timeout=16.0)
    if not res["ok"]:
        raise HTTPException(status_code=res.get("status", 503), detail=res.get("error") or "Errore avvio sessione WhatsApp")
    data = dict(res["data"] or {})
    if data.get("connected") and data.get("phone"):
        sups = _ensure_whatsapp_owner_supervisor(user["id"], data.get("phone"), data.get("pushName") or "")
        if sups:
            data["supervisori"] = sups
    return data


@app.post("/api/whatsapp/disconnect")
async def api_whatsapp_disconnect(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    res = await _wa_bridge_request("POST", f"/disconnect/{user['id']}", payload={}, timeout=10.0)
    if not res["ok"]:
        raise HTTPException(status_code=res.get("status", 503), detail=res.get("error") or "Errore disconnessione WhatsApp")
    return res["data"]


@app.post("/api/telegram/supervisori")
async def api_save_supervisori(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    azienda_id = user["id"]
    body = await request.json()
    supervisori = body.get("supervisori")
    if not isinstance(supervisori, list):
        raise HTTPException(status_code=400, detail="Formato supervisori non valido")

    state_file, _ = get_company_paths(azienda_id)
    with open(state_file, "r", encoding="utf-8") as f:
        state = json.load(f)
    tb = state.setdefault("telegramBots", {})
    old_sups = [s for s in tb.get("supervisori", []) if isinstance(s, dict)]
    new_ids = {str(s.get("id") or "") for s in supervisori if isinstance(s, dict) and s.get("id")}
    removed_sups = [s for s in old_sups if s.get("id") and str(s.get("id")) not in new_ids]
    if removed_sups:
        rev_list = tb.setdefault("revokedContacts", [])
        if not isinstance(rev_list, list):
            rev_list = []
            tb["revokedContacts"] = rev_list
        now_rev_iso = datetime.now().astimezone().isoformat(timespec="seconds")
        for rem in removed_sups:
            rem_chat = str(rem.get("telegramChatId") or rem.get("chatId") or "").strip()
            rem_user = str(rem.get("telegramUsername") or rem.get("username") or "").strip().lstrip("@").lower()
            rem_tel = str(rem.get("telefono") or "").strip()
            rem_id = str(rem.get("id") or "").strip()
            rem_nome = str(rem.get("nome") or "").strip()

            if rem_chat:
                if isinstance(tb.get("botTitolare"), dict) and str(tb["botTitolare"].get("chatId") or "").strip() == rem_chat:
                    tb["botTitolare"]["chatId"] = ""
                if isinstance(tb.get("botCentrale"), dict) and str(tb["botCentrale"].get("chatId") or "").strip() == rem_chat:
                    tb["botCentrale"]["chatId"] = ""
            if rem_user and str(tb.get("ownerTelegram") or "").strip().lstrip("@").lower() == rem_user:
                tb["ownerTelegram"] = ""

            exists_rev = any(
                isinstance(r, dict)
                and str(r.get("roleKey") or "") == "botTitolare"
                and (
                    (rem_id and str(r.get("contactId") or "").strip() == rem_id)
                    or (rem_chat and str(r.get("chatId") or "").strip() == rem_chat)
                    or (rem_tel and r.get("telefono") and phones_match(r.get("telefono"), rem_tel))
                )
                for r in rev_list
            )
            if not exists_rev:
                rev_list.append({
                    "contactId": rem_id,
                    "nome": rem_nome,
                    "username": rem_user,
                    "telefono": rem_tel,
                    "chatId": rem_chat,
                    "roleKey": "botTitolare",
                    "revokedAt": now_rev_iso,
                })
    tb["supervisori"] = supervisori
    save_company_state_file(azienda_id, state)
    notified = await _notify_telegram_role_removed(state, removed_sups, forced_reparto="supervisore") if removed_sups else []
    return {"success": True, "supervisori": supervisori, "notifiedRemoved": notified}


BOT_BRANDING_META = {
    "botCentrale": {
        "suffix": "AiGrario",
        "avatar": "bot_centrale.jpg",
        "short_desc": "Bot Centrale AiGrario di {company} • Campo, Magazzino, Commerciale e Direzione con riconoscimento ruolo",
        "desc": (
            "🤖 Bot Ufficiale Aziendale — {company}\n\n"
            "Un unico canale intelligente che riconosce automaticamente il tuo ruolo aziendale:\n"
            "🌾 Campo & Raccolta • 📦 Magazzino & Bilancia • 💼 Commerciale & Ordini • 👑 Direzione\n\n"
            "Premi AVVIA per attivare il tuo accesso personale."
        ),
        "commands": [
            {"command": "start", "description": "Avvia il bot e verifica il tuo ruolo"},
            {"command": "riepilogo", "description": "Riepilogo giornata (solo Direzione / Titolare)"},
        ],
    },
    "botCampo": {
        "suffix": "Campo",
        "avatar": "bot_campo.jpg",
        "short_desc": "Canale Campo & Raccolta di {company} • Carichi vocali e testuali in tempo reale (AiGrario)",
        "desc": (
            "🌾 Canale Ufficiale Campo & Raccolta — {company}\n\n"
            "Invia una nota vocale o un messaggio per registrare in tempo reale i carichi di raccolta dal campo (in qualsiasi lingua).\n\n"
            "Premi AVVIA per attivare il tuo accesso personale."
        ),
        "commands": [
            {"command": "start", "description": "Verifica accesso e stato campo"},
        ],
    },
    "botMagazzino": {
        "suffix": "Magazzino",
        "avatar": "bot_magazzino.jpg",
        "short_desc": "Canale Magazzino & Pesatura di {company} • Bilancia, scarico camion e celle frigo (AiGrario)",
        "desc": (
            "📦 Canale Ufficiale Magazzino & Pesatura — {company}\n\n"
            "Registra con un vocale o un messaggio le pesature in ingresso dai campi, lo scarico camion e lo stoccaggio in cella frigo.\n\n"
            "Premi AVVIA per attivare il tuo accesso personale."
        ),
        "commands": [
            {"command": "start", "description": "Verifica accesso canale magazzino"},
        ],
    },
    "botCommerciale": {
        "suffix": "Commerciale",
        "avatar": "bot_commerciale.jpg",
        "short_desc": "Canale Commerciale & Spedizioni di {company} • Ordini B2B, pedane e partenze (AiGrario)",
        "desc": (
            "💼 Canale Ufficiale Commerciale & Spedizioni — {company}\n\n"
            "Gestisci ordini clienti B2B, preparazione pedane e spedizioni in uscita tramite messaggi o note vocali.\n\n"
            "Premi AVVIA per attivare il tuo accesso personale."
        ),
        "commands": [
            {"command": "start", "description": "Verifica accesso canale commerciale"},
        ],
    },
    "botTitolare": {
        "suffix": "Direzione",
        "avatar": "bot_titolare.jpg",
        "short_desc": "Canale Titolare & Direzione di {company} • Monitoraggio live e riepiloghi giornalieri (AiGrario)",
        "desc": (
            "👑 Canale Ufficiale Titolare & Direzione — {company}\n\n"
            "Ricevi in tempo reale i carichi dai campi, le pesature di magazzino, gli ordini in ingresso, le spedizioni e gli avvisi. "
            "Scrivi o dì \"Riepilogo\" in qualsiasi momento per il punto della giornata.\n\n"
            "Premi AVVIA per attivare il canale."
        ),
        "commands": [
            {"command": "riepilogo", "description": "Ricevi il riepilogo completo della giornata"},
            {"command": "start", "description": "Stato attivazione canale Direzione"},
        ],
    },
}


def _resolve_company_brand_name(azienda_id: str, user: Optional[dict] = None) -> str:
    try:
        state_file, _ = get_company_paths(azienda_id)
        if os.path.exists(state_file):
            with open(state_file, "r", encoding="utf-8") as f:
                st = json.load(f)
            cp = st.get("companyProfile") if isinstance(st.get("companyProfile"), dict) else {}
            rag = str(cp.get("ragioneSociale") or "").strip()
            if rag:
                return rag
    except Exception:
        pass
    if isinstance(user, dict) and str(user.get("nome") or "").strip():
        return str(user["nome"]).strip()
    return "AiGrario"


def _infer_role_key_for_token(azienda_id: str, token: str) -> str:
    try:
        state_file, _ = get_company_paths(azienda_id)
        if os.path.exists(state_file):
            with open(state_file, "r", encoding="utf-8") as f:
                st = json.load(f)
            tb = st.get("telegramBots") if isinstance(st.get("telegramBots"), dict) else {}
            for rk in ("botCentrale", "botCampo", "botMagazzino", "botCommerciale", "botTitolare"):
                cfg = tb.get(rk)
                if isinstance(cfg, dict) and str(cfg.get("token") or "").strip() == token:
                    return rk
    except Exception:
        pass
    return ""


async def sync_telegram_bot_branding(token: str, role_key: str, company_name: str) -> dict:
    """
    Aggiorna automaticamente su Telegram nome visualizzato, descrizione iniziale,
    descrizione breve (bio), comandi e foto profilo (icona AiGrario) del bot.
    """
    meta = BOT_BRANDING_META.get(role_key)
    if not meta or not token or ":" not in token:
        return {"applied": False, "reason": "role_or_token_missing"}

    clean_company = (company_name or "AiGrario").strip()
    display_name = clean_company[:64]
    short_desc = f"Automazione Centrale AiGrario per l'azienda {clean_company}"[:120]
    desc = f"Automazione Centrale AiGrario per l'azienda {clean_company}"[:512]
    avatar_path = os.path.join(BASE_DIR, "bot_avatars", meta["avatar"])

    results = {
        "applied": True,
        "roleKey": role_key,
        "displayName": display_name,
        "nameOk": False,
        "descOk": False,
        "shortDescOk": False,
        "photoOk": False,
        "commandsOk": False,
        "errors": [],
    }
    base_api = f"https://api.telegram.org/bot{token}"

    async with httpx.AsyncClient(timeout=15.0) as client:
        # 1. Nome visualizzato
        try:
            r = await client.post(f"{base_api}/setMyName", json={"name": display_name})
            d = r.json()
            results["nameOk"] = bool(d.get("ok"))
            if not results["nameOk"]:
                results["errors"].append(f"setMyName: {d.get('description', 'err')}")
        except Exception as e:
            results["errors"].append(f"setMyName: {e}")

        # 2. Descrizione schermata iniziale
        try:
            r = await client.post(f"{base_api}/setMyDescription", json={"description": desc})
            d = r.json()
            results["descOk"] = bool(d.get("ok"))
            if not results["descOk"]:
                results["errors"].append(f"setMyDescription: {d.get('description', 'err')}")
        except Exception as e:
            results["errors"].append(f"setMyDescription: {e}")

        # 3. Bio breve / anteprima condivisione
        try:
            r = await client.post(f"{base_api}/setMyShortDescription", json={"short_description": short_desc})
            d = r.json()
            results["shortDescOk"] = bool(d.get("ok"))
            if not results["shortDescOk"]:
                results["errors"].append(f"setMyShortDescription: {d.get('description', 'err')}")
        except Exception as e:
            results["errors"].append(f"setMyShortDescription: {e}")

        # 4. Comandi rapidi
        try:
            r = await client.post(f"{base_api}/setMyCommands", json={"commands": meta["commands"]})
            d = r.json()
            results["commandsOk"] = bool(d.get("ok"))
        except Exception as e:
            results["errors"].append(f"setMyCommands: {e}")

        # 5. Foto profilo / Icona identificativa del bot
        if os.path.exists(avatar_path):
            try:
                with open(avatar_path, "rb") as img_f:
                    img_bytes = img_f.read()
                avatar_mime = "image/png" if meta["avatar"].lower().endswith(".png") else "image/jpeg"
                r = await client.post(
                    f"{base_api}/setMyProfilePhoto",
                    data={"photo": json.dumps({"type": "static", "photo": "attach://bot_avatar"})},
                    files={"bot_avatar": (meta["avatar"], img_bytes, avatar_mime)},
                )
                d = r.json()
                results["photoOk"] = bool(d.get("ok"))
                if not results["photoOk"]:
                    results["errors"].append(f"setMyProfilePhoto: {d.get('description', 'err')}")
            except Exception as e:
                results["errors"].append(f"setMyProfilePhoto: {e}")
        else:
            results["errors"].append(f"avatar_missing: {meta['avatar']}")

    return results


@app.post("/api/telegram/applica-identita")
async def api_applica_identita_bot(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")

    body = await request.json()
    role_key = str(body.get("roleKey") or "").strip()
    token = str(body.get("token") or "").strip()
    azienda_id = user["id"]
    company_name = _resolve_company_brand_name(azienda_id, user)

    state_file, _ = get_company_paths(azienda_id)
    state = {}
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            state = json.load(f)
    tb = state.get("telegramBots") if isinstance(state.get("telegramBots"), dict) else {}

    if role_key == "all":
        summary = {}
        seen_toks = set()
        for rk in ("botCentrale", "botCampo", "botMagazzino", "botCommerciale", "botTitolare"):
            tok = str((tb.get(rk) or {}).get("token") or "").strip()
            if tok and ":" in tok and tok not in seen_toks:
                seen_toks.add(tok)
                summary[rk] = await sync_telegram_bot_branding(tok, rk, company_name)
        return {"success": True, "companyName": company_name, "results": summary}

    if role_key not in BOT_BRANDING_META:
        raise HTTPException(status_code=400, detail="Canale bot non valido")

    if not token:
        token = str((tb.get(role_key) or {}).get("token") or "").strip()
    if not token or ":" not in token:
        raise HTTPException(status_code=400, detail="Token Telegram non valido")

    branding = await sync_telegram_bot_branding(token, role_key, company_name)
    ok_any = branding.get("nameOk") or branding.get("descOk") or branding.get("photoOk")
    return {"success": bool(ok_any), "companyName": company_name, "branding": branding}


# Endpoint per attivare il Webhook su Telegram con 1 clic (+ sincronizzazione automatica identità bot)
@app.post("/api/telegram/attiva-webhook")
async def attiva_telegram_webhook(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    
    body = await request.json()
    token = body.get("token", "").strip()
    role_key = str(body.get("roleKey") or "").strip()
    if not token or ":" not in token:
        raise HTTPException(status_code=400, detail="Token Telegram non valido")
    if role_key not in BOT_BRANDING_META:
        role_key = _infer_role_key_for_token(user["id"], token) or "botCentrale"

    # Sincronizza il token centrale anche nello stato aziendale e nel registry per il routing webhook
    try:
        state_file, _ = get_company_paths(user["id"])
        with open(state_file, "r", encoding="utf-8") as f:
            st_wh = json.load(f)
        tb_wh = st_wh.setdefault("telegramBots", {})
        cur_wh = dict(tb_wh.get(role_key) or {})
        cur_wh["token"] = token
        cur_wh["active"] = True
        cur_wh["webhookActive"] = True
        tb_wh[role_key] = cur_wh
        save_company_state_file(user["id"], st_wh)

        reg = load_registry()
        az_reg = (reg.get("aziende") or {}).get(user["id"])
        if isinstance(az_reg, dict):
            az_reg[f"{role_key}Token"] = token
            if role_key == "botCentrale":
                az_reg["botCentraleToken"] = token
            save_registry(reg)
    except Exception as e:
        print(f"[TELEGRAM] Nota sync token webhook: {e}")
    
    # URL pubblico dell'app (priorità: esplicito -> env PUBLIC_BASE_URL -> proxy X-Forwarded -> request.base_url)
    fwd_host = request.headers.get("x-forwarded-host", "").split(",")[0].strip()
    fwd_proto = request.headers.get("x-forwarded-proto", "https").split(",")[0].strip()
    env_public = os.environ.get("PUBLIC_BASE_URL", "").strip().rstrip("/")
    if body.get("appUrl"):
        base_url = body.get("appUrl").strip().rstrip("/")
    elif env_public:
        base_url = env_public
    elif fwd_host:
        base_url = f"{fwd_proto}://{fwd_host}".rstrip("/")
    else:
        base_url = str(request.base_url).rstrip("/")
    if base_url.startswith("http://") and "localhost" not in base_url and "127.0.0.1" not in base_url:
        base_url = base_url.replace("http://", "https://")
    
    webhook_url = f"{base_url}/api/webhook/telegram/{token}"
    set_url = f"https://api.telegram.org/bot{token}/setWebhook?url={webhook_url}"
    
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.get(set_url)
            data = res.json()
            if data.get("ok"):
                branding = None
                if role_key in BOT_BRANDING_META:
                    company_name = _resolve_company_brand_name(user["id"], user)
                    branding = await sync_telegram_bot_branding(token, role_key, company_name)
                return {
                    "success": True,
                    "webhook_url": webhook_url,
                    "telegram_resp": data,
                    "branding": branding,
                }
            else:
                return {"success": False, "error": data.get("description", "Errore impostazione webhook")}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore di connessione a Telegram: {e}")

# --- HEALTHCHECK PER RENDER ---
@app.get("/health")
async def health():
    return {"status": "ok"}
