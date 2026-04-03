import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AuthPage from "./pages/AuthPage";
import TradingPage from "./pages/TradingPage";
import StrategyPage from "./pages/StrategyPage";

const PrivateRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", color: "#5a5a72", fontFamily: "IBM Plex Mono" }}>Loading...</div>;
  return user ? children : <Navigate to="/auth" />;
};

const PublicRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  return !user ? children : <Navigate to="/" />;
};

const Layout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, user } = useAuth();

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={navStyles.bar}>
        <div style={navStyles.logo}>
          <span>⚡</span>
          <span style={{ fontFamily: "var(--mono)", fontWeight: 700 }}>TradingEngine</span>
        </div>
        <div style={navStyles.tabs}>
          {[
            { path: "/", label: "📈 Trading" },
            { path: "/strategies", label: "🧠 Strategies" },
          ].map(({ path, label }) => (
            <button key={path} onClick={() => navigate(path)}
              style={{ ...navStyles.tab, ...(location.pathname === path ? navStyles.tabActive : {}) }}>
              {label}
            </button>
          ))}
        </div>
        <div style={navStyles.user}>
          <span style={{ fontSize: "0.78rem", color: "var(--muted)", fontFamily: "var(--mono)" }}>
            👤 {user?.username}
          </span>
          <button onClick={logout} style={navStyles.logout}>Logout</button>
        </div>
      </div>
      <div style={{ flex: 1, overflow: "hidden" }}>
        {children}
      </div>
    </div>
  );
};

const navStyles = {
  bar: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 16px", borderBottom: "1px solid var(--border)", background: "var(--surface)", flexShrink: 0 },
  logo: { display: "flex", alignItems: "center", gap: 8, fontSize: "1rem" },
  tabs: { display: "flex", gap: 4 },
  tab: { background: "transparent", color: "var(--muted)", padding: "6px 16px", fontSize: "0.82rem" },
  tabActive: { background: "var(--surface2)", color: "var(--text)", borderRadius: 6, border: "1px solid var(--border)" },
  user: { display: "flex", alignItems: "center", gap: 10 },
  logout: { background: "var(--surface2)", color: "var(--muted)", padding: "5px 10px", fontSize: "0.75rem", border: "1px solid var(--border)" },
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<PublicRoute><AuthPage /></PublicRoute>} />
          <Route path="/" element={<PrivateRoute><Layout><TradingPage /></Layout></PrivateRoute>} />
          <Route path="/strategies" element={<PrivateRoute><Layout><StrategyPage /></Layout></PrivateRoute>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
