import { useState } from "react";
import { useAuth } from "../context/AuthContext";

const SYMBOLS = ["RELIANCE", "TCS", "INFY", "HDFC", "WIPRO"];

export default function OrderForm({ onOrderPlaced, selectedSymbol }) {
  const { token, user } = useAuth();
  const [form, setForm] = useState({ symbol: selectedSymbol || "RELIANCE", side: "buy", type: "limit", price: "", quantity: "" });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const res = await fetch("/api/trading/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...form, price: parseFloat(form.price), quantity: parseFloat(form.quantity) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Order failed");
      setMessage(`✅ Order placed! Status: ${data.status}`);
      onOrderPlaced?.();
    } catch (err) {
      setMessage(`❌ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const isBuy = form.side === "buy";

  return (
    <div style={styles.card}>
      <h3 style={styles.title}>Place Order</h3>

      <div style={styles.balance}>
        💰 Balance: <span style={{ color: "var(--yellow)", fontFamily: "var(--mono)" }}>
          ₹{user?.balance?.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
        </span>
      </div>

      <form onSubmit={handleSubmit} style={styles.form}>
        <div style={styles.field}>
          <label style={styles.label}>Symbol</label>
          <select value={form.symbol} onChange={(e) => setForm(f => ({ ...f, symbol: e.target.value }))}>
            {SYMBOLS.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>

        <div style={styles.sideTabs}>
          {["buy", "sell"].map((s) => (
            <button key={s} type="button"
              onClick={() => setForm(f => ({ ...f, side: s }))}
              style={{ ...styles.sideTab, ...(form.side === s ? (s === "buy" ? styles.buyActive : styles.sellActive) : {}) }}>
              {s.toUpperCase()}
            </button>
          ))}
        </div>

        <div style={styles.typeTabs}>
          {["limit", "market"].map((t) => (
            <button key={t} type="button"
              onClick={() => setForm(f => ({ ...f, type: t }))}
              style={{ ...styles.typeTab, ...(form.type === t ? styles.typeActive : {}) }}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        <div style={styles.field}>
          <label style={styles.label}>Price (₹)</label>
          <input type="number" step="0.01" value={form.price} onChange={(e) => setForm(f => ({ ...f, price: e.target.value }))} placeholder="0.00" required />
        </div>

        <div style={styles.field}>
          <label style={styles.label}>Quantity</label>
          <input type="number" step="0.01" value={form.quantity} onChange={(e) => setForm(f => ({ ...f, quantity: e.target.value }))} placeholder="0" required />
        </div>

        {form.price && form.quantity && (
          <div style={styles.total}>
            Total: <span style={{ fontFamily: "var(--mono)", color: "var(--yellow)" }}>
              ₹{(parseFloat(form.price) * parseFloat(form.quantity)).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </span>
          </div>
        )}

        {message && <p style={{ fontSize: "0.8rem", color: message.includes("✅") ? "var(--green)" : "var(--red)" }}>{message}</p>}

        <button type="submit" disabled={loading}
          style={{ ...styles.submitBtn, background: isBuy ? "var(--green)" : "var(--red)", color: isBuy ? "#000" : "#fff" }}>
          {loading ? "Placing..." : `${isBuy ? "BUY" : "SELL"} ${form.symbol}`}
        </button>
      </form>
    </div>
  );
}

const styles = {
  card: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 16 },
  title: { fontSize: "0.8rem", fontWeight: 700, fontFamily: "var(--mono)", marginBottom: 12, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em" },
  balance: { fontSize: "0.82rem", marginBottom: 14, color: "var(--muted)" },
  form: { display: "flex", flexDirection: "column", gap: 10 },
  field: { display: "flex", flexDirection: "column", gap: 4 },
  label: { fontSize: "0.68rem", fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: "var(--mono)" },
  sideTabs: { display: "flex", gap: 4 },
  sideTab: { flex: 1, padding: "8px", background: "var(--surface2)", color: "var(--muted)", fontSize: "0.82rem", fontFamily: "var(--mono)", fontWeight: 700 },
  buyActive: { background: "rgba(0,255,136,0.15)", color: "var(--green)", border: "1px solid var(--green)" },
  sellActive: { background: "rgba(255,59,92,0.15)", color: "var(--red)", border: "1px solid var(--red)" },
  typeTabs: { display: "flex", gap: 4 },
  typeTab: { flex: 1, padding: "6px", background: "var(--surface2)", color: "var(--muted)", fontSize: "0.78rem" },
  typeActive: { background: "var(--surface3)", color: "var(--text)", border: "1px solid var(--border)" },
  total: { fontSize: "0.8rem", color: "var(--muted)", padding: "6px 10px", background: "var(--surface2)", borderRadius: 6 },
  submitBtn: { padding: "11px", fontSize: "0.9rem", fontWeight: 700, fontFamily: "var(--mono)", marginTop: 4 },
};
