from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="InvestIQ API", version="0.1.0", description="Milestone 1 local API scaffold. No broker execution.")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

class Holding(BaseModel):
    symbol: str = Field(min_length=1, max_length=20)
    quantity: float = Field(gt=0)
    average_price: float = Field(gt=0)
    reference_price: float = Field(gt=0)

@app.get("/health")
def health():
    return {"status": "ok", "milestone": 1, "market_data": "not_connected"}

@app.post("/portfolio/summary")
def portfolio_summary(holdings: list[Holding]):
    invested = sum(h.quantity * h.average_price for h in holdings)
    value = sum(h.quantity * h.reference_price for h in holdings)
    pnl = value - invested
    return {"holdings_count": len(holdings), "invested": round(invested, 2), "reference_value": round(value, 2), "unrealised_pnl": round(pnl, 2), "return_pct": round((pnl / invested * 100), 2) if invested else 0, "note": "Uses user-entered reference prices; not live market data."}
