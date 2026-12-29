#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
# Mac ignores nonzero exit codes on some clean engine shutdowns. Check
# the review result and fresh frames in addition to the child status.
review() {
    local saved="$1"
    shift
    local report="$PWD/Saved/ReviewOutput.log"
    mkdir -p "$saved/Screenshots" Saved
    python3 Tools/guard.py "$@" -windowed -ResX=1920 -ResY=1080 -CarnageReview \
        -Unattended -NoSound -NoSplash -stdout -NoVSync -NoScreenMessages -NoBackgroundThrottling \
        | tee "$report"
    grep -q 'Carnage player input review: 0 failures' "$report" || {
        echo "Unreal did not confirm the whole input sequence." >&2
        exit 1
    }
    grep -q 'Carnage combat review: 1920x1080' "$report" || {
        echo "Missing the 1080p combat benchmark." >&2
        exit 1
    }
    for shot in Start Combat Armory Defeat Crowd Swarm Inspect0{0..9}; do
        [[ -s "$saved/Screenshots/$shot.png" && "$saved/Screenshots/$shot.png" -nt "$stamp" ]] || {
            echo "Missing fresh $shot screenshot." >&2
            exit 1
        }
    done
}

if [[ "${1:-play}" == verify || "${1:-play}" == review ]]; then
    mkdir -p Saved
    stamp=$(mktemp "$PWD/Saved/review-start.XXXXXX")
    trap 'rm -f "$stamp"' EXIT
fi
if [[ "${1:-play}" == verify ]]; then
    app="${2:-$PWD/Saved/StagedBuilds/Mac/Carnage.app}"
    codesign --verify --deep --strict "$app"
    cache="$HOME/Library/Containers/local.stormyard.Carnage/Data/Library/Caches/CarnageReview/Staged"
    review "$cache/Saved" "$app/Contents/MacOS/Carnage" -UserDir="$cache"
    exit 0
fi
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
    build|play|editor|import|review|package) ;;
    *) echo "Use build, import, review, package, verify, play or editor" >&2; exit 2 ;;
esac
python3 Tools/guard.py bash "$build" CarnageEditor Mac Development -Project="$project" -MaxParallelActions=4 -WaitMutex
if [[ "${1:-play}" == build ]]; then exit 0; fi

# Keep hand-edited content outside the generated directories. An interrupted
# import leaves no receipt, so the next run can finish the job.
receipt="Saved/ImportedAssets.txt"
if [[ "${1:-play}" == import || ! -s "$receipt" ]] || ! python3 -c '
from pathlib import Path
import sys
files=Path(sys.argv[1]).read_text().splitlines()
sys.exit(not files or not all(Path(f).is_file() for f in files))
' "$receipt"; then
    if [[ ! -s Intermediate/Exchange/OperatorMotion.glb ]]; then
        python3 Tools/guard.py bash Tools/model.sh
    fi
    python3 Tools/check_art.py
    python3 Tools/guard.py python3 Tools/reimport.py "$editor" "$project" -run=pythonscript -script="$PWD/Tools/import_assets.py" -unattended -AllowCommandletRendering -nosound -stdout
    [[ -s "$receipt" ]] || { echo "Unreal did not confirm the asset import." >&2; exit 1; }
fi
case "${1:-play}" in
    import) exit 0 ;;
    review) review "$PWD/Saved" "$editor" "$project" -game ;;
    package)
        exec python3 Tools/guard.py bash "$engine/Build/BatchFiles/RunUAT.sh" BuildCookRun \
            -project="$project" -platform=Mac -clientconfig=Development -noP4 -unattended \
            -nocompileeditor -build -cook -map=/Engine/Maps/Entry -stage -pak -iostore -package \
            -ubtargs="-MaxParallelActions=4" -utf8output ;;
    play) exec "$editor" "$project" -game -windowed -ResX=1600 -ResY=900 ;;
    editor) exec "$editor" "$project" ;;
esac
