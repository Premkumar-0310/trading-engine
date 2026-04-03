from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime

class UserRegister(BaseModel):
    username: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: str
    username: str
    email: str
    balance: float
    class Config:
        from_attributes = True

class OrderCreate(BaseModel):
    symbol: str
    side: str      # buy or sell
    type: str      # market or limit
    price: float
    quantity: float

class OrderOut(BaseModel):
    id: str
    symbol: str
    side: str
    type: str
    price: float
    quantity: float
    filled_quantity: float
    status: str
    created_at: datetime
    class Config:
        from_attributes = True

class TradeOut(BaseModel):
    id: str
    symbol: str
    price: float
    quantity: float
    executed_at: datetime
    class Config:
        from_attributes = True

class PortfolioOut(BaseModel):
    symbol: str
    quantity: float
    avg_price: float
    class Config:
        from_attributes = True
