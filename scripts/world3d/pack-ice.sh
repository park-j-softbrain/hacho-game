#!/bin/sh
# Packs photographed surfaces into three small pictures for valley.ts: red = brightness, green and blue = the normal's x and y.
# The photographs are ambientCG.com's Ice004, Rock030 and Snow006 (1K-JPG), CC0 1.0: free to use without naming them.
# sh scripts/world3d/pack-ice.sh <folder with the unpacked downloads>
set -e
out="$(dirname "$0")/../../public/world3d"; tmp="$(mktemp -d)"
pack() { # name, colour picture, normal picture, size, quality, ffmpeg's curve for the brightness
  ffmpeg -loglevel error -y -i "$2" -i "$3" -filter_complex "[0]scale=$4:$4:flags=area,format=gray,$6[l];[1]scale=$4:$4:flags=area,format=gbrp,extractplanes=r+g[x][y];[x][y][l]mergeplanes=0x001020:gbrp" -frames:v 1 "$tmp/$1.png"
  cwebp -quiet -q "$5" -sharp_yuv "$tmp/$1.png" -o "$out/$1.webp"
}
pack ice "$1/Ice004/Ice004_1K-JPG_Color.jpg" "$1/Ice004/Ice004_1K-JPG_NormalGL.jpg" 1024 82 "normalize"
pack rock "$1/Rock030/Rock030_1K-JPG_Color.jpg" "$1/Rock030/Rock030_1K-JPG_NormalGL.jpg" 1024 74 "normalize"
pack snow "$1/Snow006/Snow006_1K-JPG_Displacement.jpg" "$1/Snow006/Snow006_1K-JPG_NormalGL.jpg" 512 80 "normalize"
ls -la "$out"
