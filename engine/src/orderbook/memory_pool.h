#pragma once
#include <vector>
#include <stdexcept>
#include <cstddef>

namespace quantumtrade {

template<typename T>
class MemoryPool {
private:
    std::vector<T> pool_;
    std::vector<T*> free_list_;
public:
    explicit MemoryPool(size_t capacity) : pool_(capacity) {
        free_list_.reserve(capacity);
        for (size_t i = 0; i < capacity; ++i) {
            free_list_.push_back(&pool_[i]);
        }
    }

    T* allocate() {
        if (free_list_.empty()) {
            throw std::runtime_error("MemoryPool exhausted");
        }
        T* ptr = free_list_.back();
        free_list_.pop_back();
        return ptr;
    }

    void deallocate(T* ptr) {
        free_list_.push_back(ptr);
    }

    size_t used() const { return pool_.size() - free_list_.size(); }
    size_t capacity() const { return pool_.size(); }
};

} // namespace quantumtrade
