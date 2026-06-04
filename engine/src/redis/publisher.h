#pragma once
#include <string>
#include <hiredis/hiredis.h>

namespace quantumtrade {

class RedisPublisher {
private:
    std::string redis_url_;
    redisContext* context_ = nullptr;
    void connect();
public:
    explicit RedisPublisher(std::string redis_url);
    ~RedisPublisher();

    bool publish(const std::string& channel, const std::string& message);
};

} // namespace quantumtrade
