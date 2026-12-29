#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
clang++ -std=c++20 -Wall -Wextra -Werror -ISource/Carnage Tests/Run.cpp -o "$out/check"
"$out/check"
