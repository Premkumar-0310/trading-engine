#include <pybind11/pybind11.h>
#include <pybind11/stl.h>
#include <vector>
#include <string>
#include <cmath>
#include <numeric>
#include <deque>
#include <map>

namespace py = pybind11;

// ─── Signal Types ────────────────────────────────────────────────
enum class Signal { BUY, SELL, HOLD, EXIT };

std::string signalToStr(Signal s) {
    switch (s) {
        case Signal::BUY:  return "BUY";
        case Signal::SELL: return "SELL";
        case Signal::EXIT: return "EXIT";
        default:           return "HOLD";
    }
}

// ─── Statistics Helpers ──────────────────────────────────────────
double calculateMean(const std::deque<double>& prices) {
    return std::accumulate(prices.begin(), prices.end(), 0.0) / prices.size();
}

double calculateStdDev(const std::deque<double>& prices, double mean) {
    double variance = 0.0;
    for (double p : prices) variance += (p - mean) * (p - mean);
    return std::sqrt(variance / prices.size());
}

double calculateZScore(double price, double mean, double stddev) {
    if (stddev < 1e-9) return 0.0;
    return (price - mean) / stddev;
}

// ─── Mean Reversion Strategy ─────────────────────────────────────
class MeanReversionStrategy {
private:
    std::string symbol;
    int window;           // Rolling window size (e.g. 20 periods)
    double entryZ;        // Z-score threshold to enter trade (e.g. 2.0)
    double exitZ;         // Z-score threshold to exit trade (e.g. 0.5)
    double positionSize;  // How many units to trade

    std::deque<double> priceHistory;
    std::string currentPosition;  // "LONG", "SHORT", "NONE"

    // Performance tracking
    double totalPnL;
    int totalTrades;
    int winningTrades;
    double entryPrice;
    std::vector<py::dict> tradeLog;

public:
    MeanReversionStrategy(
        std::string symbol,
        int window = 20,
        double entryZ = 2.0,
        double exitZ = 0.5,
        double positionSize = 100.0
    ) : symbol(symbol), window(window), entryZ(entryZ), exitZ(exitZ),
        positionSize(positionSize), currentPosition("NONE"),
        totalPnL(0.0), totalTrades(0), winningTrades(0), entryPrice(0.0) {}

    py::dict onPrice(double price, const std::string& timestamp) {
        // Add price to history
        priceHistory.push_back(price);
        if ((int)priceHistory.size() > window) priceHistory.pop_front();

        py::dict result;
        result["symbol"] = symbol;
        result["price"] = price;
        result["timestamp"] = timestamp;
        result["signal"] = "HOLD";
        result["position"] = currentPosition;
        result["zscore"] = 0.0;
        result["mean"] = price;
        result["stddev"] = 0.0;
        result["pnl"] = 0.0;

        // Need full window to generate signals
        if ((int)priceHistory.size() < window) {
            result["message"] = "Warming up... (" + std::to_string(priceHistory.size()) + "/" + std::to_string(window) + ")";
            return result;
        }

        double mean   = calculateMean(priceHistory);
        double stddev = calculateStdDev(priceHistory, mean);
        double zscore = calculateZScore(price, mean, stddev);

        result["mean"]   = round(mean * 100) / 100.0;
        result["stddev"] = round(stddev * 100) / 100.0;
        result["zscore"] = round(zscore * 1000) / 1000.0;

        Signal signal = Signal::HOLD;
        double tradePnL = 0.0;

        // ── Entry Logic ──────────────────────────────────────────
        if (currentPosition == "NONE") {
            if (zscore < -entryZ) {
                // Price too far below mean → BUY (expect reversion up)
                signal = Signal::BUY;
                currentPosition = "LONG";
                entryPrice = price;
                totalTrades++;
                result["message"] = "ENTRY: Price " + std::to_string(price) +
                                    " is " + std::to_string(std::abs(zscore)) +
                                    " std devs below mean. Going LONG.";
            } else if (zscore > entryZ) {
                // Price too far above mean → SELL (expect reversion down)
                signal = Signal::SELL;
                currentPosition = "SHORT";
                entryPrice = price;
                totalTrades++;
                result["message"] = "ENTRY: Price " + std::to_string(price) +
                                    " is " + std::to_string(zscore) +
                                    " std devs above mean. Going SHORT.";
            }
        }
        // ── Exit Logic ───────────────────────────────────────────
        else if (currentPosition == "LONG") {
            if (zscore >= -exitZ) {
                // Price reverted back toward mean → EXIT LONG
                signal = Signal::EXIT;
                tradePnL = (price - entryPrice) * positionSize;
                totalPnL += tradePnL;
                if (tradePnL > 0) winningTrades++;
                currentPosition = "NONE";
                result["message"] = "EXIT LONG: Reverted to mean. P&L: " + std::to_string(tradePnL);

                py::dict trade;
                trade["type"] = "LONG";
                trade["entry"] = entryPrice;
                trade["exit"] = price;
                trade["pnl"] = tradePnL;
                trade["timestamp"] = timestamp;
                tradeLog.push_back(trade);
            }
        } else if (currentPosition == "SHORT") {
            if (zscore <= exitZ) {
                // Price reverted back toward mean → EXIT SHORT
                signal = Signal::EXIT;
                tradePnL = (entryPrice - price) * positionSize;
                totalPnL += tradePnL;
                if (tradePnL > 0) winningTrades++;
                currentPosition = "NONE";
                result["message"] = "EXIT SHORT: Reverted to mean. P&L: " + std::to_string(tradePnL);

                py::dict trade;
                trade["type"] = "SHORT";
                trade["entry"] = entryPrice;
                trade["exit"] = price;
                trade["pnl"] = tradePnL;
                trade["timestamp"] = timestamp;
                tradeLog.push_back(trade);
            }
        }

        result["signal"]   = signalToStr(signal);
        result["position"] = currentPosition;
        result["pnl"]      = round(tradePnL * 100) / 100.0;
        return result;
    }

    py::dict getStats() {
        py::dict stats;
        stats["symbol"]          = symbol;
        stats["total_pnl"]       = round(totalPnL * 100) / 100.0;
        stats["total_trades"]    = totalTrades;
        stats["winning_trades"]  = winningTrades;
        stats["win_rate"]        = totalTrades > 0 ? (double)winningTrades / totalTrades * 100 : 0.0;
        stats["current_position"]= currentPosition;
        stats["window"]          = window;
        stats["entry_z"]         = entryZ;
        stats["exit_z"]          = exitZ;
        return stats;
    }

    py::list getTradeLog() {
        py::list log;
        for (auto& t : tradeLog) log.append(t);
        return log;
    }

    void reset() {
        priceHistory.clear();
        currentPosition = "NONE";
        totalPnL = 0.0;
        totalTrades = 0;
        winningTrades = 0;
        entryPrice = 0.0;
        tradeLog.clear();
    }
};

// ─── Strategy Manager ────────────────────────────────────────────
class StrategyManager {
private:
    std::map<std::string, MeanReversionStrategy*> strategies;

public:
    void addMeanReversion(
        const std::string& symbol,
        int window = 20,
        double entryZ = 2.0,
        double exitZ = 0.5,
        double positionSize = 100.0
    ) {
        strategies[symbol] = new MeanReversionStrategy(symbol, window, entryZ, exitZ, positionSize);
    }

    py::dict onPrice(const std::string& symbol, double price, const std::string& timestamp) {
        if (strategies.find(symbol) == strategies.end()) {
            py::dict err;
            err["error"] = "No strategy for symbol: " + symbol;
            return err;
        }
        return strategies[symbol]->onPrice(price, timestamp);
    }

    py::dict getStats(const std::string& symbol) {
        if (strategies.find(symbol) == strategies.end()) {
            py::dict err;
            err["error"] = "No strategy for symbol: " + symbol;
            return err;
        }
        return strategies[symbol]->getStats();
    }

    py::list getTradeLog(const std::string& symbol) {
        if (strategies.find(symbol) == strategies.end()) return py::list();
        return strategies[symbol]->getTradeLog();
    }

    py::list getAllStats() {
        py::list result;
        for (auto& pair : strategies) {
            result.append(pair.second->getStats());
        }
        return result;
    }

    void reset(const std::string& symbol) {
        if (strategies.find(symbol) != strategies.end())
            strategies[symbol]->reset();
    }

    ~StrategyManager() {
        for (auto& pair : strategies) delete pair.second;
    }
};

// ─── pybind11 Module ─────────────────────────────────────────────
PYBIND11_MODULE(strategies, m) {
    m.doc() = "C++ Trading Strategies";

    py::class_<MeanReversionStrategy>(m, "MeanReversionStrategy")
        .def(py::init<std::string, int, double, double, double>(),
             py::arg("symbol"),
             py::arg("window") = 20,
             py::arg("entry_z") = 2.0,
             py::arg("exit_z") = 0.5,
             py::arg("position_size") = 100.0)
        .def("on_price", &MeanReversionStrategy::onPrice)
        .def("get_stats", &MeanReversionStrategy::getStats)
        .def("get_trade_log", &MeanReversionStrategy::getTradeLog)
        .def("reset", &MeanReversionStrategy::reset);

    py::class_<StrategyManager>(m, "StrategyManager")
        .def(py::init<>())
        .def("add_mean_reversion", &StrategyManager::addMeanReversion,
             py::arg("symbol"),
             py::arg("window") = 20,
             py::arg("entry_z") = 2.0,
             py::arg("exit_z") = 0.5,
             py::arg("position_size") = 100.0)
        .def("on_price", &StrategyManager::onPrice)
        .def("get_stats", &StrategyManager::getStats)
        .def("get_trade_log", &StrategyManager::getTradeLog)
        .def("get_all_stats", &StrategyManager::getAllStats)
        .def("reset", &StrategyManager::reset);
}
