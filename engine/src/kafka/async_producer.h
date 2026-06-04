#pragma once
#include <string>
#include <memory>
#include <librdkafka/rdkafkacpp.h>

namespace quantumtrade {

class AsyncProducer {
private:
    std::string brokers_;
    std::string topic_name_;
    std::unique_ptr<RdKafka::Producer> producer_;
    std::unique_ptr<RdKafka::Topic> topic_;
public:
    AsyncProducer(std::string brokers, std::string topic_name);
    ~AsyncProducer() = default;

    bool produce(const std::string& key, const std::string& value);
    void poll();
};

} // namespace quantumtrade
