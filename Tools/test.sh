#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
for suite in Tests/*.cpp; do
    clang++ -std=c++20 -Wall -Wextra -Werror -O2 -ISource/Carnage "$suite" -o "$out/check"
    "$out/check"
done
python3 Tests/Import.py
