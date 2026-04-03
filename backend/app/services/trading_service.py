import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../app'))

from matching_engine import MatchingEngine
from sqlalchemy.orm import Session
from app.models.models import Order, Trade, Portfolio, User
import uuid

# Global matching engine instance
engine = MatchingEngine()

# Pre-load symbols
SYMBOLS = ["RELIANCE", "TCS", "INFY", "HDFC", "WIPRO"]
for symbol in SYMBOLS:
    engine.add_symbol(symbol)

def place_order(db: Session, user_id: str, symbol: str, side: str,
                order_type: str, price: float, quantity: float):

    order_id = str(uuid.uuid4())

    # Save order to DB
    db_order = Order(
        id=order_id,
        user_id=user_id,
        symbol=symbol,
        side=side,
        type=order_type,
        price=price,
        quantity=quantity,
    )
    db.add(db_order)
    db.commit()

    # Run through C++ matching engine
    trades = engine.place_order(order_id, user_id, symbol, side, order_type, price, quantity)

    executed_trades = []
    for t in trades:
        # Save trade to DB
        trade = Trade(
            id=str(uuid.uuid4()),
            buy_order_id=t["buy_order_id"],
            sell_order_id=t["sell_order_id"],
            symbol=t["symbol"],
            price=t["price"],
            quantity=t["quantity"],
        )
        db.add(trade)

        # Update portfolios
        _update_portfolio(db, t)
        executed_trades.append(trade)

    # Update order status
    if executed_trades:
        total_filled = sum(t.quantity for t in executed_trades)
        db_order.filled_quantity = total_filled
        db_order.status = "filled" if total_filled >= quantity else "partial"

    db.commit()
    return db_order, executed_trades

def _update_portfolio(db: Session, trade: dict):
    # Update buyer portfolio
    buy_order = db.query(Order).filter(Order.id == trade["buy_order_id"]).first()
    sell_order = db.query(Order).filter(Order.id == trade["sell_order_id"]).first()

    if buy_order:
        portfolio = db.query(Portfolio).filter(
            Portfolio.user_id == buy_order.user_id,
            Portfolio.symbol == trade["symbol"]
        ).first()

        if portfolio:
            total_qty = portfolio.quantity + trade["quantity"]
            portfolio.avg_price = ((portfolio.avg_price * portfolio.quantity) +
                                  (trade["price"] * trade["quantity"])) / total_qty
            portfolio.quantity = total_qty
        else:
            db.add(Portfolio(
                user_id=buy_order.user_id,
                symbol=trade["symbol"],
                quantity=trade["quantity"],
                avg_price=trade["price"]
            ))

        # Deduct balance from buyer
        buyer = db.query(User).filter(User.id == buy_order.user_id).first()
        if buyer:
            buyer.balance -= trade["price"] * trade["quantity"]

    if sell_order:
        # Reduce portfolio for seller
        portfolio = db.query(Portfolio).filter(
            Portfolio.user_id == sell_order.user_id,
            Portfolio.symbol == trade["symbol"]
        ).first()
        if portfolio:
            portfolio.quantity -= trade["quantity"]

        # Add balance to seller
        seller = db.query(User).filter(User.id == sell_order.user_id).first()
        if seller:
            seller.balance += trade["price"] * trade["quantity"]

def get_order_book(symbol: str):
    return engine.get_order_book(symbol)
