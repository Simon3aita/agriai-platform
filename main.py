import json
import os
import shutil
from datetime import datetime, timedelta
from typing import Optional
from fastapi import FastAPI, Request, Response, HTTPException, Depends, Header
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import passlib.hash as pwd_context
from jose import jwt, JWTError

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
AZIENDE_DATA_DIR = os.path.join(BASE_DIR, "aziende_data")
REGISTRY_PATH = os.path.join(BASE_DIR, "aziende_registry.json")

# Variabili d'ambiente configurabili su Render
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
                "password_hash": pwd_context.bcrypt.hash("rossi2026"),
                "createdAt": datetime.now().strftime("%Y-%m-%d %H:%M"),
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

def get_company_paths(azienda_id: str):
    cdir = os.path.join(AZIENDE_DATA_DIR, azienda_id)
    os.makedirs(cdir, exist_ok=True)
    state_file = os.path.join(cdir, "dati_azienda_agriagent.json")
    planting_file = os.path.join(cdir, "parametri_piantumazione.json")
    if not os.path.exists(state_file) and os.path.exists(TEMPLATE_STATE_PATH):
        shutil.copy(TEMPLATE_STATE_PATH, state_file)
    if not os.path.exists(planting_file) and os.path.exists(TEMPLATE_PLANTING_PATH):
        shutil.copy(TEMPLATE_PLANTING_PATH, planting_file)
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
        return reg.get("aziende", {}).get(azienda_id)
    except JWTError:
        return None

app = FastAPI(title="AgriAi Enterprise Platform")

# Monta file statici per le cartelle della dashboard
if os.path.exists(os.path.join(BASE_DIR, "settori_dashboard")):
    app.mount("/settori_dashboard", StaticFiles(directory=os.path.join(BASE_DIR, "settori_dashboard")), name="settori")

class LoginRequest(BaseModel):
    username: str
    password: str

class CreateCompanyRequest(BaseModel):
    id: str
    nome: str
    username: str
    password: str
    botCampoToken: Optional[str] = ""
    botMagazzinoToken: Optional[str] = ""

# --- ROTTE PAGINE WEB ---

@app.get("/", response_class=HTMLResponse)
@app.get("/dashboard", response_class=HTMLResponse)
async def serve_dashboard(request: Request):
    user = get_current_company(request)
    if not user:
        return RedirectResponse(url="/login")
    dash_path = os.path.join(BASE_DIR, "dashboard_titolare.html")
    if os.path.exists(dash_path):
        with open(dash_path, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    return HTMLResponse("<h1>Dashboard non trovata</h1>", status_code=404)

@app.get("/login", response_class=HTMLResponse)
async def serve_login(request: Request):
    user = get_current_company(request)
    if user:
        return RedirectResponse(url="/")
    login_path = os.path.join(BASE_DIR, "login.html")
    with open(login_path, "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read())

@app.get("/superadmin", response_class=HTMLResponse)
async def serve_superadmin():
    sa_path = os.path.join(BASE_DIR, "superadmin.html")
    with open(sa_path, "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read())

# --- API AUTENTICAZIONE ---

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
    if not pwd_context.bcrypt.verify(data.password, pwd_hash):
        raise HTTPException(status_code=401, detail="Nome utente o password errati")
    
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
    if not x_master_key or x_master_key != SUPERADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Password SuperAdmin non valida")
    reg = load_registry()
    aziende_list = []
    for az_id, az in reg.get("aziende", {}).items():
        aziende_list.append({
            "id": az["id"],
            "nome": az["nome"],
            "username": az["username"],
            "createdAt": az.get("createdAt", "-")
        })
    return {"aziende": aziende_list}

@app.post("/api/superadmin/crea-azienda")
async def api_superadmin_create(data: CreateCompanyRequest, x_master_key: Optional[str] = Header(None)):
    if not x_master_key or x_master_key != SUPERADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Password SuperAdmin non valida")
    
    reg = load_registry()
    cid = data.id.strip().lower()
    if not cid or not cid.isalnum():
        raise HTTPException(status_code=400, detail="L'ID azienda deve contenere solo caratteri alfanumerici senza spazi")
    
    if cid in reg.get("aziende", {}):
        raise HTTPException(status_code=400, detail=f"L'azienda con ID '{cid}' esiste già")
    
    # Inizializza i file isolati per la nuova azienda
    c_state, c_plant = get_company_paths(cid)
    
    new_az = {
        "id": cid,
        "nome": data.nome.strip(),
        "username": data.username.strip(),
        "password_hash": pwd_context.bcrypt.hash(data.password),
        "botCampoToken": data.botCampoToken.strip() if data.botCampoToken else "",
        "botMagazzinoToken": data.botMagazzinoToken.strip() if data.botMagazzinoToken else "",
        "createdAt": datetime.now().strftime("%Y-%m-%d %H:%M")
    }
    
    reg["aziende"][cid] = new_az
    save_registry(reg)
    return {"success": True, "azienda": new_az["nome"], "id": cid}

# --- API STATO GESTIONALE ISOLATO PER AZIENDA ---

@app.get("/api/state")
async def get_state(request: Request):
    user = get_current_company(request)
    if not user:
        raise HTTPException(status_code=401, detail="Non autenticato")
    state_file, _ = get_company_paths(user["id"])
    if os.path.exists(state_file):
        with open(state_file, "r", encoding="utf-8") as f:
            return JSONResponse(content=json.load(f))
    return JSONResponse(content={})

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

# --- HEALTHCHECK PER RENDER ---
@app.get("/health")
async def health():
    return {"status": "ok"}
