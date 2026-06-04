#pragma once
#include <prometheus/registry.h>
#include <prometheus/exposer.h>
#include <prometheus/counter.h>
#include <prometheus/histogram.h>
#include <prometheus/gauge.h>
#include <memory>
#include <string>

namespace quantumtrade {

class Metrics {
private:
    std::shared_ptr<prometheus::Registry> registry_;
    std::unique_ptr<prometheus::Exposer> exposer_;

    prometheus::Family<prometheus::Counter>& order_counter_family_;
    prometheus::Counter* order_counter_;

    prometheus::Family<prometheus::Histogram>& latency_histogram_family_;
    prometheus::Histogram* latency_histogram_;

    prometheus::Family<prometheus::Gauge>& pool_gauge_family_;
    prometheus::Gauge* order_pool_used_;
    prometheus::Gauge* order_pool_capacity_;
    prometheus::Gauge* limit_pool_used_;
    prometheus::Gauge* limit_pool_capacity_;

    explicit Metrics(const std::string& port);
public:
    static Metrics& instance(const std::string& port = "9090");

    void record_order(const std::string& symbol, const std::string& side, const std::string& type);
    void record_latency(double microseconds);
    void update_pools(size_t order_used, size_t order_cap, size_t limit_used, size_t limit_cap);

    std::shared_ptr<prometheus::Registry> get_registry() { return registry_; }
};

} // namespace quantumtrade
