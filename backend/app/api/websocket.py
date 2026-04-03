from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.services.trading_service import get_order_book
import asyncio
import json

router = APIRouter()

class ConnectionManager:
    def __init__(self):
        self.active: dict = {}

    async def connect(self, symbol: str, ws: WebSocket):
        await ws.accept()
        if symbol not in self.active:
            self.active[symbol] = []
        self.active[symbol].append(ws)

    def disconnect(self, symbol: str, ws: WebSocket):
        if symbol in self.active:
            self.active[symbol].remove(ws)

    async def broadcast(self, symbol: str, data: dict):
        if symbol in self.active:
            for ws in self.active[symbol]:
                try:
                    await ws.send_json(data)
                except:
                    pass

manager = ConnectionManager()

@router.websocket("/ws/{symbol}")
async def websocket_endpoint(websocket: WebSocket, symbol: str):
    await manager.connect(symbol, websocket)
    try:
        while True:
            # Send live order book every second
            order_book = get_order_book(symbol)
            await websocket.send_json({"type": "orderbook", "data": order_book})
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        manager.disconnect(symbol, websocket)
