#!/bin/bash
# 供應鏈動畫：配音做好以後輸出影片（tool/film.js）。用法：bash tool/film_render.sh 影片ID [封面秒數] → film_out/video.mp4、thumb.jpg
set -e
cd "$(dirname "$0")/.."; id="$1"; o="${FILM_OUT:-film_out}"
node tool/film.js times "$id" > "$o/times.json"
pids=(); python tool/film_audio.py & pids+=($!)
for i in 0 1 2; do node tool/film.js part "$id" $i 3 & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done
printf "file 'p0.mp4'\nfile 'p1.mp4'\nfile 'p2.mp4'\n" > "$o/l.txt"
ffmpeg -y -loglevel error -f concat -i "$o/l.txt" -i "$o/mix.wav" -map 0:v -map 1:a -c:v copy -af loudnorm=I=-15:TP=-1.5:LRA=11 -ar 48000 -c:a aac -b:a 192k -shortest -movflags +faststart "$o/video.mp4"
ffmpeg -y -loglevel error -ss "${2:-6.6}" -i "$o/video.mp4" -frames:v 1 -q:v 2 "$o/thumb.jpg"
# 長度、聲音都要對，不對就不發
v=$(ffprobe -v error -select_streams v -show_entries stream=duration -of default=nw=1:nk=1 "$o/video.mp4" | head -1); a=$(ffprobe -v error -select_streams a -show_entries stream=duration -of default=nw=1:nk=1 "$o/video.mp4" | head -1)
python - "$v" "$a" "$o/times.json" <<'P'
import json, sys
v, a, d = float(sys.argv[1]), float(sys.argv[2]), json.load(open(sys.argv[3]))['DUR']
assert abs(v - d) < .3 and abs(a - d) < .3, '影片長度不對：畫面 %s、聲音 %s、應該 %s' % (v, a, d)
assert d <= 180, '超過 3 分鐘，太長了：%s' % d
print('OK %.1f' % d)
P
