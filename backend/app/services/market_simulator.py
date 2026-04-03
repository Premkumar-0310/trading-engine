import asyncio
import yfinance as yf
import random
from datetime import datetime, timedelta
from collections import defaultdict
from typing import Callable, List

SYMBOL_MAP = {
    "RELIANCE": "RELIANCE.NS",
    "TCS":      "TCS.NS",
    "INFY":     "INFY.NS",
    "HDFC":     "HDFCBANK.NS",
    "WIPRO":    "WIPRO.NS",
}

BASE_PRICES = {
    "RELIANCE": 1348.0,
    "TCS":      3800.0,
    "INFY":     1500.0,
    "HDFC":     1700.0,
    "WIPRO":    450.0,
}

candles = defaultdict(list)
current_prices = {}
subscribers = defaultdict(list)
price_callbacks: List[Callable] = []
market_open = False

def add_price_callback(callback):
    price_callbacks.append(callback)

def get_minute_timestamp(dt):
    return int(dt.replace(second=0, microsecond=0).timestamp())

def generate_simulated_candles(symbol: str, base_price: float) -> list:
    """Generate simulated candles when market is closed"""
    result = []
    price = base_price
    now = datetime.now().replace(second=0, microsecond=0)

    for i in range(60, 0, -1):
        t = now - timedelta(minutes=i)
        open_p = round(price, 2)
        change = random.gauss(0, 0.003)
        close_p = round(price * (1 + change), 2)
        high_p  = round(max(open_p, close_p) * (1 + abs(random.gauss(0, 0.001))), 2)
        low_p   = round(min(open_p, close_p) * (1 - abs(random.gauss(0, 0.001))), 2)
        result.append({
            "time":   get_minute_timestamp(t),
            "open":   open_p,
            "high":   high_p,
            "low":    low_p,
            "close":  close_p,
            "volume": random.randint(1000, 50000),
        })
        price = close_p

    current_prices[symbol] = price
    return result

def fetch_historical_candles(symbol: str) -> list:
    """Fetch real candles from Yahoo Finance"""
    try:
        ticker = yf.Ticker(SYMBOL_MAP[symbol])

        # Try 5 days with 1m interval to get more data
        hist = ticker.history(period="5d", interval="1m")

        if hist.empty:
            print(f"⚠️ No data for {symbol}, using simulated candles")
            return []

        result = []
        for dt, row in hist.iterrows():
            t = int(dt.timestamp())
            result.append({
                "time":   t,
                "open":   round(float(row["Open"]), 2),
                "high":   round(float(row["High"]), 2),
                "low":    round(float(row["Low"]), 2),
                "close":  round(float(row["Close"]), 2),
                "volume": int(row["Volume"]),
            })

        # Deduplicate by time
        seen = set()
        unique = []
        for c in result:
            if c["time"] not in seen:
                seen.add(c["time"])
                unique.append(c)

        unique.sort(key=lambda x: x["time"])
        print(f"✅ {symbol}: {len(unique)} candles — Last: ₹{unique[-1]['close']}")
        return unique

    except Exception as e:
        print(f"❌ Error fetching {symbol}: {e}")
        return []

def fetch_current_price(symbol: str) -> float:
    """Fetch latest price"""
    try:
        ticker = yf.Ticker(SYMBOL_MAP[symbol])
        hist = ticker.history(period="1d", interval="1m")
        if not hist.empty:
            return round(float(hist["Close"].iloc[-1]), 2)
    except Exception as e:
        print(f"❌ Price error {symbol}: {e}")
    return current_prices.get(symbol, BASE_PRICES.get(symbol, 0.0))

def update_candle(symbol, price, volume):
    now = datetime.now()
    t = get_minute_timestamp(now)
    symbol_candles = candles[symbol]

    if not symbol_candles or symbol_candles[-1]["time"] != t:
        symbol_candles.append({
            "time": t, "open": price, "high": price,
            "low": price, "close": price, "volume": volume,
        })
        if len(symbol_candles) > 400:
            symbol_candles.pop(0)
    else:
        c = symbol_candles[-1]
        c["high"] = max(c["high"], price)
        c["low"]  = min(c["low"],  price)
        c["close"] = price
        c["volume"] += volume

def generate_market_closed_tick(symbol: str) -> dict:
    """Generate realistic tick when market is closed"""
    price = current_prices.get(symbol, BASE_PRICES[symbol])
    change = random.gauss(0, 0.0008)
    mean_rev = (BASE_PRICES[symbol] - price) * 0.001
    new_price = round(price * (1 + change) + mean_rev, 2)
    new_price = max(new_price, BASE_PRICES[symbol] * 0.7)
    current_prices[symbol] = new_price
    return {
        "symbol": symbol,
        "price": new_price,
        "volume": random.randint(100, 5000),
        "timestamp": datetime.now().isoformat(),
        "simulated": True,
    }

def get_candles(symbol):
    return candles[symbol]

def get_current_price(symbol):
    return current_prices.get(symbol, BASE_PRICES.get(symbol, 0.0))

async def add_subscriber(symbol, ws):
    subscribers[symbol].append(ws)

async def remove_subscriber(symbol, ws):
    if ws in subscribers[symbol]:
        subscribers[symbol].remove(ws)

async def broadcast_tick(symbol, tick):
    dead = []
    for ws in subscribers[symbol]:
        try:
            await ws.send_json({"type": "tick", "data": tick})
        except:
            dead.append(ws)
    for ws in dead:
        await remove_subscriber(symbol, ws)

async def refresh_candles(symbol: str):
    loop = asyncio.get_event_loop()
    data = await loop.run_in_executor(None, fetch_historical_candles, symbol)
    if data:
        candles[symbol] = data
        current_prices[symbol] = data[-1]["close"]
        BASE_PRICES[symbol] = data[-1]["close"]
        return True
    return False

async def run_simulator():
    global market_open
    SYMBOLS = list(SYMBOL_MAP.keys())
    print("📈 Loading market data from Yahoo Finance...")

    # Load real historical candles
    loaded = 0
    for symbol in SYMBOLS:
        success = await refresh_candles(symbol)
        if not success:
            # Fallback to simulated candles
            base = BASE_PRICES[symbol]
            candles[symbol] = generate_simulated_candles(symbol, base)
            print(f"📊 {symbol}: Using simulated candles (market closed)")
        else:
            loaded += 1

    market_open = loaded > 0
    print(f"✅ Data loaded! Market {'OPEN' if market_open else 'CLOSED'} — {'Real' if market_open else 'Simulated'} prices")

    tick_count = 0

    while True:
        for symbol in SYMBOLS:
            if market_open:
                # Market open — fetch real price every 60s
                if tick_count % 60 == 0:
                    loop = asyncio.get_event_loop()
                    price = await loop.run_in_executor(None, fetch_current_price, symbol)
                    if price > 0:
                        current_prices[symbol] = price
                        tick = {
                            "symbol": symbol,
                            "price": price,
                            "volume": random.randint(100, 5000),
                            "timestamp": datetime.now().isoformat(),
                        }
                        update_candle(symbol, price, tick["volume"])
                        await broadcast_tick(symbol, tick)
                        for cb in price_callbacks:
                            await cb(symbol, price, tick["timestamp"])
            else:
                # Market closed — use simulated ticks every second
                tick = generate_market_closed_tick(symbol)
                update_candle(symbol, tick["price"], tick["volume"])
                await broadcast_tick(symbol, tick)
                for cb in price_callbacks:
                    await cb(symbol, tick["price"], tick["timestamp"])

        tick_count += 1

        # Refresh candles every 5 minutes when market is open
        if market_open and tick_count % 300 == 0:
            print("🔄 Refreshing candle history...")
            for symbol in SYMBOLS:
                await refresh_candles(symbol)

        await asyncio.sleep(1)
