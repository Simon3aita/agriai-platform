import os
import sys
import uuid
import asyncio

# Aggiunge i percorsi al PYTHONPATH per importare app.core e app.models
search_paths = [
    "/app",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "software", "backend")),
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..")),
    os.getcwd()
]
for p in search_paths:
    if os.path.exists(p) and p not in sys.path:
        sys.path.insert(0, p)

from sqlalchemy import select
from app.core.config import settings
from app.core.database import async_session_maker, init_database, tenant_scope
from app.models.tenants import Tenant
from app.models.product_catalog import ProductCatalog
from app.models.workers import Worker


async def seed():
    print("=" * 70)
    print("🌱 AgriAi — Seed Dati Demo Multi-Tenant")
    print("=" * 70)

    # 1. Inizializza schema tabelle e RLS
    print("\n[1/3] Verifica e inizializzazione schema database + RLS...")
    await init_database()

    async with async_session_maker() as session:
        # 2. Creazione / Recupero Azienda Demo
        print("\n[2/3] Configurazione Azienda Agricola Demo...")
        codice = "AZIENDA01"
        stmt = select(Tenant).where(Tenant.codice_attivazione == codice)
        res = await session.execute(stmt)
        tenant = res.scalar_one_or_none()

        if not tenant:
            tenant = Tenant(
                nome_azienda="Azienda Agricola del Sole",
                codice_attivazione=codice,
                attivo=True
            )
            session.add(tenant)
            await session.commit()
            await session.refresh(tenant)
            print(f"  ✅ Creata Azienda: '{tenant.nome_azienda}' (Codice: {tenant.codice_attivazione})")
            print(f"     ID Tenant: {tenant.id}")
        else:
            print(f"  ℹ️ Azienda già esistente: '{tenant.nome_azienda}' (Codice: {tenant.codice_attivazione})")
            print(f"     ID Tenant: {tenant.id}")

        # 3. Creazione Catalogo Prodotti (con sinonimi multilingua)
        print("\n[3/3] Configurazione Catalogo Prodotti e Contenitori Standard...")
        prodotti_demo = [
            {
                "nome_prodotto": "Pomodoro Datterino",
                "sinonimi": [
                    "datterino", "datterini", "pomodorini", "pomodoro datterino",
                    "domate datterini", "طماطم داتيرينو", "tomates datterini", "cherry tomato"
                ],
                "tipo_contenitore": "cassetta",
                "peso_standard_kg": 15.0
            },
            {
                "nome_prodotto": "Zucchina Romanesca",
                "sinonimi": [
                    "zucchina", "zucchine", "romanesca", "zucchine romanesche",
                    "kungull", "kungulleshka", "كوسة", "courgette", "zucchini"
                ],
                "tipo_contenitore": "cassone",
                "peso_standard_kg": 250.0
            },
            {
                "nome_prodotto": "Melanzana Tonda",
                "sinonimi": [
                    "melanzana", "melanzane", "tonda", "melanzane tonde",
                    "patellxhan", "باذنجان", "aubergine", "eggplant"
                ],
                "tipo_contenitore": "cassetta",
                "peso_standard_kg": 12.0
            },
            {
                "nome_prodotto": "Peperone Rosso",
                "sinonimi": [
                    "peperone", "peperoni", "rosso", "rossi", "peperoni rossi",
                    "speca", "فلفل أحمر", "poivron rouge", "red pepper"
                ],
                "tipo_contenitore": "platoncino",
                "peso_standard_kg": 8.0
            },
            {
                "nome_prodotto": "Lattuga Cappuccina",
                "sinonimi": [
                    "lattuga", "insalata", "cappuccina",
                    "marule", "خس", "laitue", "lettuce"
                ],
                "tipo_contenitore": "cassetta",
                "peso_standard_kg": 6.0
            }
        ]

        async with tenant_scope(session, tenant_id=tenant.id):
            for p in prodotti_demo:
                stmt_prod = select(ProductCatalog).where(
                    ProductCatalog.tenant_id == tenant.id,
                    ProductCatalog.nome_prodotto == p["nome_prodotto"]
                )
                res_prod = await session.execute(stmt_prod)
                prod_esistente = res_prod.scalar_one_or_none()

                if not prod_esistente:
                    nuovo_prod = ProductCatalog(
                        tenant_id=tenant.id,
                        nome_prodotto=p["nome_prodotto"],
                        sinonimi=p["sinonimi"],
                        tipo_contenitore=p["tipo_contenitore"],
                        peso_standard_kg=p["peso_standard_kg"],
                        attivo=True
                    )
                    session.add(nuovo_prod)
                    print(f"  ✅ Inserito Prodotto: {p['nome_prodotto']} ({p['tipo_contenitore']}, {p['peso_standard_kg']} kg)")
                else:
                    print(f"  ℹ️ Prodotto già presente: {p['nome_prodotto']}")

            await session.commit()

    print("\n" + "=" * 70)
    print("🚀 POPOLAMENTO DEMO COMPLETATO CON SUCCESSO!")
    print("=" * 70)
    print("\n📱 COME TESTARE SU TELEGRAM:")
    print(f"1. Apri la chat con il bot AgriAi su Telegram")
    print(f"2. Invia il comando di onboarding:")
    print(f"   /start AZIENDA01 Mario Rossi")
    print(f"3. Invia note vocali o messaggi come:")
    print(f"   • '3 cassette di pomodori datterini'")
    print(f"   • '5 cassoni zucchine'")
    print(f"   • '4 platoncini peperoni'")
    print(f"\n📊 COME SCARICARE IL REPORT EXCEL:")
    print(f"Effettua una chiamata GET all'endpoint:")
    print(f"http://localhost:8080/api/v1/export/harvest/{tenant.id}?date=YYYY-MM-DD")
    print("=" * 70)


if __name__ == "__main__":
    asyncio.run(seed())
