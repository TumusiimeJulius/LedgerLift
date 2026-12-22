
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import agent
from app.core.config import settings
from app.database.init_db import initialize_database

from app.api import (
    auth,
    users,
    suppliers,
    purchase_orders,
    invoices,
    invoice_items,
    purchase_order_items,
    goods_receipts,
    goods_receipt_items,
    discrepancies,
    reconciliations,
    approvals,
    financial_policies,
    documents,
    notifications,
    payments,
    system_settings,
    escalations,
    financial_assistant,
)

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.PROJECT_VERSION,
    description="LedgerLift - Autonomous Invoice Discrepancy Resolution System",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_PREFIX = settings.API_V1_PREFIX

app.include_router(auth.router, prefix=f"{API_PREFIX}/auth", tags=["Authentication"])
app.include_router(users.router, prefix=f"{API_PREFIX}/users", tags=["Users"])
app.include_router(suppliers.router, prefix=f"{API_PREFIX}/suppliers", tags=["Suppliers"])
app.include_router(purchase_orders.router, prefix=f"{API_PREFIX}/purchase-orders", tags=["Purchase Orders"])
app.include_router(invoices.router, prefix=f"{API_PREFIX}/invoices", tags=["Invoices"])
app.include_router(invoice_items.router, prefix=f"{API_PREFIX}/invoice-items", tags=["Invoice Items"])
app.include_router(purchase_order_items.router, prefix=f"{API_PREFIX}/purchase-order-items", tags=["Purchase Order Items"])
app.include_router(goods_receipts.router, prefix=f"{API_PREFIX}/goods-receipts", tags=["Goods Receipts"])
app.include_router(goods_receipt_items.router, prefix=f"{API_PREFIX}/goods-receipt-items", tags=["Goods Receipt Items"])
app.include_router(discrepancies.router, prefix=f"{API_PREFIX}/discrepancies", tags=["Discrepancies"])
app.include_router(escalations.router, prefix=f"{API_PREFIX}/escalations", tags=["Escalations"])
app.include_router(reconciliations.router, prefix=f"{API_PREFIX}/reconciliations", tags=["Reconciliations"])
app.include_router(approvals.router, prefix=f"{API_PREFIX}/approvals", tags=["Approvals"])
app.include_router(financial_policies.router, prefix=f"{API_PREFIX}/financial-policies", tags=["Financial Policies"])
app.include_router(documents.router, prefix=f"{API_PREFIX}/documents", tags=["Documents"])
app.include_router(notifications.router, prefix=f"{API_PREFIX}/notifications", tags=["Notifications"])
app.include_router(payments.router, prefix=API_PREFIX, tags=["Payments"])
app.include_router(system_settings.router, prefix=f"{API_PREFIX}/system-settings", tags=["System Settings"])
app.include_router(agent.router, prefix=f"{API_PREFIX}/agent", tags=["Autonomous Agent"])

app.include_router(
    financial_assistant.router,
    prefix=f"{API_PREFIX}/financial-assistant",
    tags=["AI Financial Assistant"],
)


@app.on_event("startup")
def startup_event():
    initialize_database()


@app.get("/", tags=["Health"])
def root():
    return {
        "message": "Welcome to LedgerLift API",
        "version": settings.PROJECT_VERSION,
        "status": "running",
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "application": settings.PROJECT_NAME,
    }
