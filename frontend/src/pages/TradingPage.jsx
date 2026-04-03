import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import OrderBook from "../components/OrderBook";
import OrderForm from "../components/OrderForm";
import CandlestickChart from "../components/CandlestickChart";

const SYMBOLS = ["RELIANCE", "TCS", "INFY", "HDFC", "WIPRO"];

export default function TradingPage() {
  const { user, token, logout, updateUser } = useAuth();
  const [activeSymbol, setActiveSymbol] = useState("RELIANCE");
  const [orders, setOrders] = useState([]);
  const [portfolio, setPortfolio] = useState([]);
  const [activeTab, setActiveTab] = useState("orders");
  const [prices, setPrices] = useState({});

  const fetchData = async () => {
    const [ordersRes, portfolioRes, meRes, pricesRes] = await Promise.all([
      fetch("/api/trading/orders", { headers: { Authorization: `Bearer ${token}` } }),
      fetch("/api/trading/portfolio", { headers: { Authorization: `Bearer ${token}` } }),
      fetch("/api/trading/me", { headers: { Authorization: `Bearer ${token}` } }),
      fetch("/api/market/prices"),
    ]);
    setOrders(await ordersRes.json());
    setPortfolio(await portfolioRes.json());
    const me = await meRes.json();
    updateUser(me);
    setPrices(await pricesRes.json());
  };

  useEffect(() => { fetchData(); }, []);

  // Live prices via WebSocket
  useEffect(() => {
    const ws = new WebSocket(`ws://localhost:8000/ws/market/${activeSymbol}`);
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === "tick") {
        setPrices(p => ({ ...p, [activeSymbol]: msg.data.price }));
      }
    };
    return () => ws.close();
  }, [activeSymbol]);

  const statusColor = (s) => ({ filled: "var(--green)", partial: "var(--yellow)", open: "var(--blue)", cancelled: "var(--red)" }[s] || "var(--muted)");

  return (
    <div style={styles.app}>
      {/* Top bar */}
      <div style={styles.topbar}>
        <div style={styles.logoRow}>
          <span style={styles.logoIcon}>⚡</span>
          <span style={styles.logoText}>TradingEngine</span>
        </div>
        <div style={styles.symbolTabs}>
          {SYMBOLS.map(s => (
            <button key={s} onClick={() => setActiveSymbol(s)}
              style={{ ...styles.symbolTab, ...(activeSymbol === s ? styles.symbolTabActive : {}) }}>
              <span>{s}</span>
              {prices[s] && <span style={{ fontSize: "0.7rem", color: "var(--green)", fontFamily: "var(--mono)" }}>₹{prices[s].toFixed(0)}</span>}
            </button>
          ))}
        </div>
        <div style={styles.userInfo}>
          <span style={styles.balanceDisplay}>
            💰 ₹{user?.balance?.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
          </span>
          <span style={styles.username}>👤 {user?.username}</span>
          <button onClick={logout} style={styles.logoutBtn}>Logout</button>
        </div>
      </div>

      {/* Main layout */}
      <div style={styles.main}>
        {/* Left: Order Book */}
        <div style={styles.leftCol}>
          <OrderBook symbol={activeSymbol} />
        </div>

        {/* Center: Chart + Bottom Panel */}
        <div style={styles.centerCol}>
          <div style={styles.chartArea}>
            <CandlestickChart symbol={activeSymbol} />
          </div>
          <div style={styles.bottomPanel}>
            <div style={styles.tabs}>
              {["orders", "portfolio"].map(t => (
                <button key={t} onClick={() => setActiveTab(t)}
                  style={{ ...styles.tab, ...(activeTab === t ? styles.tabActive : {}) }}>
                  {t === "orders" ? "📋 My Orders" : "�� Portfolio"}
                </button>
              ))}
              <button onClick={fetchData} style={styles.refreshBtn}>↻</button>
            </div>

            {activeTab === "orders" && (
              <div style={styles.table}>
                <div style={{ ...styles.tableRow, ...styles.tableHeader }}>
                  <span>Symbol</span><span>Side</span><span>Type</span>
                  <span>Price</span><span>Qty</span><span>Filled</span><span>Status</span>
                </div>
                {orders.length === 0 && <p style={styles.empty}>No orders yet</p>}
                {orders.map(o => (
                  <div key={o.id} style={styles.tableRow}>
                    <span style={{ color: "var(--yellow)", fontFamily: "var(--mono)" }}>{o.symbol}</span>
                    <span style={{ color: o.side === "buy" ? "var(--green)" : "var(--red)", fontFamily: "var(--mono)", fontWeight: 700 }}>{o.side.toUpperCase()}</span>
                    <span style={{ color: "var(--muted)", fontFamily: "var(--mono)" }}>{o.type}</span>
                    <span style={{ fontFamily: "var(--mono)" }}>₹{o.price.toFixed(2)}</span>
                    <span style={{ fontFamily: "var(--mono)" }}>{o.quantity}</span>
                    <span style={{ fontFamily: "var(--mono)" }}>{o.filled_quantity}</span>
                    <span style={{ color: statusColor(o.status), fontFamily: "var(--mono)", fontSize: "0.75rem" }}>{o.status}</span>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "portfolio" && (
              <div style={styles.table}>
                <div style={{ ...styles.tableRow, ...styles.tableHeader }}>
                  <span>Symbol</span><span>Qty</span><span>Avg Price</span><span>Current</span><span>P&L</span>
                </div>
                {portfolio.length === 0 && <p style={styles.empty}>No holdings yet</p>}
                {portfolio.filter(p => p.quantity > 0).map(p => {
                  const current = prices[p.symbol] || p.avg_price;
                  const pnl = (current - p.avg_price) * p.quantity;
                  const pnlPct = ((current - p.avg_price) / p.avg_price) * 100;
                  return (
                    <div key={p.symbol} style={styles.tableRow}>
                      <span style={{ color: "var(--yellow)", fontFamily: "var(--mono)" }}>{p.symbol}</span>
                      <span style={{ fontFamily: "var(--mono)" }}>{p.quantity.toFixed(2)}</span>
                      <span style={{ fontFamily: "var(--mono)" }}>₹{p.avg_price.toFixed(2)}</span>
                      <span style={{ fontFamily: "var(--mono)", color: "var(--blue)" }}>₹{current.toFixed(2)}</span>
                      <span style={{ fontFamily: "var(--mono)", color: pnl >= 0 ? "var(--green)" : "var(--red)", fontWeight: 700 }}>
                        {pnl >= 0 ? "+" : ""}₹{pnl.toFixed(0)} ({pnlPct.toFixed(1)}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Order Form */}
        <div style={styles.rightCol}>
          <OrderForm onOrderPlaced={fetchData} selectedSymbol={activeSymbol} />
        </div>
      </div>
    </div>
  );
}

const styles = {
  app: { height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" },
  topbar: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 16px", borderBottom: "1px solid var(--border)", background: "var(--surface)", flexShrink: 0, gap: 12 },
  logoRow: { display: "flex", alignItems: "center", gap: 8, flexShrink: 0 },
  logoIcon: { fontSize: "1.2rem" },
  logoText: { fontFamily: "var(--mono)", fontWeight: 700, fontSize: "0.95rem", whiteSpace: "nowrap" },
  symbolTabs: { display: "flex", gap: 2, flex: 1, justifyContent: "center" },
  symbolTab: { background: "transparent", color: "var(--muted)", padding: "5px 10px", fontSize: "0.75rem", fontFamily: "var(--mono)", fontWeight: 600, display: "flex", flexDirection: "column", alignItems: "center", gap: 1, borderRadius: 6 },
  symbolTabActive: { background: "var(--surface2)", color: "var(--yellow)", border: "1px solid var(--border)" },
  userInfo: { display: "flex", alignItems: "center", gap: 10, flexShrink: 0 },
  balanceDisplay: { fontSize: "0.8rem", fontFamily: "var(--mono)", color: "var(--green)", background: "rgba(0,255,136,0.08)", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(0,255,136,0.2)" },
  username: { fontSize: "0.78rem", color: "var(--muted)", fontFamily: "var(--mono)" },
  logoutBtn: { background: "var(--surface2)", color: "var(--muted)", padding: "5px 10px", fontSize: "0.75rem", border: "1px solid var(--border)" },
  main: { flex: 1, display: "grid", gridTemplateColumns: "240px 1fr 220px", gap: 8, padding: 8, overflow: "hidden", minHeight: 0 },
  leftCol: { overflow: "hidden", minHeight: 0 },
  centerCol: { display: "flex", flexDirection: "column", gap: 8, minHeight: 0, overflow: "hidden" },
  chartArea: { flex: "0 0 55%", minHeight: 0 },
  bottomPanel: { flex: 1, display: "flex", flexDirection: "column", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden", minHeight: 0 },
  rightCol: { overflow: "auto" },
  tabs: { display: "flex", gap: 4, padding: "8px 10px", borderBottom: "1px solid var(--border)", alignItems: "center", flexShrink: 0 },
  tab: { background: "transparent", color: "var(--muted)", padding: "5px 12px", fontSize: "0.75rem" },
  tabActive: { background: "var(--surface2)", color: "var(--text)", borderRadius: 6 },
  refreshBtn: { marginLeft: "auto", background: "var(--surface2)", color: "var(--muted)", padding: "4px 8px", fontSize: "0.8rem", border: "1px solid var(--border)" },
  table: { flex: 1, overflowY: "auto", padding: "4px 10px 10px" },
  tableHeader: { color: "var(--muted) !important", fontSize: "0.65rem !important", textTransform: "uppercase", letterSpacing: "0.06em", borderBottom: "1px solid var(--border)", paddingBottom: 6, marginBottom: 2 },
  tableRow: { display: "grid", gridTemplateColumns: "repeat(7, 1fr)", padding: "6px 4px", fontSize: "0.78rem", borderBottom: "1px solid rgba(255,255,255,0.03)" },
  empty: { textAlign: "center", color: "var(--muted)", padding: 20, fontSize: "0.8rem" },
};
