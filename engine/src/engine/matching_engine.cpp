#include "matching_engine.h"

namespace quantumtrade {

OrderBook* MatchingEngineCore::get_or_create_book(const std::string& symbol) {
    auto it = books_.find(symbol);
    if (it != books_.end()) return it->second.get();
    auto book = std::make_unique<OrderBook>(symbol);
    auto* ptr = book.get();
    books_[symbol] = std::move(book);
    return ptr;
}

std::vector<MatchTrade> MatchingEngineCore::submit_order(
    OrderId& assigned_id, UserId user_id, const std::string& symbol,
    Side side, Type type, Price price, Quantity qty, uint64_t timestamp,
    bool recovery_mode) {

    std::unique_lock lock(mutex_);

    // Idempotency: reject duplicate timestamps per user
    auto seq_it = last_sequence_.find(user_id);
    if (seq_it != last_sequence_.end() && timestamp <= seq_it->second) {
        assigned_id = 0;
        return {}; // Duplicate — skip
    }
    if (!recovery_mode) {
        last_sequence_[user_id] = timestamp;
    }

    assigned_id = next_order_id_++;
    OrderBook* book = get_or_create_book(symbol);
    return book->add_order(assigned_id, user_id, side, type, price, qty, timestamp);
}

bool MatchingEngineCore::cancel_order(const std::string& symbol, OrderId order_id) {
    std::unique_lock lock(mutex_);
    auto it = books_.find(symbol);
    if (it == books_.end()) return false;
    return it->second->cancel_order(order_id);
}

std::pair<std::vector<std::pair<Price, Quantity>>,
          std::vector<std::pair<Price, Quantity>>>
MatchingEngineCore::get_depth(const std::string& symbol, int levels) const {
    std::shared_lock lock(mutex_);
    auto it = books_.find(symbol);
    if (it == books_.end()) return {{}, {}};
    return {
        it->second->get_depth(Side::BUY, levels),
        it->second->get_depth(Side::SELL, levels)
    };
}

} // namespace quantumtrade
