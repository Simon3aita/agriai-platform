import logging
import uuid
import datetime
from contextlib import asynccontextmanager
from typing import Optional, List

from fastapi import FastAPI, HTTPException, Query, Path, status
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import select, text

from app.core.config import settings
from app.core.database import init_database, async_session_maker, tenant_scope
from app.models.tenants import Tenant
from app.models.product_catalog import ProductCatalog
from app.models.harvest_logs import HarvestLog
from app.telegram_bot.bot import start_telegram_bot, stop_telegram_bot
from app.services.export_service import export_service

logging.basicConfig(
    level=logging.INFO if not settings.DEBUG else logging.DEBUG,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("agriai-backend")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Avvio AgriAi Backend...")
    # 1. Inizializzazione DB e RLS
    try:
        await init_database()
    except Exception as e:
        logger.error(f"Errore inizializzazione database: {e}", exc_info=True)

    # 2. Avvio Bot Telegram in background
    await start_telegram_bot()

    yield

    # 3. Shutdown pulito
    logger.info("Arresto AgriAi Backend...")
    await stop_telegram_bot()


app = FastAPI(
    title=settings.APP_NAME,
    description="Backend Multi-Tenant AgriAi per Raccolta in Campo con Telegram Bot, Whisper e Ollama",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Schemi Pydantic per API
class TenantResponse(BaseModel):
    id: uuid.UUID
    nome_azienda: str
    codice_attivazione: str
    attivo: bool


class ProductResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    nome_prodotto: str
    sinonimi: list
    tipo_contenitore: str
    peso_standard_kg: float
    attivo: bool


@app.get("/health")
async def health_check():
    """
    Verifica stato del backend e della connessione al database PostgreSQL.
    """
    db_ok = False
    try:
        async with async_session_maker() as session:
            await session.execute(text("SELECT 1"))
            db_ok = True
    except Exception as e:
        logger.warning(f"Database health check failed: {e}")

    return {
        "status": "healthy" if db_ok else "degraded",
        "database_connected": db_ok,
        "whisper_service_url": settings.WHISPER_SERVICE_URL,
        "ollama_base_url": settings.OLLAMA_BASE_URL,
        "ollama_model": settings.OLLAMA_MODEL,
        "telegram_configured": bool(settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_BOT_TOKEN != "your_telegram_bot_token_here")
    }


@app.get("/api/v1/tenants", response_model=List[TenantResponse])
async def list_tenants():
    """
    Restituisce l'elenco delle aziende agricole registrate.
    """
    async with async_session_maker() as session:
        stmt = select(Tenant).order_by(Tenant.nome_azienda.asc())
        res = await session.execute(stmt)
        tenants = res.scalars().all()
        return [
            TenantResponse(
                id=t.id,
                nome_azienda=t.nome_azienda,
                codice_attivazione=t.codice_attivazione,
                attivo=t.attivo
            )
            for t in tenants
        ]


@app.get("/api/v1/products/{tenant_id}", response_model=List[ProductResponse])
async def list_tenant_products(tenant_id: uuid.UUID = Path(...)):
    """
    Restituisce il catalogo prodotti associato al tenant (con isolamento RLS).
    """
    async with async_session_maker() as session:
        async with tenant_scope(session, tenant_id=tenant_id):
            stmt = select(ProductCatalog).where(
                ProductCatalog.tenant_id == tenant_id,
                ProductCatalog.attivo == True
            ).order_by(ProductCatalog.nome_prodotto.asc())
            res = await session.execute(stmt)
            products = res.scalars().all()
            return [
                ProductResponse(
                    id=p.id,
                    tenant_id=p.tenant_id,
                    nome_prodotto=p.nome_prodotto,
                    sinonimi=p.sinonimi or [],
                    tipo_contenitore=p.tipo_contenitore,
                    peso_standard_kg=p.peso_standard_kg,
                    attivo=p.attivo
                )
                for p in products
            ]


@app.get("/api/v1/export/harvest/{tenant_id}")
async def export_harvest_excel(
    tenant_id: uuid.UUID = Path(..., description="UUID dell'azienda agricola (Tenant)"),
    date: Optional[str] = Query(
        None,
        description="Data del riepilogo nel formato YYYY-MM-DD. Se omessa, usa la data odierna."
    )
):
    """
    Genera ed esporta il file Excel 'AgriAi_Raccolta_YYYY-MM-DD.xlsx' con:
    - Dettaglio di ogni pesata registrata
    - Totali colli e kg teorici per operaio e per prodotto
    """
    # Parsing data
    if date:
        try:
            target_date = datetime.datetime.strptime(date, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Formato data non valido. Utilizzare il formato YYYY-MM-DD (es. 2026-11-25)."
            )
    else:
        target_date = datetime.date.today()

    try:
        excel_stream = await export_service.generate_daily_harvest_excel(
            tenant_id=tenant_id,
            target_date=target_date
        )
    except Exception as e:
        logger.error(f"Errore durante la generazione Excel: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Impossibile generare l'esportazione Excel: {str(e)}"
        )

    filename = f"AgriAi_Raccolta_{target_date.strftime('%Y-%m-%d')}.xlsx"
    headers = {
        "Content-Disposition": f"attachment; filename={filename}"
    }

    return StreamingResponse(
        excel_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers
    )
