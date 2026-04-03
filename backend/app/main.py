from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import auth, trading, websocket
from app.api import market, strategies
from app.core.database import init_db
from app.services.market_simulator import run_simulator, add_price_callback
import asyncio

app = FastAPI(title="Trading Engine API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup():
    init_db()
    print("✅ Database initialized")

    # Register strategy manager as price callback
    from app.api.strategies import manager
    async def strategy_callback(symbol, price, timestamp):
        result = manager.on_price(symbol, price, timestamp)
        signal = result.get("signal", "HOLD")
        if signal in ["BUY", "SELL", "EXIT"]:
            print(f"📊 [{symbol}] {signal} @ ₹{price:.2f} | Z-Score: {result.get('zscore', 0):.3f}")

    add_price_callback(strategy_callback)

    asyncio.create_task(run_simulator())
    print("📈 Market simulator started")

app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(trading.router, prefix="/api/trading", tags=["Trading"])
app.include_router(websocket.router, tags=["WebSocket"])
app.include_router(market.router, tags=["Market"])
app.include_router(strategies.router, tags=["Strategies"])

@app.get("/")
def root():
    return {"message": "Trading Engine API 🚀"}
