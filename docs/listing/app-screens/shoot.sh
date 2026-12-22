#!/bin/sh
# Turns each drawn page in out/ into a 1600 x 900 picture (a 1280 x 720 layout at device scale 1.25, so the text stays sharp).
# Usage: shoot.sh [name ...]   (no names = every page)   Needs Microsoft Edge.
#        shoot.sh card [name ...]   draws 1000 x 800 pictures at twice the size (out/card-*.png), which feature.html frames.
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
HERE="$(cd "$(dirname "$0")" && pwd -W)"
# Its own profile folder: with the default one, an Edge window that is already open takes the request and no picture is made.
PROFILE="$HERE/out/.edge-profile"
if [ "$1" = "card" ]; then
  shift
  for name in ${@:-offers templates editor}; do
    "$EDGE" --headless=new --user-data-dir="$PROFILE" --hide-scrollbars --force-device-scale-factor=2 --window-size=1000,800 --virtual-time-budget=20000 \
      --screenshot="$HERE/out/card-$name.png" "file:///$HERE/out/$name.html#card" 2>&1 | grep "bytes written"
  done
  exit 0
fi
for name in ${@:-home offers templates editor editor-fbt analytics analytics-deals help}; do
  "$EDGE" --headless=new --user-data-dir="$PROFILE" --hide-scrollbars --force-device-scale-factor=1.25 --window-size=1280,720 --virtual-time-budget=20000 \
    --screenshot="$HERE/out/$name.png" "file:///$HERE/out/$name.html" 2>&1 | grep "bytes written"
done
