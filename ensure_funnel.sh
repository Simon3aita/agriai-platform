#!/bin/bash
set -u
# Ripristina automaticamente la rotta Tailscale Funnel /aigrario -> 127.0.0.1:8090
# senza toccare la rotta principale / (porta 8080 di AiTrim).
if tailscale funnel status 2>/dev/null | grep -q 'Funnel on'; then
    if ! tailscale funnel status 2>/dev/null | grep -qE '/aigrario[[:space:]].*8090'; then
        logger -t aigrario-funnel 'Rotta Tailscale Funnel /aigrario assente: ripristino verso 127.0.0.1:8090...'
        tailscale funnel --bg --set-path=/aigrario 8090 >/dev/null 2>&1 || true
    fi
fi
