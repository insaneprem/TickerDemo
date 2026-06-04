#pragma once
#include "order.h"

namespace quantumtrade {

struct Limit {
    Price price = 0;
    Quantity total_volume = 0;
    size_t order_count = 0;
    Order* head = nullptr;
    Order* tail = nullptr;

    void add_order(Order* order);
    void remove_order(Order* order);
    Order* pop_front();
};

} // namespace quantumtrade
