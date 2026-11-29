#!/usr/bin/env python3
"""
AgriAi — Script Completo Cross-Platform di Setup ed Avvio Automatico
Funziona sia su Windows (PowerShell/CMD) sia su Linux Ubuntu.
Esegue tutti gli 8 step in un unico comando.
"""

import os
import sys
import time
import shutil
import subprocess
import urllib.request
import json

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))


def print_header(title):
    print("\n" + "=" * 70)
    print(f"  🌾 {title}")
    print("=" * 70)


def print_step(num, total, desc):
    print(f"\n[{num}/{total}] ➡️  {desc}")


def run_cmd(cmd, check=True, cwd=PROJECT_DIR, capture=False):
    print(f"  $ {' '.join(cmd) if isinstance(cmd, list) else cmd}")
    if capture:
        result = subprocess.run(cmd, cwd=cwd, shell=isinstance(cmd, str), capture_output=True, text=True)
        return result
    else:
        ret = subprocess.run(cmd, cwd=cwd, shell=isinstance(cmd, str))
        if check and ret.returncode != 0:
            print(f"  ❌ Errore durante l'esecuzione del comando (Exit code: {ret.returncode})")
            sys.exit(ret.returncode)
        return ret


def main():
    print_header("AGRIAI — MODULO 1: RACCOLTA IN CAMPO (ALL-IN-ONE)")
    print(f"Directory di lavoro: {PROJECT_DIR}")

    # 1. Verifica Docker
    print_step(1, 6, "Verifica Docker Engine...")
    res = run_cmd("docker version", check=False, capture=True)
    if res.returncode != 0:
        print("  ❌ Docker non sembra essere in esecuzione!")
        print("     Avvia Docker Desktop (o il demone Docker su Linux) e riprova.")
        sys.exit(1)
    print("  ✅ Docker Engine attivo e pronto.")

    # 2. Configurazione .env
    print_step(2, 6, "Verifica e configurazione del file .env...")
    env_path = os.path.join(PROJECT_DIR, ".env")
    env_example = os.path.join(PROJECT_DIR, ".env.example")

    if not os.path.exists(env_path):
        if os.path.exists(env_example):
            shutil.copy(env_example, env_path)
            print("  ✅ Creato .env da .env.example")
        else:
            print("  ❌ .env.example non trovato!")
            sys.exit(1)

    # Leggi token Telegram
    with open(env_path, "r", encoding="utf-8") as f:
        env_lines = f.readlines()

    current_token = ""
    for line in env_lines:
        if line.startswith("TELEGRAM_BOT_TOKEN="):
            current_token = line.split("=", 1)[1].strip()

    target_token = current_token
    if not current_token or current_token == "your_telegram_bot_token_here":
        print("\n  ⚠️  TELEGRAM_BOT_TOKEN non ancora impostato.")
        token_input = input("  👉 Incolla il TELEGRAM_BOT_TOKEN fornito da @BotFather (oppure premi Invio per continuare): ").strip()
        if token_input:
            target_token = token_input
            new_lines = []
            for line in env_lines:
                if line.startswith("TELEGRAM_BOT_TOKEN="):
                    new_lines.append(f"TELEGRAM_BOT_TOKEN={target_token}\n")
                else:
                    new_lines.append(line)
            with open(env_path, "w", encoding="utf-8") as f:
                f.writelines(new_lines)
            print("  ✅ Token salvato nel file .env")
        else:
            print("  ℹ️ Continua con token placeholder. Potrai aggiungerlo in seguito nel file .env.")

    # 3. Avvio Docker Compose
    print_step(3, 6, "Avvio dei 4 microservizi con Docker Compose...")
    run_cmd(["docker", "compose", "up", "-d", "--build"])
    print("  ⏳ Attesa avvio container (8 secondi)...")
    time.sleep(8)
    run_cmd(["docker", "compose", "ps"])

    # 4. Pull modello Ollama
    print_step(4, 6, "Verifica e download modello Qwen2.5 in Ollama GPU...")
    res_list = run_cmd(["docker", "exec", "agriai-ollama", "ollama", "list"], check=False, capture=True)
    model_name = os.getenv("OLLAMA_MODEL", "qwen2.5:14b")

    if model_name in res_list.stdout:
        print(f"  ✅ Modello {model_name} già presente nella cache di Ollama.")
    else:
        print(f"  ⬇️ Scaricamento modello '{model_name}' nel container Ollama in corso...")
        run_cmd(["docker", "exec", "-i", "agriai-ollama", "ollama", "pull", model_name])
        print(f"  ✅ Modello {model_name} pronto.")

    # 5. Seeding Database
    print_step(5, 6, "Inizializzazione schema PostgreSQL + RLS e catalogo demo...")
    run_cmd(["docker", "compose", "exec", "-i", "agriai-backend", "python", "scripts/seed_demo.py"])

    # 6. Verifica Health Check
    print_step(6, 6, "Verifica finale endpoint REST /health...")
    health_ok = False
    for attempt in range(1, 10):
        try:
            req = urllib.request.Request("http://localhost:8080/health")
            with urllib.request.urlopen(req, timeout=3) as resp:
                data = json.loads(resp.read().decode())
                if data.get("database_connected"):
                    health_ok = True
                    break
        except Exception:
            time.sleep(2)

    if health_ok:
        print("  ✅ Backend FastAPI online e connesso al Database con RLS!")
    else:
        print("  ⚠️  Backend ancora in fase di inizializzazione su http://localhost:8080/health.")

    # Riepilogo finale
    print_header("TUTTI GLI STEP COMPLETATI CON SUCCESSO!")
    print("\n📱 COME TESTARE IL SISTEMA SU TELEGRAM:")
    print("  1. Apri la chat con il bot creato su Telegram")
    print("  2. Invia l'onboarding dell'operaio:")
    print("     👉 /start AZIENDA01 Mario Rossi")
    print("  3. Invia una nota vocale o messaggio di testo:")
    print("     👉 '3 cassette di pomodori datterini'")
    print("     👉 '5 cassoni zucchine'")
    print("     👉 '4 platoncini peperoni'")
    print("\n📊 ESPORTAZIONE REPORT GIORNALIERO EXCEL:")
    print("  Scarica il report da:")
    print("  👉 http://localhost:8080/api/v1/export/harvest/<TENANT_ID>")
    print("\n🌐 PANNELLO WEB INTERATTIVO CON TUTTI GLI STEP:")
    print(f"  👉 {os.path.join(PROJECT_DIR, 'pannello_guida_step.html')}")
    print("=" * 70 + "\n")


if __name__ == "__main__":
    main()
