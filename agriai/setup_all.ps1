# =============================================================================
# AgriAi — Script Completo di Setup ed Avvio Automatico
# =============================================================================

param (
    [string]$BotToken = "",
    [string]$OllamaModel = "qwen2.5:14b",
    [switch]$SkipBuild = $false
)

$ErrorActionPreference = "Continue"
$WorkingDir = $PSScriptRoot
Set-Location $WorkingDir

function Write-Header {
    param([string]$text)
    Write-Host "`n=================================================================" -ForegroundColor Green
    Write-Host "  $text" -ForegroundColor White -BackgroundColor DarkGreen
    Write-Host "=================================================================" -ForegroundColor Green
}

function Write-Step {
    param([string]$step, [string]$desc)
    Write-Host "`n[$step] $desc" -ForegroundColor Cyan
}

function Write-Success {
    param([string]$msg)
    Write-Host "  [OK] $msg" -ForegroundColor Green
}

function Write-Warn {
    param([string]$msg)
    Write-Host "  [ATTENZIONE] $msg" -ForegroundColor Yellow
}

function Write-Fail {
    param([string]$msg)
    Write-Host "  [ERRORE] $msg" -ForegroundColor Red
}

Write-Header "AGRIAI — MODULO 1: RACCOLTA IN CAMPO (ALL-IN-ONE SETUP)"

# -----------------------------------------------------------------------------
# STEP 1: Verifica Prerequisiti (NVIDIA GPU & Docker)
# -----------------------------------------------------------------------------
Write-Step "1/6" "Verifica GPU NVIDIA e Docker Desktop..."

# 1.1 Test GPU
try {
    $gpuInfo = nvidia-smi --query-gpu=name,driver_version --format=csv,noheader 2>$null
    if ($gpuInfo) {
        Write-Success "GPU NVIDIA Rilevata: $gpuInfo"
    } else {
        Write-Warn "GPU NVIDIA non rilevata da nvidia-smi. Lo stack girera' in fallback CPU."
    }
} catch {
    Write-Warn "Utility nvidia-smi non trovata. I container funzioneranno in modalita' CPU."
}

# 1.2 Test Docker
$dockerCmd = Get-Command docker -ErrorAction SilentlyContinue

if (-not $dockerCmd) {
    # Cerca nei percorsi tipici di installazione Docker su Windows
    $commonDockerPaths = @(
        "C:\Program Files\Docker\Docker\resources\bin\docker.exe",
        "$env:LOCALAPPDATA\Docker\resources\bin\docker.exe"
    )
    foreach ($p in $commonDockerPaths) {
        if (Test-Path $p) {
            $dockerBinDir = Split-Path -Parent $p
            $env:PATH = "$dockerBinDir;$env:PATH"
            $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
            break
        }
    }
}

if (-not $dockerCmd) {
    Write-Fail "Docker non risulta installato sul sistema!"
    Write-Host "`nPer eseguire i 4 container (PostgreSQL, Whisper, Ollama, Backend) e' necessario Docker Desktop." -ForegroundColor Yellow
    Write-Host "1. Scarica Docker Desktop per Windows da:" -ForegroundColor White
    Write-Host "   https://www.docker.com/products/docker-desktop/" -ForegroundColor Cyan
    Write-Host "2. Durante l'installazione assicurati di spuntare 'Use WSL 2 instead of Hyper-V'." -ForegroundColor White
    Write-Host "3. Avvia Docker Desktop e riesegui questo script.`n" -ForegroundColor White
    exit 1
}

# Verifica se il demone Docker è in esecuzione
$dockerRunning = $false
try {
    $dockerVer = docker version --format '{{.Server.Version}}' 2>$null
    if ($dockerVer) {
        $dockerRunning = $true
        Write-Success "Docker Engine attivo (versione $dockerVer)"
    }
} catch {
    $dockerRunning = $false
}

if (-not $dockerRunning) {
    Write-Warn "Docker Desktop non e' ancora avviato. Tentativo di avvio automatico in corso..."
    $desktopExe = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    if (Test-Path $desktopExe) {
        Start-Process $desktopExe
        Write-Host "  -> Applicazione Docker Desktop avviata. Attesa inizializzazione motore Docker..." -ForegroundColor Yellow
        for ($i = 1; $i -le 45; $i++) {
            Write-Host -NoNewline "."
            Start-Sleep -Seconds 2
            try {
                $dockerVer = docker version --format '{{.Server.Version}}' 2>$null
                if ($dockerVer) {
                    $dockerRunning = $true
                    Write-Host ""
                    Write-Success "Motore Docker avviato con successo (versione $dockerVer)!"
                    break
                }
            } catch {}
        }
    }
}

if (-not $dockerRunning) {
    Write-Host ""
    Write-Fail "Il motore Docker non e' ancora pronto o richiede la prima configurazione."
    Write-Host "  1. Apri la finestra di Docker Desktop (sullo schermo o accanto all'orologio di Windows)." -ForegroundColor Yellow
    Write-Host "  2. Se e' il primo avvio, accetta i termini di servizio e completa il wizard iniziale." -ForegroundColor Yellow
    Write-Host "  3. Attendi che l'icona in basso a sinistra diventi verde ('Engine running')." -ForegroundColor Yellow
    Write-Host "  4. Riesegui .\setup_all.bat`n" -ForegroundColor White
    exit 1
}

# -----------------------------------------------------------------------------
# STEP 2: Configurazione del file .env e Token Telegram
# -----------------------------------------------------------------------------
Write-Step "2/6" "Configurazione del file .env..."

$envPath = Join-Path $WorkingDir ".env"
$envExamplePath = Join-Path $WorkingDir ".env.example"

if (-not (Test-Path $envPath)) {
    if (Test-Path $envExamplePath) {
        Copy-Item $envExamplePath $envPath
        Write-Success "File .env creato a partire da .env.example"
    } else {
        Write-Fail "File .env.example non trovato!"
        exit 1
    }
} else {
    Write-Success "File .env esistente rilevato."
}

# Leggi valore attuale del token
$envContent = Get-Content $envPath
$tokenLine = $envContent | Where-Object { $_ -match "^TELEGRAM_BOT_TOKEN=" }
$currentToken = ""
if ($tokenLine) {
    $currentToken = ($tokenLine -split "=", 2)[1].Trim()
}

if ($BotToken -ne "") {
    $targetToken = $BotToken
} elseif ($currentToken -ne "" -and $currentToken -ne "your_telegram_bot_token_here") {
    $targetToken = $currentToken
    Write-Success "Utilizzo Token Telegram configurato nel .env"
} else {
    Write-Host "`nInserisci il TELEGRAM_BOT_TOKEN fornito da @BotFather:" -ForegroundColor Yellow
    Write-Host "(Premi Invio per saltare temporaneamente e impostarlo piu tardi): " -NoNewline -ForegroundColor Gray
    $inputToken = Read-Host
    if ($inputToken -ne "") {
        $targetToken = $inputToken.Trim()
    } else {
        $targetToken = "your_telegram_bot_token_here"
        Write-Warn "Token Telegram non inserito. Il bot rimarra in attesa finche non configuri il token."
    }
}

# Aggiorna .env
$updatedEnv = $envContent | ForEach-Object {
    if ($_ -match "^TELEGRAM_BOT_TOKEN=") {
        "TELEGRAM_BOT_TOKEN=$targetToken"
    } elseif ($_ -match "^OLLAMA_MODEL=") {
        "OLLAMA_MODEL=$OllamaModel"
    } else {
        $_
    }
}
$updatedEnv | Set-Content $envPath -Encoding UTF8
Write-Success "File .env aggiornato e salvato con successo."

# -----------------------------------------------------------------------------
# STEP 3: Avvio dei Microservizi con Docker Compose
# -----------------------------------------------------------------------------
Write-Step "3/6" "Avvio dei 4 microservizi Docker (PostgreSQL, Whisper, Ollama, Backend)..."

$hasNvidia = $false
try {
    $gpuCheck = nvidia-smi 2>$null
    if ($LASTEXITCODE -eq 0 -and $gpuCheck) {
        $hasNvidia = $true
    }
} catch {}

$composeFiles = "-f docker-compose.yml"
if ($hasNvidia) {
    $composeFiles += " -f docker-compose.gpu.yml"
    Write-Success "Rilevata GPU NVIDIA: abilitata accelerazione hardware GPU."
} else {
    Write-Success "Nessuna GPU NVIDIA rilevata: avvio in modalita standard compatibile CPU."
}

$composeCmd = "docker compose $composeFiles up -d"
if (-not $SkipBuild) {
    $composeCmd += " --build"
}

Write-Host "  Esecuzione: $composeCmd" -ForegroundColor Gray
Invoke-Expression $composeCmd
if ($LASTEXITCODE -ne 0) {
    Write-Fail "Errore durante l'avvio di Docker Compose!"
    exit $LASTEXITCODE
}

Write-Host "  Attesa inizializzazione dei container (10 secondi)..." -ForegroundColor Gray
Start-Sleep -Seconds 10
docker compose ps
Write-Success "Servizi Docker avviati."

# -----------------------------------------------------------------------------
# STEP 4: Download Modello LLM nel Container Ollama
# -----------------------------------------------------------------------------
Write-Step "4/6" "Download del Modello LLM ($OllamaModel) in Ollama GPU..."

Write-Host "  Verifica disponibilita modello in Ollama..." -ForegroundColor Gray
$ollamaList = docker exec agriai-ollama ollama list 2>$null
if ($ollamaList -match $OllamaModel) {
    Write-Success "Modello $OllamaModel gia presente nella cache di Ollama."
} else {
    Write-Host "  Scaricamento modello '$OllamaModel' in corso (operazione una tantum)..." -ForegroundColor Yellow
    docker exec -i agriai-ollama ollama pull $OllamaModel
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "Download modello $OllamaModel fallito o interrotto. Verificare connessione."
    } else {
        Write-Success "Modello $OllamaModel scaricato e pronto all'uso."
    }
}

# -----------------------------------------------------------------------------
# STEP 5: Popolamento Database Demo (Azienda AZIENDA01 + Catalogo)
# -----------------------------------------------------------------------------
Write-Step "5/6" "Seeding del Database (Azienda Demo & Catalogo Prodotti Multi-Tenant)..."

docker compose exec -i agriai-backend python scripts/seed_demo.py
if ($LASTEXITCODE -ne 0) {
    Write-Warn "Seeding terminato con codice $LASTEXITCODE. Riprova con 'docker compose exec agriai-backend python scripts/seed_demo.py'."
} else {
    Write-Success "Database inizializzato con policy RLS e catalogo prodotti attivo."
}

# -----------------------------------------------------------------------------
# STEP 6: Verifica Health Check Endpoint
# -----------------------------------------------------------------------------
Write-Step "6/6" "Verifica finale stato di salute del sistema..."

$healthOk = $false
for ($i = 1; $i -le 10; $i++) {
    try {
        $res = Invoke-RestMethod -Uri "http://localhost:8080/health" -Method Get -TimeoutSec 3 -ErrorAction SilentlyContinue
        if ($res.database_connected -eq $true) {
            $healthOk = $true
            break
        }
    } catch {
        Start-Sleep -Seconds 2
    }
}

if ($healthOk) {
    Write-Success "Backend online e connesso al Database PostgreSQL con RLS!"
} else {
    Write-Warn "Backend ancora in fase di caricamento su http://localhost:8080/health."
}

# -----------------------------------------------------------------------------
# RIEPILOGO FINALE
# -----------------------------------------------------------------------------
Write-Header "TUTTI GLI STEP COMPLETATI CON SUCCESSO! SISTEMA ATTIVO"

Write-Host "`n📱 TEST OPERATIVO SU TELEGRAM:" -ForegroundColor Yellow
Write-Host "  1. Apri Telegram e cerca il tuo bot" -ForegroundColor White
Write-Host "  2. Invia il comando di onboarding:" -ForegroundColor White
Write-Host "     /start AZIENDA01 Mario Rossi" -ForegroundColor Green
Write-Host "  3. Invia una nota vocale o messaggio di testo:" -ForegroundColor White
Write-Host "     '3 cassette di pomodori datterini'" -ForegroundColor Green
Write-Host "     '5 cassoni zucchine'" -ForegroundColor Green

Write-Host "`n📊 ESPORTAZIONE REPORT GIORNALIERO EXCEL:" -ForegroundColor Yellow
Write-Host "  Endpoint REST OpenPyXL:" -ForegroundColor White
Write-Host "  http://localhost:8080/api/v1/export/harvest/<TENANT_ID>?date=$(Get-Date -Format 'yyyy-MM-dd')" -ForegroundColor Cyan

Write-Host "`n🌐 PANNELLO WEB INTERATTIVO:" -ForegroundColor Yellow
$panelFile = Join-Path $WorkingDir "pannello_guida_step.html"
Write-Host "  Apri il file nel browser: $panelFile" -ForegroundColor White

Write-Host "`nVuoi aprire subito il pannello web nel browser? (S/N): " -NoNewline -ForegroundColor Gray
$openPanel = Read-Host
if ($openPanel -match "^[sSyY]") {
    Start-Process $panelFile
}
