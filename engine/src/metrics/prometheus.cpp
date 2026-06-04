#include "prometheus.h"
#include <iostream>

namespace quantumtrade {

Metrics& Metrics::instance(const std::string& port) {
    static Metrics inst(port);
    return inst;
}

Metrics::Metrics(const std::string& port) {
    std::cout << "[METRICS] Starting Prometheus exposer on port " << port << "..." << std::endl;
    try {
        exposer_ = std::make_unique<prometheus::Exposer>("0.0.0.0:" + port);
    } catch (const std::exception& e) {
        std::cerr << "[METRICS] Failed to start Prometheus exposer: " << e.what() << std::endl;
    }

    registry_ = std::make_shared<prometheus::Registry>();

    order_counter_family_ = prometheus::BuildCounter()
        .Name("quantumtrade_orders_total")
        .Help("Total number of orders processed")
        .Register(*registry_);
    order_counter_ = &order_counter_family_.Add({});

    latency_histogram_family_ = prometheus::BuildHistogram()
        .Name("quantumtrade_order_matching_latency_us")
        .Help("Order matching latency in microseconds")
        .Register(*registry_);
    
    latency_histogram_ = &latency_histogram_family_.Add(
        {},
        prometheus::Histogram::BucketBoundaries{1.0, 2.5, 5.0, 7.5, 10.0, 15.0, 20.0, 30.0, 50.0, 100.0, 250.0, 500.0, 1000.0}
    );

    pool_gauge_family_ = prometheus::BuildGauge()
        .Name("quantumtrade_memory_pool_objects")
        .Help("Memory pool object count and capacities")
        .Register(*registry_);

    order_pool_used_ = &pool_gauge_family_.Add({{"pool", "orders"}, {"type", "used"}});
    order_pool_capacity_ = &pool_gauge_family_.Add({{"pool", "orders"}, {"type", "capacity"}});
    limit_pool_used_ = &pool_gauge_family_.Add({{"pool", "limits"}, {"type", "used"}});
    limit_pool_capacity_ = &pool_gauge_family_.Add({{"pool", "limits"}, {"type", "capacity"}});

    if (exposer_) {
        exposer_->RegisterCollectable(registry_);
    }
}

void Metrics::record_order(const std::string& symbol, const std::string& side, const std::string& type) {
    order_counter_family_.Add({{"symbol", symbol}, {"side", side}, {"type", type}}).Increment();
}

void Metrics::record_latency(double microseconds) {
    latency_histogram_->Observe(microseconds);
}

void Metrics::update_pools(size_t order_used, size_t order_cap, size_t limit_used, size_t limit_cap) {
    order_pool_used_->Set(order_used);
    order_pool_capacity_->Set(order_cap);
    limit_pool_used_->Set(limit_used);
    limit_pool_capacity_->Set(limit_cap);
}

} // namespace quantumtrade
