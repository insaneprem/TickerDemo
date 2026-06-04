#include "async_producer.h"
#include <iostream>
#include <stdexcept>

namespace quantumtrade {

class ExampleDeliveryReportCb : public RdKafka::DeliveryReportCb {
public:
    void dr_cb(RdKafka::Message &message) override {
        if (message.err()) {
            std::cerr << "% Message delivery failed: " << message.errstr() << std::endl;
        }
    }
};

static ExampleDeliveryReportCb ex_dr_cb;

AsyncProducer::AsyncProducer(std::string brokers, std::string topic_name)
    : brokers_(std::move(brokers)), topic_name_(std::move(topic_name)) {

    std::string errstr;
    std::unique_ptr<RdKafka::Conf> conf(RdKafka::Conf::create(RdKafka::Conf::CONF_GLOBAL));
    std::unique_ptr<RdKafka::Conf> tconf(RdKafka::Conf::create(RdKafka::Conf::CONF_TOPIC));

    if (conf->set("metadata.broker.list", brokers_, errstr) != RdKafka::Conf::CONF_OK) {
        throw std::runtime_error("Failed to set broker list: " + errstr);
    }

    if (conf->set("dr_cb", &ex_dr_cb, errstr) != RdKafka::Conf::CONF_OK) {
        throw std::runtime_error("Failed to set delivery report callback: " + errstr);
    }

    conf->set("queue.buffering.max.messages", "100000", errstr);
    conf->set("linger.ms", "5", errstr);
    conf->set("batch.num.messages", "1000", errstr);

    producer_.reset(RdKafka::Producer::create(conf.get(), errstr));
    if (!producer_) {
        throw std::runtime_error("Failed to create producer: " + errstr);
    }

    topic_.reset(RdKafka::Topic::create(producer_.get(), topic_name_, tconf.get(), errstr));
    if (!topic_) {
        throw std::runtime_error("Failed to create topic " + topic_name_ + ": " + errstr);
    }
}

bool AsyncProducer::produce(const std::string& key, const std::string& value) {
    RdKafka::ErrorCode resp = producer_->produce(
        topic_.get(),
        RdKafka::Topic::PARTITION_UA,
        RdKafka::Producer::RK_MSG_COPY,
        const_cast<char*>(value.data()), value.size(),
        &key,
        nullptr
    );

    if (resp != RdKafka::ERR_NO_ERROR) {
        std::cerr << "% Produce failed: " << RdKafka::err2str(resp) << std::endl;
        return false;
    }
    return true;
}

void AsyncProducer::poll() {
    producer_->poll(0);
}

} // namespace quantumtrade
