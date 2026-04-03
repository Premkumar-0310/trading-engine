from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.auth import decode_token
from app.models.models import User, Order, Trade, Portfolio
from app.schemas.schemas import OrderCreate, OrderOut, TradeOut, PortfolioOut
from app.services.trading_service import place_order, get_order_book
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List

router = APIRouter()
security = HTTPBearer()

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security), db: Session = Depends(get_db)):
    try:
        user_id = decode_token(credentials.credentials)
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(401, "User not found")
        return user
    except:
        raise HTTPException(401, "Invalid token")

@router.post("/orders", response_model=OrderOut)
def create_order(data: OrderCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if data.side not in ["buy", "sell"]:
        raise HTTPException(400, "Side must be buy or sell")
    if data.type not in ["market", "limit"]:
        raise HTTPException(400, "Type must be market or limit")
    if data.quantity <= 0 or data.price <= 0:
        raise HTTPException(400, "Quantity and price must be positive")

    order, trades = place_order(db, user.id, data.symbol, data.side, data.type, data.price, data.quantity)
    return order

@router.get("/orders", response_model=List[OrderOut])
def get_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Order).filter(Order.user_id == user.id).order_by(Order.created_at.desc()).all()

@router.get("/trades", response_model=List[TradeOut])
def get_trades(symbol: str = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = db.query(Trade)
    if symbol:
        query = query.filter(Trade.symbol == symbol)
    return query.order_by(Trade.executed_at.desc()).limit(50).all()

@router.get("/portfolio", response_model=List[PortfolioOut])
def get_portfolio(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Portfolio).filter(Portfolio.user_id == user.id).all()

@router.get("/orderbook/{symbol}")
def orderbook(symbol: str):
    return get_order_book(symbol)

@router.get("/me")
def get_me(user: User = Depends(get_current_user)):
    return {"id": user.id, "username": user.username, "email": user.email, "balance": user.balance}
