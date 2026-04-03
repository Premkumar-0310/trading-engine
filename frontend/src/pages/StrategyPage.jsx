import { useState, useEffect, useRef } from "react";
import { useAuth } from "../context/AuthContext";

const SYMBOLS = ["RELIANCE", "TCS", "INFY", "HDFC", "WIPRO"];

const SIGNAL_COLORS = {
  BUY:  { bg: "rgba(0,255,136,0.1)", border: "var(--green)", color: "var(--green)" },
  SELL: { bg: "rgba(255,59,92,0.1)", border: "var(--red)",   color: "var(--red)"   },
  EXIT: { bg: "rgba(255,209,102,0.1)", border: "var(--yellow)", color: "var(--yellow)" },
  HOLD: { bg: "transparent",         border: "var(--border)", color: "var(--muted)" },
};

export default function StrategyPage() {
  const { token } = useAuth();
  const [stats, setStats] = useState([]);
  const [signals, setSignals] = useState({});
  const [tradeLogs, setTradeLogs] = useState({});
  const [activeSymbol, setActiveSymbol] = useState("RELIANCE");
  const wsRefs = useRef({});

  const fetchStats = async () => {
    const res = await fetch("/api/strategies/stats", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    setStats(data);
  };

  const fetchTrades = async (symbol) => {
    const res = await fetch(`/api/strategies/trades/${symbol}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    setTradeLogs(prev => ({ ...prev, [symbol]: data }));
  };

  // Connect to market WebSocket for each symbol to get live signals
  useEffect(() => {
    SYMBOLS.forEach(symbol => {
      const ws = new WebSocket(`ws://localhost:8000/ws/market/${symbol}`);
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.type === "tick") {
          // Fetch updated stats every 5 ticks
          fetchStats();
        }
      };
      wsRefs.current[symbol] = ws;
    });

    fetchStats();
    SYMBOLS.forEach(fetchTrades);

    // Refresh stats every 3 seconds
    const interval = setInterval(() => {
      fetchStats();
      fetchTrades(activeSymbol);
    }, 3000);

    return () => {
      clearInterval(interval);
      Object.values(wsRefs.current).forEach(ws => ws.close());
    };
  }, []);

  useEffect(() => {
    fetchTrades(activeSymbol);
  }, [activeSymbol]);

  const resetStrategy = async (symbol) => {
    await fetch(`/api/strategies/reset/${symbol}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    fetchStats();
    fetchTrades(symbol);
  };

  const activeStats = stats.find(s => s.symbol === activeSymbol);
  const activeTrades = tradeLogs[activeSymbol] || [];

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.titleRow}>
          <span style={styles.icon}>📊</span>
          <div>
            <h1 style={styles.title}>Mean Reversion Strategy</h1>
            <p style={styles.subtitle}>C++ powered • Live signals • Z-Score based</p>
          </div>
        </div>
        <div style={styles.explanation}>
          <span style={{ color: "var(--green)" }}>BUY</span> when Z &lt; -2.0 &nbsp;|&nbsp;
          <span style={{ color: "var(--red)" }}>SELL</span> when Z &gt; +2.0 &nbsp;|&nbsp;
          <span style={{ color: "var(--yellow)" }}>EXIT</span> when |Z| &lt; 0.5
        </div>
      </div>

      {/* Stats Cards */}
      <div style={styles.statsGrid}>
        {stats.map(s => {
          const isPos = s.total_pnl >= 0;
          return (
            <div key={s.symbol}
              onClick={() => setActiveSymbol(s.symbol)}
              style={{ ...styles.statCard, ...(activeSymbol === s.symbol ? styles.statCardActive : {}) }}>
              <div style={styles.statHeader}>
                <span style={styles.statSymbol}>{s.symbol}</span>
                <span style={{
                  ...styles.positionBadge,
                  background: s.current_position === "LONG" ? "rgba(0,255,136,0.15)" :
                              s.current_position === "SHORT" ? "rgba(255,59,92,0.15)" : "var(--surface3)",
                  color: s.current_position === "LONG" ? "var(--green)" :
                         s.current_position === "SHORT" ? "var(--red)" : "var(--muted)",
                }}>
                  {s.current_position}
                </span>
              </div>
              <div style={{ ...styles.pnl, color: isPos ? "var(--green)" : "var(--red)" }}>
                {isPos ? "+" : ""}₹{s.total_pnl?.toFixed(2)}
              </div>
              <div style={styles.statRow}>
                <span style={styles.statLabel}>Trades</span>
                <span style={styles.statValue}>{s.total_trades}</span>
              </div>
              <div style={styles.statRow}>
                <span style={styles.statLabel}>Win Rate</span>
                <span style={{ ...styles.statValue, color: s.win_rate >= 50 ? "var(--green)" : "var(--red)" }}>
                  {s.win_rate?.toFixed(1)}%
                </span>
              </div>
              <button onClick={(e) => { e.stopPropagation(); resetStrategy(s.symbol); }}
                style={styles.resetBtn}>Reset</button>
            </div>
          );
        })}
      </div>

      {/* Active Symbol Detail */}
      {activeStats && (
        <div style={styles.detail}>
          {/* Strategy Parameters */}
          <div style={styles.paramsCard}>
            <h3 style={styles.cardTitle}>⚙️ Strategy Config — {activeSymbol}</h3>
            <div style={styles.paramsGrid}>
              <div style={styles.param}>
                <span style={styles.paramLabel}>Window</span>
                <span style={styles.paramValue}>{activeStats.window} periods</span>
              </div>
              <div style={styles.param}>
                <span style={styles.paramLabel}>Entry Z-Score</span>
                <span style={styles.paramValue}>± {activeStats.entry_z}</span>
              </div>
              <div style={styles.param}>
                <span style={styles.paramLabel}>Exit Z-Score</span>
                <span style={styles.paramValue}>± {activeStats.exit_z}</span>
              </div>
              <div style={styles.param}>
                <span style={styles.paramLabel}>Position</span>
                <span style={styles.paramValue}>{activeStats.current_position}</span>
              </div>
              <div style={styles.param}>
                <span style={styles.paramLabel}>Total P&L</span>
                <span style={{ ...styles.paramValue, color: activeStats.total_pnl >= 0 ? "var(--green)" : "var(--red)", fontWeight: 700 }}>
                  ₹{activeStats.total_pnl?.toFixed(2)}
                </span>
              </div>
              <div style={styles.param}>
                <span style={styles.paramLabel}>Win Rate</span>
                <span style={{ ...styles.paramValue, color: activeStats.win_rate >= 50 ? "var(--green)" : "var(--red)" }}>
                  {activeStats.winning_trades}/{activeStats.total_trades} ({activeStats.win_rate?.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>

          {/* Trade Log */}
          <div style={styles.tradeLogCard}>
            <h3 style={styles.cardTitle}>📋 Trade Log — {activeSymbol}</h3>
            {activeTrades.length === 0 ? (
              <div style={styles.empty}>
                <span style={{ fontSize: "2rem" }}>⏳</span>
                <p>Waiting for trades... Strategy needs {activeStats.window} price ticks to warm up.</p>
              </div>
            ) : (
              <div style={styles.tradeTable}>
                <div style={styles.tradeHeader}>
                  <span>Type</span>
                  <span>Entry</span>
                  <span>Exit</span>
                  <span>P&L</span>
                  <span>Time</span>
                </div>
                {[...activeTrades].reverse().map((t, i) => (
                  <div key={i} style={styles.tradeRow}>
                    <span style={{ color: t.type === "LONG" ? "var(--green)" : "var(--red)", fontWeight: 700, fontFamily: "var(--mono)" }}>
                      {t.type === "LONG" ? "▲ LONG" : "▼ SHORT"}
                    </span>
                    <span style={{ fontFamily: "var(--mono)" }}>₹{parseFloat(t.entry).toFixed(2)}</span>
                    <span style={{ fontFamily: "var(--mono)" }}>₹{parseFloat(t.exit).toFixed(2)}</span>
                    <span style={{ fontFamily: "var(--mono)", color: t.pnl >= 0 ? "var(--green)" : "var(--red)", fontWeight: 700 }}>
                      {t.pnl >= 0 ? "+" : ""}₹{parseFloat(t.pnl).toFixed(2)}
                    </span>
                    <span style={{ fontFamily: "var(--mono)", fontSize: "0.72rem", color: "var(--muted)" }}>
                      {new Date(t.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  page: { height: "100%", overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 20 },
  header: { display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 },
  titleRow: { display: "flex", alignItems: "center", gap: 12 },
  icon: { fontSize: "2rem", background: "var(--surface2)", width: 48, height: 48, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 12, border: "1px solid var(--border)" },
  title: { fontSize: "1.1rem", fontWeight: 800, fontFamily: "var(--mono)" },
  subtitle: { fontSize: "0.75rem", color: "var(--muted)", marginTop: 2 },
  explanation: { fontSize: "0.78rem", fontFamily: "var(--mono)", color: "var(--muted)", background: "var(--surface)", border: "1px solid var(--border)", padding: "8px 16px", borderRadius: 8 },
  statsGrid: { display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 10 },
  statCard: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 14, cursor: "pointer", transition: "border-color 0.2s", display: "flex", flexDirection: "column", gap: 6 },
  statCardActive: { borderColor: "var(--accent, var(--blue))", background: "var(--surface2)" },
  statHeader: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  statSymbol: { fontFamily: "var(--mono)", fontWeight: 700, fontSize: "0.85rem", color: "var(--yellow)" },
  positionBadge: { fontSize: "0.65rem", fontWeight: 700, padding: "2px 8px", borderRadius: 4, fontFamily: "var(--mono)" },
  pnl: { fontFamily: "var(--mono)", fontWeight: 800, fontSize: "1.1rem" },
  statRow: { display: "flex", justifyContent: "space-between", fontSize: "0.75rem" },
  statLabel: { color: "var(--muted)" },
  statValue: { fontFamily: "var(--mono)", fontWeight: 600 },
  resetBtn: { background: "var(--surface3)", color: "var(--muted)", padding: "4px 8px", fontSize: "0.7rem", border: "1px solid var(--border)", marginTop: 4 },
  detail: { display: "grid", gridTemplateColumns: "320px 1fr", gap: 16, flex: 1 },
  paramsCard: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 16, height: "fit-content" },
  cardTitle: { fontSize: "0.8rem", fontWeight: 700, fontFamily: "var(--mono)", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 14 },
  paramsGrid: { display: "flex", flexDirection: "column", gap: 10 },
  param: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" },
  paramLabel: { fontSize: "0.78rem", color: "var(--muted)" },
  paramValue: { fontFamily: "var(--mono)", fontSize: "0.82rem", fontWeight: 600 },
  tradeLogCard: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 16, overflow: "hidden", display: "flex", flexDirection: "column" },
  empty: { display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: 40, color: "var(--muted)", fontSize: "0.82rem", textAlign: "center" },
  tradeTable: { overflowY: "auto", flex: 1 },
  tradeHeader: { display: "grid", gridTemplateColumns: "100px 1fr 1fr 1fr 1fr", padding: "6px 8px", fontSize: "0.68rem", color: "var(--muted)", fontFamily: "var(--mono)", textTransform: "uppercase", letterSpacing: "0.06em", borderBottom: "1px solid var(--border)", marginBottom: 4 },
  tradeRow: { display: "grid", gridTemplateColumns: "100px 1fr 1fr 1fr 1fr", padding: "8px 8px", fontSize: "0.8rem", borderBottom: "1px solid rgba(255,255,255,0.03)", animation: "fadeIn 0.2s ease" },
};
