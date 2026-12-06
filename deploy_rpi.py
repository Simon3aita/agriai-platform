#!/usr/bin/env python3
"""
deploy_rpi.py — Deploy sicuro di AiGrario su Raspberry Pi (/home/pi/aigrario)
Non tocca mai i file di AiTrim né sovrascrive aziende_data/, aziende_registry.json o agriai_harvest.db.
"""
import argparse
import base64
import io
import json
import os
import ssl
import sys
import tarfile
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

# Carica eventuali variabili dal file .env locale (es. RPI_ADMIN_KEY, RPI_TAILSCALE_URL)
_env_file = BASE_DIR / ".env"
if _env_file.exists():
    for _line in _env_file.read_text(encoding="utf-8").splitlines():
        _line = _line.strip()
        if not _line or _line.startswith("#") or "=" not in _line:
            continue
        _k, _v = _line.split("=", 1)
        _k = _k.strip()
        _v = _v.strip().strip('"').strip("'")
        if _k and _k not in os.environ:
            os.environ[_k] = _v

TAILSCALE_URL = os.environ.get("RPI_TAILSCALE_URL", "https://raspberrypilocal.tail7d4a7d.ts.net")
ADMIN_KEY = os.environ.get("RPI_ADMIN_KEY", "")
REMOTE_DIR = "/home/pi/aigrario"

RUNTIME_FILES = [
    "main.py",
    "ai_engine.py",
    "database.py",
    "email_service.py",
    "server_agriagent.py",
    "login.html",
    "register.html",
    "reset_password.html",
    "superadmin.html",
    "dashboard_titolare.html",
    "portale_ordini_b2b.html",
    "organigramma_produttivo.html",
    "dati_azienda_agriagent.json",
    "parametri_piantumazione.json",
    "requirements.txt",
    "ensure_funnel.sh",
]


def rpi_exec(cmd: str, timeout: int = 120) -> dict:
    url = f"{TAILSCALE_URL}/api/system/exec"
    payload = json.dumps({"cmd": cmd}).encode("utf-8")
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json", "X-Admin-Key": ADMIN_KEY},
    )
    with urllib.request.urlopen(req, context=ctx, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_tarball(include_env: bool = False) -> bytes:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for rel in RUNTIME_FILES:
            p = BASE_DIR / rel
            if p.exists():
                tar.add(p, arcname=rel)
        settori_dir = BASE_DIR / "settori_dashboard"
        if settori_dir.exists():
            for js in sorted(settori_dir.glob("*.js")):
                tar.add(js, arcname=f"settori_dashboard/{js.name}")
        wa_dir = BASE_DIR / "wa_bridge"
        if wa_dir.exists():
            for fname in ("package.json", "server.js"):
                wf = wa_dir / fname
                if wf.exists():
                    tar.add(wf, arcname=f"wa_bridge/{fname}")
        avatars_dir = BASE_DIR / "bot_avatars"
        if avatars_dir.exists():
            for ext in ("*.jpg", "*.png", "*.ico"):
                for img in sorted(avatars_dir.glob(ext)):
                    tar.add(img, arcname=f"bot_avatars/{img.name}")
        if include_env:
            env_file = BASE_DIR / ".env"
            if env_file.exists():
                tar.add(env_file, arcname=".env")
    return buf.getvalue()


def main():
    parser = argparse.ArgumentParser(description="Deploy AiGrario su Raspberry Pi")
    parser.add_argument("--with-env", action="store_true", help="Copia anche il file .env locale sul RPi")
    parser.add_argument("--no-restart", action="store_true", help="Non riavviare aigrario.service")
    args = parser.parse_args()

    tar_bytes = build_tarball(include_env=args.with_env)
    b64 = base64.b64encode(tar_bytes).decode("ascii")
    print(f"Pacchetto AiGrario pronto: {len(tar_bytes)/1024:.1f} KB")

    # Invia in blocchi da 60 KB per non superare limiti ARG_MAX della shell
    chunk_size = 60000
    res = rpi_exec(f"mkdir -p {REMOTE_DIR} && rm -f /tmp/aigrario_deploy.b64")
    if res.get("exit_code", 0) != 0:
        print("Errore init:", res, file=sys.stderr)
        return 1

    chunks = [b64[i:i + chunk_size] for i in range(0, len(b64), chunk_size)]
    for idx, ch in enumerate(chunks, 1):
        res = rpi_exec(f"printf '%s' '{ch}' >> /tmp/aigrario_deploy.b64")
        if res.get("exit_code", 0) != 0:
            print(f"Errore invio chunk {idx}/{len(chunks)}:", res, file=sys.stderr)
            return 1
        print(f"  Chunk {idx}/{len(chunks)} caricato")

    extract_cmd = (
        f"rm -f {REMOTE_DIR}/settori_dashboard/*.js "
        f"&& base64 -d /tmp/aigrario_deploy.b64 | tar -xzf - -C {REMOTE_DIR} "
        f"&& rm -f /tmp/aigrario_deploy.b64 "
        f"&& ls -la {REMOTE_DIR}"
    )
    res = rpi_exec(extract_cmd)
    if res.get("exit_code", 0) != 0:
        print("Errore estrazione:", res, file=sys.stderr)
        return 1
    print(res.get("stdout", ""))

    if not args.no_restart:
        r2 = rpi_exec(
            "chmod +x /home/pi/aigrario/ensure_funnel.sh "
            "&& sudo /bin/bash /home/pi/aigrario/ensure_funnel.sh "
            "&& sudo systemctl is-enabled aigrario.service >/dev/null 2>&1 "
            "&& sudo systemctl restart aigrario.service "
            "&& sleep 4 "
            "&& curl -s http://127.0.0.1:8090/health || echo 'SERVICE_NOT_CONFIGURED_YET'"
        )
        print(r2.get("stdout", ""))
        if r2.get("stderr"):
            print(r2.get("stderr"), file=sys.stderr)

    print("✅ Deploy AiGrario completato!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
