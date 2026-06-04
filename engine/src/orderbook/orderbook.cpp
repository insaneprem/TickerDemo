#include "orderbook.h"
#include <algorithm>

namespace quantumtrade {

OrderBook::OrderBook(std::string symbol, size_t max_orders, size_t max_limits)
    : symbol_(std::move(symbol)), order_pool_(max_orders), limit_pool_(max_limits) {}

Limit* OrderBook::get_or_create_limit(Price price, Side side) {
    if (side == Side::BUY) {
        auto it = bids_.find(price);
        if (it != bids_.end()) return it->second;
        Limit* lim = limit_pool_.allocate();
        *lim = Limit{};
        lim->price = price;
        bids_[price] = lim;
        return lim;
    } else {
        auto it = asks_.find(price);
        if (it != asks_.end()) return it->second;
        Limit* lim = limit_pool_.allocate();
        *lim = Limit{};
        lim->price = price;
        asks_[price] = lim;
        return lim;
    }
}

void OrderBook::remove_empty_limit(Price price, Side side) {
    if (side == Side::BUY) {
        auto it = bids_.find(price);
        if (it != bids_.end() && it->second->order_count == 0) {
            limit_pool_.deallocate(it->second);
            bids_.erase(it);
        }
    } else {
        auto it = asks_.find(price);
        if (it != asks_.end() && it->second->order_count == 0) {
            limit_pool_.deallocate(it->second);
            asks_.erase(it);
        }
    }
}

Price OrderBook::best_bid() const {
    return bids_.empty() ? 0 : bids_.begin()->first;
}

Price OrderBook::best_ask() const {
    return asks_.empty() ? INT64_MAX : asks_.begin()->first;
}

std::vector<MatchTrade> OrderBook::add_order(OrderId id, UserId user_id, Side side,
                                              Type type, Price price, Quantity qty, uint64_t ts) {
    std::vector<MatchTrade> trades;

    Order* order = order_pool_.allocate();
    *order = Order{};
    order->id = id;
    order->user_id = user_id;
    order->side = side;
    order->type = type;
    order->price = price;
    order->quantity = qty;
    order->filled_quantity = 0;
    order->timestamp = ts;

    order_map_[id] = order;

    // --- BUY side: match against asks ---
    if (side == Side::BUY) {
        while (order->remaining() > 0 && !asks_.empty()) {
            auto it = asks_.begin();
            Limit* best_ask = it->second;
            if (type == Type::LIMIT && price < best_ask->price) break;

            while (best_ask->head && order->remaining() > 0) {
                Order* maker = best_ask->head;
                Quantity fill = std::min(order->remaining(), maker->remaining());

                order->filled_quantity += fill;
                maker->filled_quantity += fill;
                best_ask->total_volume -= fill;

                trades.push_back({
                    next_trade_id_++, maker->id, order->id,
                    best_ask->price, fill,
                    maker->user_id, order->user_id, true
                });

                if (maker->remaining() == 0) {
                    best_ask->remove_order(maker);
                    order_map_.erase(maker->id);
                    order_pool_.deallocate(maker);
                }
            }
            if (best_ask->order_count == 0) {
                limit_pool_.deallocate(best_ask);
                asks_.erase(it);
            }
        }
    }
    // --- SELL side: match against bids ---
    else {
        while (order->remaining() > 0 && !bids_.empty()) {
            auto it = bids_.begin();
            Limit* best_bid = it->second;
            if (type == Type::LIMIT && price > best_bid->price) break;

            while (best_bid->head && order->remaining() > 0) {
                Order* maker = best_bid->head;
                Quantity fill = std::min(order->remaining(), maker->remaining());

                order->filled_quantity += fill;
                maker->filled_quantity += fill;
                best_bid->total_volume -= fill;

                trades.push_back({
                    next_trade_id_++, maker->id, order->id,
                    best_bid->price, fill,
                    maker->user_id, order->user_id, false
                });

                if (maker->remaining() == 0) {
                    best_bid->remove_order(maker);
                    order_map_.erase(maker->id);
                    order_pool_.deallocate(maker);
                }
            }
            if (best_bid->order_count == 0) {
                limit_pool_.deallocate(best_bid);
                bids_.erase(it);
            }
        }
    }

    // Remainder handling
    if (order->remaining() > 0) {
        if (type == Type::MARKET) {
            // Market orders don't rest — discard remainder
            order_map_.erase(order->id);
            order_pool_.deallocate(order);
        } else {
            // Limit orders rest in the book
            Limit* lim = get_or_create_limit(price, side);
            lim->add_order(order);
        }
    } else {
        // Fully filled — return to pool
        order_map_.erase(order->id);
        order_pool_.deallocate(order);
    }

    return trades;
}

bool OrderBook::cancel_order(OrderId order_id) {
    auto it = order_map_.find(order_id);
    if (it == order_map_.end()) return false;

    Order* order = it->second;
    Price price = order->price;
    Side side = order->side;

    if (side == Side::BUY) {
        auto lim_it = bids_.find(price);
        if (lim_it != bids_.end()) {
            lim_it->second->remove_order(order);
            remove_empty_limit(price, Side::BUY);
        }
    } else {
        auto lim_it = asks_.find(price);
        if (lim_it != asks_.end()) {
            lim_it->second->remove_order(order);
            remove_empty_limit(price, Side::SELL);
        }
    }

    order_map_.erase(order_id);
    order_pool_.deallocate(order);
    return true;
}

std::vector<std::pair<Price, Quantity>> OrderBook::get_depth(Side side, int levels) const {
    std::vector<std::pair<Price, Quantity>> out;
    if (side == Side::BUY) {
        int count = 0;
        for (const auto& [price, limit] : bids_) {
            if (count++ >= levels) break;
            out.emplace_back(price, limit->total_volume);
        }
    } else {
        int count = 0;
        for (const auto& [price, limit] : asks_) {
            if (count++ >= levels) break;
            out.emplace_back(price, limit->total_volume);
        }
    }
    return out;
}

} // namespace quantumtrade
