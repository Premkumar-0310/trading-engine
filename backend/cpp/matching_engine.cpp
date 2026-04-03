#include <pybind11/pybind11.h>
#include <pybind11/stl.h>
#include <queue>
#include <map>
#include <vector>
#include <string>
#include <chrono>

namespace py = pybind11;

struct Order {
    std::string id;
    std::string user_id;
    std::string symbol;
    std::string side;      // "buy" or "sell"
    std::string type;      // "market" or "limit"
    double price;
    double quantity;
    double filled_quantity;
    long long timestamp;

    Order(std::string id, std::string user_id, std::string symbol,
          std::string side, std::string type, double price, double quantity)
        : id(id), user_id(user_id), symbol(symbol), side(side),
          type(type), price(price), quantity(quantity), filled_quantity(0) {
        timestamp = std::chrono::duration_cast<std::chrono::microseconds>(
            std::chrono::system_clock::now().time_since_epoch()).count();
    }

    double remaining() const { return quantity - filled_quantity; }
};

struct Trade {
    std::string buy_order_id;
    std::string sell_order_id;
    std::string symbol;
    double price;
    double quantity;
    long long timestamp;
};

// Buy orders: higher price = higher priority, earlier time = higher priority
struct BuyComparator {
    bool operator()(const Order& a, const Order& b) {
        if (a.price != b.price) return a.price < b.price;
        return a.timestamp > b.timestamp;
    }
};

// Sell orders: lower price = higher priority, earlier time = higher priority
struct SellComparator {
    bool operator()(const Order& a, const Order& b) {
        if (a.price != b.price) return a.price > b.price;
        return a.timestamp > b.timestamp;
    }
};

class OrderBook {
public:
    std::string symbol;
    std::priority_queue<Order, std::vector<Order>, BuyComparator> bids;
    std::priority_queue<Order, std::vector<Order>, SellComparator> asks;

    OrderBook(std::string symbol) : symbol(symbol) {}

    std::vector<Trade> addOrder(Order order) {
        std::vector<Trade> trades;

        if (order.side == "buy") {
            // Match against asks
            while (!asks.empty() && order.remaining() > 0) {
                Order ask = asks.top();

                // For limit orders check price compatibility
                if (order.type == "limit" && order.price < ask.price) break;

                asks.pop();
                double fill_qty = std::min(order.remaining(), ask.remaining());
                double fill_price = ask.price;

                order.filled_quantity += fill_qty;
                ask.filled_quantity += fill_qty;

                Trade trade;
                trade.buy_order_id = order.id;
                trade.sell_order_id = ask.id;
                trade.symbol = symbol;
                trade.price = fill_price;
                trade.quantity = fill_qty;
                trade.timestamp = std::chrono::duration_cast<std::chrono::microseconds>(
                    std::chrono::system_clock::now().time_since_epoch()).count();
                trades.push_back(trade);

                // If ask not fully filled, put it back
                if (ask.remaining() > 0.0001) asks.push(ask);
            }

            // If limit order not fully filled, add to book
            if (order.type == "limit" && order.remaining() > 0.0001) {
                bids.push(order);
            }

        } else {
            // Match against bids
            while (!bids.empty() && order.remaining() > 0) {
                Order bid = bids.top();

                if (order.type == "limit" && order.price > bid.price) break;

                bids.pop();
                double fill_qty = std::min(order.remaining(), bid.remaining());
                double fill_price = bid.price;

                order.filled_quantity += fill_qty;
                bid.filled_quantity += fill_qty;

                Trade trade;
                trade.buy_order_id = bid.id;
                trade.sell_order_id = order.id;
                trade.symbol = symbol;
                trade.price = fill_price;
                trade.quantity = fill_qty;
                trade.timestamp = std::chrono::duration_cast<std::chrono::microseconds>(
                    std::chrono::system_clock::now().time_since_epoch()).count();
                trades.push_back(trade);

                if (bid.remaining() > 0.0001) bids.push(bid);
            }

            if (order.type == "limit" && order.remaining() > 0.0001) {
                asks.push(order);
            }
        }

        return trades;
    }

    py::dict getOrderBook() {
        py::list bid_list, ask_list;

        auto bids_copy = bids;
        while (!bids_copy.empty()) {
            Order o = bids_copy.top(); bids_copy.pop();
            py::dict d;
            d["price"] = o.price;
            d["quantity"] = o.remaining();
            d["order_id"] = o.id;
            bid_list.append(d);
        }

        auto asks_copy = asks;
        while (!asks_copy.empty()) {
            Order o = asks_copy.top(); asks_copy.pop();
            py::dict d;
            d["price"] = o.price;
            d["quantity"] = o.remaining();
            d["order_id"] = o.id;
            ask_list.append(d);
        }

        py::dict result;
        result["bids"] = bid_list;
        result["asks"] = ask_list;
        result["symbol"] = symbol;
        return result;
    }
};

class MatchingEngine {
private:
    std::map<std::string, OrderBook*> order_books;

public:
    MatchingEngine() {}

    void addSymbol(const std::string& symbol) {
        if (order_books.find(symbol) == order_books.end()) {
            order_books[symbol] = new OrderBook(symbol);
        }
    }

    py::list placeOrder(const std::string& id, const std::string& user_id,
                        const std::string& symbol, const std::string& side,
                        const std::string& type, double price, double quantity) {
        if (order_books.find(symbol) == order_books.end()) {
            addSymbol(symbol);
        }

        Order order(id, user_id, symbol, side, type, price, quantity);
        std::vector<Trade> trades = order_books[symbol]->addOrder(order);

        py::list result;
        for (const Trade& t : trades) {
            py::dict d;
            d["buy_order_id"] = t.buy_order_id;
            d["sell_order_id"] = t.sell_order_id;
            d["symbol"] = t.symbol;
            d["price"] = t.price;
            d["quantity"] = t.quantity;
            d["timestamp"] = t.timestamp;
            result.append(d);
        }
        return result;
    }

    py::dict getOrderBook(const std::string& symbol) {
        if (order_books.find(symbol) == order_books.end()) {
            py::dict empty;
            empty["bids"] = py::list();
            empty["asks"] = py::list();
            empty["symbol"] = symbol;
            return empty;
        }
        return order_books[symbol]->getOrderBook();
    }

    ~MatchingEngine() {
        for (auto& pair : order_books) delete pair.second;
    }
};

PYBIND11_MODULE(matching_engine, m) {
    m.doc() = "High-performance C++ matching engine";

    py::class_<MatchingEngine>(m, "MatchingEngine")
        .def(py::init<>())
        .def("add_symbol", &MatchingEngine::addSymbol)
        .def("place_order", &MatchingEngine::placeOrder)
        .def("get_order_book", &MatchingEngine::getOrderBook);
}
