from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.services.market_simulator import (
    get_candles, get_current_price, add_subscriber,
    remove_subscriber, current_prices
)
import asyncio

router = APIRouter()

@router.get("/api/market/candles/{symbol}")
async def get_candles_endpoint(symbol: str):
    return {"symbol": symbol, "candles": get_candles(symbol)}

@router.get("/api/market/prices")
async def get_prices():
    return current_prices

@router.websocket("/ws/market/{symbol}")
async def market_websocket(websocket: WebSocket, symbol: str):
    await websocket.accept()
    await add_subscriber(symbol, websocket)
    try:
        # Send candles immediately — already clean unix timestamps
        await websocket.send_json({
            "type": "candles",
            "data": get_candles(symbol)
        })
        await websocket.send_json({
            "type": "price",
            "data": get_current_price(symbol)
        })
        while True:
            await asyncio.sleep(30)
            await websocket.send_json({"type": "ping"})
    except WebSocketDisconnect:
        await remove_subscriber(symbol, websocket)
    except:
        await remove_subscriber(symbol, websocket)
