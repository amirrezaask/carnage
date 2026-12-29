#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
version=$(plutil -extract EngineAssociation raw -o - Carnage.uproject)
root="${UE_ROOT:-/Users/Shared/Epic Games/UE_$version}"
engine="$root/Engine"
build="$engine/Build/BatchFiles/Mac/Build.sh"
editor="$engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
project="$PWD/Carnage.uproject"
if [[ ! -x "$editor" || ! -f "$build" ]]; then
    echo "Missing UE $version under $root. Specify UE_ROOT for a custom installation." >&2
    exit 1
fi
xcrun metal --version
mkdir -p Content
case "${1:-play}" in
    build|play|editor|import|review) ;;
    *) echo "Use build, import, review, play or editor" >&2; exit 2 ;;
esac
python3 Tools/guard.py bash "$build" CarnageEditor Mac Development -Project="$project" -MaxParallelActions=4 -WaitMutex
case "${1:-play}" in
    import) python3 Tools/check_art.py
        exec python3 Tools/guard.py "$editor" "$project" -run=pythonscript -script="$PWD/Tools/import_assets.py" -unattended -nullrhi -nosound -stdout ;;
    review) mkdir -p Saved/Screenshots
        exec python3 Tools/guard.py "$editor" "$project" -game -windowed -ResX=1920 -ResY=1080 -CarnageReview -Unattended -NoSound -NoSplash -stdout -NoVSync -NoScreenMessages -NoBackgroundThrottling ;;
    play) exec "$editor" "$project" -game -windowed -ResX=1600 -ResY=900 ;;
    editor) exec "$editor" "$project" ;;
esac
