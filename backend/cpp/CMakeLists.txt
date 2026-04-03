cmake_minimum_required(VERSION 3.15)
project(trading_cpp)

set(CMAKE_CXX_STANDARD 17)

find_package(Python3 REQUIRED COMPONENTS Interpreter Development)
find_package(pybind11 CONFIG REQUIRED)

# Matching engine
pybind11_add_module(matching_engine matching_engine.cpp)
target_compile_options(matching_engine PRIVATE -O3 -march=native)

# Strategies
pybind11_add_module(strategies strategies.cpp)
target_compile_options(strategies PRIVATE -O3 -march=native)
