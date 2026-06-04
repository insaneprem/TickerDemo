#pragma once
#include <cstdint>
#include <string>
#include <sstream>
#include <iomanip>
#include <cmath>

namespace quantumtrade {

using Price = int64_t;
using Quantity = int64_t;
using OrderId = uint64_t;
using UserId = uint64_t;

constexpr int64_t SCALING_FACTOR = 100000000LL; // 10^8

// String-based fixed-point conversion (avoids floating-point precision issues)
inline Price stringToFixed(const std::string& s) {
    if (s.empty()) return 0;
    auto dot = s.find('.');
    if (dot == std::string::npos) {
        return std::stoll(s) * SCALING_FACTOR;
    }
    std::string integer_part = s.substr(0, dot);
    std::string decimal_part = s.substr(dot + 1);
    // Pad or truncate decimal to 8 digits
    while (decimal_part.size() < 8) decimal_part += '0';
    if (decimal_part.size() > 8) decimal_part = decimal_part.substr(0, 8);
    int64_t integer_val = integer_part.empty() ? 0 : std::stoll(integer_part);
    int64_t decimal_val = std::stoll(decimal_part);
    if (s[0] == '-') decimal_val = -decimal_val;
    return integer_val * SCALING_FACTOR + decimal_val;
}

inline std::string fixedToString(Price val) {
    bool negative = val < 0;
    if (negative) val = -val;
    int64_t integer_part = val / SCALING_FACTOR;
    int64_t decimal_part = val % SCALING_FACTOR;
    std::ostringstream oss;
    if (negative) oss << '-';
    oss << integer_part << '.' << std::setfill('0') << std::setw(8) << decimal_part;
    return oss.str();
}

} // namespace quantumtrade
