from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.auth import decode_token
from app.models.models import User
from strategies import StrategyManager

router = APIRouter()
security = HTTPBearer()

# Global strategy manager
manager = StrategyManager()
SYMBOLS = ["RELIANCE", "TCS", "INFY", "HDFC", "WIPRO"]

# Initialize strategies for all symbols
for symbol in SYMBOLS:
    manager.add_mean_reversion(
        symbol,
        window=20,
        entry_z=2.0,
        exit_z=0.5,
        position_size=100.0
    )

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    try:
        user_id = decode_token(credentials.credentials)
        user = db.query(User).filter(User.id == user_id).first()
        if not user: raise HTTPException(401, "User not found")
        return user
    except:
        raise HTTPException(401, "Invalid token")

@router.get("/api/strategies/stats")
def get_all_stats(user: User = Depends(get_current_user)):
    return manager.get_all_stats()

@router.get("/api/strategies/stats/{symbol}")
def get_stats(symbol: str, user: User = Depends(get_current_user)):
    return manager.get_stats(symbol)

@router.get("/api/strategies/trades/{symbol}")
def get_trades(symbol: str, user: User = Depends(get_current_user)):
    return manager.get_trade_log(symbol)

@router.post("/api/strategies/reset/{symbol}")
def reset_strategy(symbol: str, user: User = Depends(get_current_user)):
    manager.reset(symbol)
    return {"message": f"Strategy reset for {symbol}"}
