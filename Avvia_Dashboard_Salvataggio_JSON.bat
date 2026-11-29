@echo off
cd /d "%~dp0"
echo Avvio sincronizzazione automatica dati_azienda_agriagent.json...
start "" "http://127.0.0.1:8090/dashboard_titolare.html"
python server_agriagent.py
