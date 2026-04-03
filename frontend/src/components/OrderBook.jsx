import { useEffect, useState, useRef } from "react";

export default function OrderBook({ symbol }) {
  const [book, setBook] = useState({ bids: [], asks: [] });
  const wsRef = useRef(null);

  useEffect(() => {
    if (!symbol) return;
    wsRef.current = new WebSocket(`ws://localhost:8000/ws/${symbol}`);
    wsRef.current.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === "orderbook") setBook(msg.data);
    };
    return () => wsRef.current?.close();
  }, [symbol]);

  const maxQty = Math.max(
    ...book.bids.map(b => b.quantity),
    ...book.asks.map(a => a.quantity), 1
  );

  return (
    <div style={styles.card}>
      <h3 style={styles.title}>Order Book <span style={styles.symbol}>{symbol}</span></h3>
      <div style={styles.header}>
        <span>Price</span>
        <span>Quantity</span>
      </div>

      {/* Asks (sell orders) - reversed so lowest ask is closest to mid */}
      <div style={{ marginBottom: 4 }}>
        {book.asks.slice(0, 8).reverse().map((ask, i) => (
          <div key={i} style={styles.row}>
            <div style={{ ...styles.bar, width: `${(ask.quantity / maxQty) * 100}%`, background: "rgba(255,59,92,0.12)" }} />
            <span style={{ ...styles.price, color: "var(--red)" }}>
              {ask.price.toFixed(2)}
            </span>
            <span style={styles.qty}>{ask.quantity.toFixed(2)}</span>
          </div>
        ))}
      </div>

      <div style={styles.spread}>
        {book.asks.length > 0 && book.bids.length > 0
          ? `Spread: ${(book.asks[book.asks.length - 1]?.price - book.bids[0]?.price).toFixed(2)}`
          : "No orders yet"}
      </div>

      {/* Bids (buy orders) */}
      <div>
        {book.bids.slice(0, 8).map((bid, i) => (
          <div key={i} style={styles.row}>
            <div style={{ ...styles.bar, width: `${(bid.quantity / maxQty) * 100}%`, background: "rgba(0,255,136,0.12)" }} />
            <span style={{ ...styles.price, color: "var(--green)" }}>
              {bid.price.toFixed(2)}
            </span>
            <span style={styles.qty}>{bid.quantity.toFixed(2)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const styles = {
  card: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 16, height: "100%" },
  title: { fontSize: "0.8rem", fontWeight: 700, fontFamily: "var(--mono)", marginBottom: 12, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em" },
  symbol: { color: "var(--yellow)", marginLeft: 6 },
  header: { display: "flex", justifyContent: "space-between", fontSize: "0.68rem", color: "var(--muted)", marginBottom: 6, padding: "0 4px", fontFamily: "var(--mono)" },
  row: { display: "flex", justifyContent: "space-between", padding: "3px 4px", position: "relative", borderRadius: 3 },
  bar: { position: "absolute", left: 0, top: 0, height: "100%", borderRadius: 3, transition: "width 0.3s" },
  price: { fontFamily: "var(--mono)", fontSize: "0.82rem", fontWeight: 600, position: "relative", zIndex: 1 },
  qty: { fontFamily: "var(--mono)", fontSize: "0.82rem", color: "var(--muted)", position: "relative", zIndex: 1 },
  spread: { textAlign: "center", fontSize: "0.72rem", color: "var(--muted)", padding: "6px 0", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)", margin: "4px 0", fontFamily: "var(--mono)" },
};
