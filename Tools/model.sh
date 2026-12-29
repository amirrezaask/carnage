#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p Intermediate
blender="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
"$blender" -b -t 4 --factory-startup --python-exit-code 1 -P Tools/model.py -- "${1:-game}"
"$blender" -b -t 4 --factory-startup --python-exit-code 1 -P Tools/cast.py
"$blender" -b -t 4 --factory-startup --python-exit-code 1 -P Tools/armor.py
"$blender" -b -t 4 --factory-startup --python-exit-code 1 -P Tools/impacts.py
if [[ "${1:-}" = preview ]]; then
    "$blender" -b -t 4 --factory-startup --python-exit-code 1 -P Tools/lookdev.py
fi
