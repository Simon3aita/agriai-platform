#!/usr/bin/env python3
"""
Deploy automatico sito vetrina aigrario.it su VHosting via FTPS (TLS).
Legge VHOSTING_FTP_HOST, VHOSTING_FTP_USER, VHOSTING_FTP_PASS dal file .env locale.
"""
import ftplib
import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
VETRINA_DIR = BASE_DIR / "vhosting_deploy" / "aigrario_it_vetrina"
REMOTE_DIR = "/httpdocs"


def _load_dotenv(env_path: Path):
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def main():
    _load_dotenv(BASE_DIR / ".env")
    host = os.environ.get("VHOSTING_FTP_HOST", "").strip()
    user = os.environ.get("VHOSTING_FTP_USER", "").strip()
    password = os.environ.get("VHOSTING_FTP_PASS", "").strip()

    if not host or not user or not password:
        print("ERRORE: Imposta VHOSTING_FTP_HOST, VHOSTING_FTP_USER e VHOSTING_FTP_PASS in .env")
        sys.exit(1)

    if not VETRINA_DIR.exists():
        print(f"ERRORE: Cartella {VETRINA_DIR} non trovata.")
        sys.exit(1)

    files = sorted(p for p in VETRINA_DIR.iterdir() if p.is_file() and not p.name.startswith("."))
    if not files:
        print("Nessun file da caricare.")
        sys.exit(0)

    print(f"Connessione FTPS a {host} ({REMOTE_DIR})...")
    ftp = ftplib.FTP_TLS(timeout=20)
    ftp.connect(host, 21)
    ftp.login(user, password)
    ftp.prot_p()
    ftp.cwd(REMOTE_DIR)

    for fp in files:
        with fp.open("rb") as f:
            ftp.storbinary(f"STOR {fp.name}", f)
        print(f"  OK {fp.name} ({fp.stat().st_size / 1024:.1f} KB)")

    ftp.quit()
    print(f"✅ Deploy sito vetrina aigrario.it completato ({len(files)} file)!")


if __name__ == "__main__":
    main()
