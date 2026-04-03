import { useEffect, useRef, useState } from "react";

export default function CandlestickChart({ symbol }) {
  const chartRef = useRef(null);
  const chartInstance = useRef(null);
  const seriesRef = useRef(null);
  const wsRef = useRef(null);
  const [price, setPrice] = useState(null);
  const [priceChange, setPriceChange] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!chartRef.current) return;

    import("lightweight-charts").then(({ createChart, CandlestickSeries }) => {
      if (!chartRef.current) return;

      const chart = createChart(chartRef.current, {
        width: chartRef.current.clientWidth,
        height: chartRef.current.clientHeight,
        layout: {
          background: { color: "#0e0e12" },
          textColor: "#5a5a72",
        },
        grid: {
          vertLines: { color: "#16161c" },
          horzLines: { color: "#16161c" },
        },
        rightPriceScale: { borderColor: "#2a2a36" },
        timeScale: {
          borderColor: "#2a2a36",
          timeVisible: true,
          secondsVisible: false,
          // Tell the chart to use unix timestamps
          tickMarkFormatter: (time) => {
            const date = new Date(time * 1000);
            return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          },
        },
      });

      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: "#00ff88",
        downColor: "#ff3b5c",
        borderUpColor: "#00ff88",
        borderDownColor: "#ff3b5c",
        wickUpColor: "#00ff88",
        wickDownColor: "#ff3b5c",
        priceFormat: { type: "price", precision: 2, minMove: 0.01 },
      });

      chartInstance.current = chart;
      seriesRef.current = candleSeries;
      setReady(true);

      const observer = new ResizeObserver(() => {
        if (chartRef.current && chart) {
          chart.applyOptions({
            width: chartRef.current.clientWidth,
            height: chartRef.current.clientHeight,
          });
        }
      });
      observer.observe(chartRef.current);
    });

    return () => {
      if (chartInstance.current) {
        chartInstance.current.remove();
        chartInstance.current = null;
        seriesRef.current = null;
        setReady(false);
      }
    };
  }, []);

  useEffect(() => {
    if (!symbol || !ready) return;

    wsRef.current?.close();
    wsRef.current = new WebSocket(`ws://localhost:8000/ws/market/${symbol}`);

    wsRef.current.onmessage = (e) => {
      const msg = JSON.parse(e.data);

      if (msg.type === "candles") {
        if (!seriesRef.current || msg.data.length === 0) return;

        // Deduplicate and sort
        const seen = new Set();
        const unique = msg.data
          .filter(c => {
            if (seen.has(c.time)) return false;
            seen.add(c.time);
            return true;
          })
          .sort((a, b) => a.time - b.time)
          .map(c => ({
            time: c.time,  // already unix timestamp in seconds
            open: parseFloat(c.open.toFixed(2)),
            high: parseFloat(c.high.toFixed(2)),
            low: parseFloat(c.low.toFixed(2)),
            close: parseFloat(c.close.toFixed(2)),
          }));

        console.log("Setting candles:", unique.length, unique[0], unique[unique.length-1]);
        seriesRef.current.setData(unique);
        chartInstance.current.timeScale().fitContent();
        setPrice(unique[unique.length - 1]?.close);
      }

      if (msg.type === "tick") {
        const tick = msg.data;
        const minuteTime = Math.floor(new Date(tick.timestamp).getTime() / 60000) * 60;

        setPrice(prev => {
          if (prev) setPriceChange(((tick.price - prev) / prev) * 100);
          return tick.price;
        });

        if (!seriesRef.current) return;
        try {
          seriesRef.current.update({
            time: minuteTime,
            open: tick.price,
            high: tick.price,
            low: tick.price,
            close: tick.price,
          });
        } catch (err) {
          console.warn("Update error:", err.message);
        }
      }

      if (msg.type === "price") setPrice(msg.data);
    };

    return () => wsRef.current?.close();
  }, [symbol, ready]);

  const isUp = priceChange >= 0;

  return (
    <div style={styles.wrapper}>
      <div style={styles.header}>
        <div style={styles.symbolInfo}>
          <span style={styles.symbol}>{symbol}</span>
          {price && (
            <>
              <span style={{ ...styles.price, color: isUp ? "var(--green)" : "var(--red)" }}>
                ₹{price.toFixed(2)}
              </span>
              <span style={{ fontSize: "0.75rem", color: isUp ? "var(--green)" : "var(--red)", fontFamily: "var(--mono)" }}>
                {isUp ? "▲" : "▼"} {Math.abs(priceChange).toFixed(3)}%
              </span>
            </>
          )}
        </div>
        <div style={styles.legend}>
          <span style={{ color: "var(--green)" }}>● Bullish</span>
          <span style={{ color: "var(--red)" }}>● Bearish</span>
          <span style={{ color: "var(--muted)", fontSize: "0.7rem" }}>1m • Live</span>
        </div>
      </div>
      <div ref={chartRef} style={styles.chart} />
    </div>
  );
}

const styles = {
  wrapper: { display: "flex", flexDirection: "column", height: "100%", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" },
  header: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 16px", borderBottom: "1px solid var(--border)", flexShrink: 0 },
  symbolInfo: { display: "flex", alignItems: "center", gap: 12 },
  symbol: { fontFamily: "var(--mono)", fontWeight: 700, fontSize: "0.9rem", color: "var(--yellow)" },
  price: { fontFamily: "var(--mono)", fontWeight: 700, fontSize: "1.1rem" },
  legend: { display: "flex", gap: 12, fontSize: "0.75rem", fontFamily: "var(--mono)", alignItems: "center" },
  chart: { flex: 1, minHeight: 0 },
};
