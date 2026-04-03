#!/bin/bash
echo "🔨 Building C++ modules..."
mkdir -p build
cd build
cmake .. -DCMAKE_BUILD_TYPE=Release -Dpybind11_DIR=$(python3.11 -c "import pybind11; print(pybind11.get_cmake_dir())")
make -j4
cp matching_engine*.so ../../app/
cp strategies*.so ../../app/
echo "✅ Build complete!"
