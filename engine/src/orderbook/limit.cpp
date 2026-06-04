#include "limit.h"

namespace quantumtrade {

void Limit::add_order(Order* order) {
    order->prev = nullptr;
    order->next = nullptr;
    if (!head) {
        head = order;
        tail = order;
    } else {
        tail->next = order;
        order->prev = tail;
        tail = order;
    }
    total_volume += order->remaining();
    order_count++;
}

void Limit::remove_order(Order* order) {
    if (order->prev) {
        order->prev->next = order->next;
    } else {
        head = order->next;
    }
    if (order->next) {
        order->next->prev = order->prev;
    } else {
        tail = order->prev;
    }
    total_volume -= order->remaining();
    order_count--;
    order->prev = nullptr;
    order->next = nullptr;
}

Order* Limit::pop_front() {
    if (!head) return nullptr;
    Order* order = head;
    remove_order(order);
    return order;
}

} // namespace quantumtrade
