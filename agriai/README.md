# 🌾 AgriAi — Modulo 1: Raccolta in Campo via Telegram (Multi-Tenant)

Sistema autonomo e locale per la **raccolta in campo** con **bot Telegram**, trascrizione vocale su **GPU NVIDIA (CUDA)** tramite **Faster-Whisper (`large-v3-turbo`)**, estrazione strutturata dei dati con **LLM locale (Ollama / `qwen2.5:14b`)**, isolamento dei dati multi-tenant con **PostgreSQL Row-Level Security (RLS)** ed **esportazione giornaliera in Excel**.

Zero costi fissi di cloud e zero dipendenze da API AI esterne: l'intero stack viene eseguito localmente tramite **Docker Compose** su workstation Windows (Docker Desktop WSL2) o Ubuntu Linux.

---

## 🏗️ Architettura del Sistema

```
                    ┌─────────────────────────┐
                    │    Operaio in Campo     │
                    │   (Vocale o Testo)      │
                    └───────────┬─────────────┘
                                │ Telegram Bot (Long Polling)
                                ▼
                    ┌─────────────────────────┐
                    │     agriai-backend      │
                    │    (FastAPI + RLS)      │
                    └─────┬─────────────┬─────┘
                          │             │
        1. Invia Audio    │             │  2. Invia Trascrizione + Catalogo
        alla GPU          │             │     per estrazione JSON rigido
                          ▼             ▼
       ┌────────────────────┐         ┌────────────────────┐
       │   agriai-whisper   │         │   agriai-ollama    │
       │  (Faster-Whisper   │         │ (Qwen2.5:14b CUDA) │
       │  large-v3-turbo)   │         └────────────────────┘
       └────────────────────┘
                          │
                          │ 3. Calcolo peso teorico
                          ▼
       ┌───────────────────────────────────────────────────┐
       │                 agriai-postgres                   │
       │  PostgreSQL 16 Multi-Tenant (RLS app.current_tenant)│
       │   - tenants                                       │
       │   - workers                                       │
       │   - product_catalog                               │
       │   - harvest_logs                                  │
       └───────────────────────────────────────────────────┘
                          │
                          ▼ 4. Esportazione Giornaliera Excel
       ┌───────────────────────────────────────────────────┐
       │     GET /api/v1/export/harvest/{tenant_id}        │
       │         -> AgriAi_Raccolta_YYYY-MM-DD.xlsx        │
       └───────────────────────────────────────────────────┘
```

---

## 📦 Struttura del Progetto

```text
agriai/
├── docker-compose.yml              # Definizione 4 microservizi con supporto GPU NVIDIA
├── .env.example                    # Modello variabili d'ambiente
├── README.md                       # Documentazione completa
├── scripts/
│   └── seed_demo.py                # Script di popolamento iniziale e catalogo demo
└── software/
    ├── backend/
    │   ├── Dockerfile
    │   ├── requirements.txt
    │   └── app/
    │       ├── core/               # Configurazione e connessione DB con RLS
    │       │   ├── config.py
    │       │   └── database.py
    │       ├── models/             # Modelli SQLAlchemy 2.0 (tenants, workers, catalog, logs)
    │       │   ├── tenants.py
    │       │   ├── workers.py
    │       │   ├── product_catalog.py
    │       │   └── harvest_logs.py
    │       ├── agents/             # Agente AI di Campo con LLM Ollama & JSON schema
    │       │   └── field_agent.py
    │       ├── telegram_bot/       # Bot Telegram (aiogram v3) in long polling
    │       │   ├── bot.py
    │       │   └── handlers.py
    │       ├── services/           # Servizi di business (whisper client, i18n, export Excel)
    │       │   ├── whisper_client.py
    │       │   ├── harvest_service.py
    │       │   ├── export_service.py
    │       │   └── i18n.py
    │       └── main.py             # Entry point FastAPI & REST endpoints
    └── whisper_service/
        ├── Dockerfile              # Immagine CUDA con Faster-Whisper
        ├── requirements.txt
        └── main.py                 # Endpoint HTTP /transcribe con rilevamento automatico lingua
```

---

## ⚡ Prerequisiti Hardware & Software

1. **GPU NVIDIA** con almeno 8-16 GB VRAM (es. RTX 3060/3080/4080 o schede professionali).
2. **Driver NVIDIA** aggiornati con supporto CUDA 12+.
3. **Docker Engine & Docker Compose:**
   - **Windows:** Docker Desktop con backend **WSL2** e supporto GPU abilitato nelle impostazioni.
   - **Ubuntu Linux:** Docker Engine + **NVIDIA Container Toolkit** (`nvidia-ctk`).

---

## ⚡ Setup Rapido con Comando Unico (All-in-One)

Puoi eseguire **tutti gli step in un solo comando automatico** (verifica GPU/Docker, configurazione `.env`, avvio Docker Compose, download modello Ollama, seeding database e health check):

### Su Windows (PowerShell / Batch):
```powershell
cd "d:\AI AGRICOLTURA\AI AGRICOLTURA\agriai"
.\setup_all.ps1
```
*Oppure fai doppio clic sul file `setup_all.bat`.*

### Cross-platform (Python):
```bash
python scripts/setup_all.py
```

---

## 🚀 Guida di Avvio Manuale Passo-Passo

### 1. Configurazione del file `.env`
Dalla cartella `agriai/`:
```bash
cp .env.example .env
```
Apri `.env` e imposta il tuo token Telegram:
```ini
TELEGRAM_BOT_TOKEN=123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ
```
*(Puoi creare un nuovo bot in 1 minuto parlando con `@BotFather` su Telegram con il comando `/newbot`).*

### 2. Avvio dei container Docker
```bash
docker compose up -d --build
```

Controlla lo stato dei 4 container:
```bash
docker compose ps
```
I 4 servizi in esecuzione:
- `agriai-postgres`: Database PostgreSQL 16 (porta `5432`)
- `agriai-whisper`: Faster-Whisper ASR su GPU (porta `8000`)
- `agriai-ollama`: Motore LLM su GPU (porta `11434`)
- `agriai-backend`: FastAPI + Telegram Bot Long Polling (porta `8080`)

### 3. Scaricamento del Modello LLM su Ollama
Esegui il pull del modello Qwen2.5 dentro il container Ollama:
```bash
docker exec -it agriai-ollama ollama pull qwen2.5:14b
```
*(In alternativa, per GPU con minore VRAM puoi usare `qwen2.5:7b` modificando `OLLAMA_MODEL=qwen2.5:7b` in `.env`).*

### 4. Popolamento Dati Demo
Esegui lo script di seed per creare l'azienda demo e il catalogo prodotti:
```bash
docker compose exec agriai-backend python scripts/seed_demo.py
```
Verranno creati:
- **Azienda Demo:** `Azienda Agricola del Sole` con codice attivazione `AZIENDA01`.
- **Catalogo Prodotti:** Pomodoro Datterino (15kg/cassetta), Zucchina Romanesca (250kg/cassone), Melanzana Tonda (12kg/cassetta), Peperone Rosso (8kg/platoncino), Lattuga Cappuccina (6kg/cassetta), con sinonimi in Italiano, Albanese, Arabo, Francese e Inglese.

---

## 📱 Flusso Operativo su Telegram

### 1. Onboarding Operaio
L'operaio apre la chat con il bot su Telegram e si attiva indicando il codice azienda e il proprio nome:
```text
/start AZIENDA01 Mario Rossi
```
Il bot risponde confermando l'attivazione:
> ✅ **Profilo Attivato con Successo!**
> 👤 **Operaio:** Mario Rossi
> 🏢 **Azienda:** Azienda Agricola del Sole
>
> Puoi ora inviare note vocali o messaggi di testo dal campo con le tue raccolte.

*Se un utente non registrato invia un messaggio o una nota vocale, il bot gli richiede di inserire il codice azienda.*

### 2. Registrazione Raccolte dal Campo
L'operaio può inviare:
- **Nota vocale Telegram** (microfono tenuto premuto)
- **Messaggio di testo**

**Esempi:**
- *"3 cassette di pomodori datterini"*
- *"5 cassoni zucchine"*
- *"4 platoncini peperoni"*

### 3. Trascrizione ed Estrazione AI
1. `agriai-whisper` scarica l'audio `.ogg`, lo trascrive e rileva la lingua (es. `it`, `sq`, `ar`, `fr`, `en`).
2. `agriai-backend` recupera con RLS il catalogo dell'azienda (`worker.tenant_id`).
3. `agriai-ollama` estrae il JSON rigido validato con Pydantic:
   ```json
   {
     "valid": true,
     "prodotto_matched_id": "c1f7b7b1-...",
     "prodotto_nome": "Pomodoro Datterino",
     "tipo_contenitore": "cassetta",
     "quantita": 3,
     "note_errore": null
   }
   ```
4. Il backend calcola il peso teorico (`3 colli * 15.0 kg = 45.0 kg`) e salva il record in `harvest_logs`.
5. Risposta istantanea su Telegram all'operaio nella sua lingua:
   > ✅ **AgriAi | Registrato:**
   > 📦 3 x Cassetta - **Pomodoro Datterino**
   > ⚖️ **Peso teorico:** ~45.0 kg

---

## 📊 Esportazione Giornaliera in Excel

Ogni giorno il titolare o il responsabile di magazzino può scaricare il foglio Excel riepilogativo per la propria azienda:

```http
GET http://localhost:8080/api/v1/export/harvest/{tenant_id}?date=YYYY-MM-DD
```
*Se il parametro `date` viene omesso, l'API scarica automaticamente la data odierna.*

Il file generato (`AgriAi_Raccolta_YYYY-MM-DD.xlsx`) include con formattazione professionale OpenPyXL:
1. **Foglio "Dettaglio Raccolta":** Orario, operaio, prodotto, tipo contenitore, quantità, peso teorico totale (kg), lingua rilevata e trascrizione vocale originale.
2. **Foglio "Riepilogo Totali":**
   - Totali aggregati per **Prodotto e Contenitore** (somma colli e kg).
   - Totali aggregati per **Operaio** (somma colli e kg raccolti da ciascun lavoratore).

---

## 🔒 Sicurezza Multi-Tenant con PostgreSQL RLS

L'isolamento dei dati aziendali è garantito a livello di motore PostgreSQL:
- Tutte le tabelle applicative (`workers`, `product_catalog`, `harvest_logs`) possiedono la colonna `tenant_id: UUID`.
- Le policy di **Row-Level Security (RLS)** sono abilitate con `FORCE ROW LEVEL SECURITY`:
  ```sql
  CREATE POLICY tenant_isolation ON harvest_logs
    FOR ALL
    USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid);
  ```
- Ogni transazione di lettura o scrittura imposta:
  ```sql
  SET LOCAL app.current_tenant = '<tenant_id>';
  ```
  impedendo qualsiasi fuga di dati o accesso cross-tenant.

---

## 🛠️ Comandi Utili di Manutenzione

```bash
# Visualizzare i log del backend e del bot Telegram
docker compose logs -f agriai-backend

# Visualizzare i log del servizio ASR Faster-Whisper
docker compose logs -f agriai-whisper

# Visualizzare i log di Ollama
docker compose logs -f agriai-ollama

# Riavviare i servizi
docker compose restart

# Arrestare tutti i container
docker compose down
```
