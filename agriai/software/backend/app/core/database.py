import logging
import uuid
from typing import AsyncGenerator, Optional
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine
)
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import text

from app.core.config import settings

logger = logging.getLogger("agriai-db")

engine = create_async_engine(
    settings.get_database_url(),
    echo=settings.DEBUG,
    pool_size=20,
    max_overflow=10,
    pool_pre_ping=True
)

async_session_maker = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False
)


class Base(DeclarativeBase):
    pass


@asynccontextmanager
async def tenant_scope(
    session: AsyncSession,
    tenant_id: Optional[uuid.UUID | str] = None,
    bypass_rls: bool = False
) -> AsyncGenerator[AsyncSession, None]:
    """
    Context manager to enforce PostgreSQL Row-Level Security (RLS)
    by setting 'app.current_tenant' at transaction level.
    """
    if bypass_rls:
        await session.execute(text("SET LOCAL app.current_tenant = 'BYPASS'"))
    elif tenant_id:
        val = str(tenant_id).replace("'", "''")
        await session.execute(text(f"SET LOCAL app.current_tenant = '{val}'"))
    else:
        await session.execute(text("SET LOCAL app.current_tenant = ''"))

    try:
        yield session
    finally:
        try:
            await session.execute(text("RESET app.current_tenant"))
        except Exception:
            pass


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_maker() as session:
        yield session


async def init_database():
    """
    Initializes database tables and creates PostgreSQL Row-Level Security (RLS) policies.
    """
    logger.info("Initializing database schema and RLS policies...")
    async with engine.begin() as conn:
        # Enable uuid-ossp extension
        await conn.execute(text('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";'))

        # Create all tables defined in models
        from app.models import tenants, workers, product_catalog, harvest_logs  # noqa
        await conn.run_sync(Base.metadata.create_all)

        # Setup RLS policies on multi-tenant tables
        rls_commands = [
            "ALTER TABLE workers ENABLE ROW LEVEL SECURITY;",
            "ALTER TABLE workers FORCE ROW LEVEL SECURITY;",
            """DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'workers' AND policyname = 'tenant_isolation_workers') THEN
                    CREATE POLICY tenant_isolation_workers ON workers AS PERMISSIVE FOR ALL
                    USING (current_setting('app.current_tenant', true) = 'BYPASS' OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid)
                    WITH CHECK (current_setting('app.current_tenant', true) = 'BYPASS' OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid);
                END IF;
            END $$;""",
            "ALTER TABLE product_catalog ENABLE ROW LEVEL SECURITY;",
            "ALTER TABLE product_catalog FORCE ROW LEVEL SECURITY;",
            """DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'product_catalog' AND policyname = 'tenant_isolation_product_catalog') THEN
                    CREATE POLICY tenant_isolation_product_catalog ON product_catalog AS PERMISSIVE FOR ALL
                    USING (current_setting('app.current_tenant', true) = 'BYPASS' OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid)
                    WITH CHECK (current_setting('app.current_tenant', true) = 'BYPASS' OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid);
                END IF;
            END $$;""",
            "ALTER TABLE harvest_logs ENABLE ROW LEVEL SECURITY;",
            "ALTER TABLE harvest_logs FORCE ROW LEVEL SECURITY;",
            """DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'harvest_logs' AND policyname = 'tenant_isolation_harvest_logs') THEN
                    CREATE POLICY tenant_isolation_harvest_logs ON harvest_logs AS PERMISSIVE FOR ALL
                    USING (current_setting('app.current_tenant', true) = 'BYPASS' OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid)
                    WITH CHECK (current_setting('app.current_tenant', true) = 'BYPASS' OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid);
                END IF;
            END $$;"""
        ]
        for cmd in rls_commands:
            await conn.execute(text(cmd))
    logger.info("Database schema and RLS policies initialized successfully.")
