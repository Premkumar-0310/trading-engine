import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";
      const body = isLogin ? { email: form.email, password: form.password } : form;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Something went wrong");
      if (isLogin) {
        login(data.user, data.token);
      } else {
        setIsLogin(true);
        setError("Account created! Please login.");
        return;
      }
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.bg} />
      <div style={styles.card}>
        <div style={styles.header}>
          <span style={styles.logo}>⚡</span>
          <div>
            <h1 style={styles.title}>TradingEngine</h1>
            <p style={styles.subtitle}>High-performance order matching</p>
          </div>
        </div>

        <div style={styles.tabs}>
          {["Login", "Register"].map((t) => (
            <button key={t}
              onClick={() => { setIsLogin(t === "Login"); setError(""); }}
              style={{ ...styles.tab, ...(isLogin === (t === "Login") ? styles.tabActive : {}) }}>
              {t}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          {!isLogin && (
            <div style={styles.field}>
              <label style={styles.label}>Username</label>
              <input value={form.username} onChange={(e) => setForm(f => ({ ...f, username: e.target.value }))} placeholder="trader123" required />
            </div>
          )}
          <div style={styles.field}>
            <label style={styles.label}>Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm(f => ({ ...f, email: e.target.value }))} placeholder="you@example.com" required />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Password</label>
            <input type="password" value={form.password} onChange={(e) => setForm(f => ({ ...f, password: e.target.value }))} placeholder="••••••••" required />
          </div>

          {error && <p style={{ ...styles.error, ...(error.includes("created") ? { color: "var(--green)" } : {}) }}>{error}</p>}

          <button type="submit" disabled={loading} style={styles.btn}>
            {loading ? "Please wait..." : isLogin ? "Sign In" : "Create Account"}
          </button>
        </form>

        <p style={styles.note}>💰 New accounts start with ₹1,00,000 balance</p>
      </div>
    </div>
  );
}

const styles = {
  page: { minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" },
  bg: { position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 50%, rgba(0,255,136,0.04) 0%, transparent 70%)", pointerEvents: "none" },
  card: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: "36px 32px", width: "100%", maxWidth: 400, position: "relative", zIndex: 1, animation: "fadeIn 0.3s ease" },
  header: { display: "flex", alignItems: "center", gap: 12, marginBottom: 24 },
  logo: { fontSize: "2rem", background: "var(--surface2)", width: 48, height: 48, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 12, border: "1px solid var(--border)" },
  title: { fontSize: "1.2rem", fontWeight: 700, fontFamily: "var(--mono)" },
  subtitle: { fontSize: "0.75rem", color: "var(--muted)", marginTop: 2 },
  tabs: { display: "flex", gap: 4, marginBottom: 24, background: "var(--surface2)", padding: 4, borderRadius: 8 },
  tab: { flex: 1, padding: "8px", background: "transparent", color: "var(--muted)", fontSize: "0.85rem" },
  tabActive: { background: "var(--surface3)", color: "var(--text)", borderRadius: 6 },
  form: { display: "flex", flexDirection: "column", gap: 14 },
  field: { display: "flex", flexDirection: "column", gap: 5 },
  label: { fontSize: "0.7rem", fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: "var(--mono)" },
  error: { color: "var(--red)", fontSize: "0.82rem", background: "rgba(255,59,92,0.08)", padding: "8px 12px", borderRadius: 6 },
  btn: { background: "var(--green)", color: "#000", padding: "11px", fontSize: "0.9rem", fontWeight: 700, marginTop: 4 },
  note: { textAlign: "center", marginTop: 20, fontSize: "0.75rem", color: "var(--muted)" },
};
