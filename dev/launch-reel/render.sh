#!/usr/bin/env bash
# Render a chronological 576-frame capture (five shots) into the master and silent variant.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
src="${1:?Usage: render.sh gameplay.ivf score.wav output-directory}"
score="${2:?Specify original score.wav}"
out="${3:?Specify output directory}"
mkdir -p "$out"
font="$root/src/fonts/die-grotesk-b-regular.woff2"
master="$out/Far-Side-of-Heaven-Launch-Reel-24s.mp4"
silent="$out/Far-Side-of-Heaven-Launch-Reel-24s-Silent.mp4"
# True source frame rate: do not fabricate 60 fps frames.
# The two calls to action sit over the moving footage, with brief opacity ramps.
video="scale=1920:1080:flags=lanczos,setsar=1,fps=24,drawtext=fontfile='$font':text='Add your world to ours.':fontsize=64:fontcolor=0xf8f8f5:shadowcolor=black@0.35:shadowx=0:shadowy=2:x=100:y=h-142:alpha='if(between(t,15.1,18.65),min(1,min((t-15.1)/0.32,(18.65-t)/0.25)),0)',drawtext=fontfile='$font':text='Come explore.':fontsize=68:fontcolor=0xf8f8f5:shadowcolor=black@0.35:shadowx=0:shadowy=2:x=100:y=h-142:alpha='if(gte(t,20.6),min(1,(t-20.6)/0.36),0)',format=yuv420p"
ffmpeg -hide_banner -loglevel warning -stats -y -i "$src" -i "$score" \
    -map 0:v:0 -map 1:a:0 -vf "$video" \
    -af 'loudnorm=I=-15:TP=-1.5:LRA=9:linear=true' -ar 48000 \
    -c:v libx264 -preset fast -crf 17 -profile:v high -level 4.1 \
    -c:a aac -b:a 256k -t 24 -movflags +faststart "$master"
ffmpeg -hide_banner -loglevel warning -y -i "$master" -map 0:v:0 -c:v copy -an -movflags +faststart "$silent"
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of json "$master"
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of json "$silent"
