# -*- coding: utf-8 -*-
# 供應鏈動畫的旁白（tool/film.js 用）：微軟免費的台灣男聲（edge-tts，使用者 2026-12-30：「聲音可以」），不用 Gemini
#   python tool/film_voice.py 影片ID [最多幾分鐘]   一段一段做，連不上就重試，做好的留著（film_out/c_*.json、.mp3），全部好了寫 film_out/voice.json
import asyncio, hashlib, io, json, os, re, sys, time
import edge_tts
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.environ.get('FILM_OUT') or os.path.join(ROOT, 'film_out')
VOICE, RATE, PITCH = 'zh-TW-YunJheNeural', '+4%', '-2Hz'
bare = lambda s: re.sub(r'[，、？ ]', '', s)

async def one(text, mp3):
    words, audio = [], b''
    async for x in edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH, boundary='WordBoundary').stream():
        if x['type'] == 'audio': audio += x['data']
        elif x['type'] == 'WordBoundary': words.append([x['offset'] / 1e7, x['duration'] / 1e7, x['text']])
    if words and audio:
        with open(mp3, 'wb') as f: f.write(audio)
    return words if audio else []

async def main(vid, minutes):
    script = json.load(io.open(os.path.join(ROOT, 'notes/watch/film', vid, 'script.json'), encoding='utf-8'))
    if not os.path.isdir(OUT): os.makedirs(OUT)
    end, wait = time.time() + minutes * 60, 1
    texts = ['，'.join(p[0] for p in ph).replace('？，', '？') for ph in script]
    keys = [hashlib.md5(('%s|%s|%s|%s' % (VOICE, RATE, PITCH, t)).encode('utf-8')).hexdigest()[:10] for t in texts]
    cj = lambda k: os.path.join(OUT, 'c_%s.json' % k)
    while True:
        todo = [i for i, k in enumerate(keys) if not os.path.exists(cj(k))]
        if not todo: break
        if time.time() > end: print('還有 %d 段沒做好' % len(todo)); return 1
        ok = 0
        for i in todo:
            try: words = await asyncio.wait_for(one(texts[i], os.path.join(OUT, 'c_%s.mp3' % keys[i])), 20)
            except Exception: words = []
            if words:
                json.dump(words, io.open(cj(keys[i]), 'w', encoding='utf-8'), ensure_ascii=False); ok += 1
                print('第 %d 段好了' % (i + 1), flush=True)
            await asyncio.sleep(1)
        wait = 1 if ok else min(wait * 2, 60)  # 整輪都連不上就等久一點，不一直敲
        await asyncio.sleep(wait)
    res = []
    for ph, k in zip(script, keys):
        words, pos, at = json.load(io.open(cj(k), encoding='utf-8')), 0, {}
        for o, d, t in words: at[pos] = o; pos += len(bare(t))
        marks, c = [], 0
        for say, show in ph:
            q = c
            while q > 0 and q not in at: q -= 1
            marks.append([round(at.get(q, 0), 2), show]); c += len(bare(say))
        if c != pos: print('注意：字數對不上（%d／%d）：%s' % (c, pos, ph[0][0]))
        res.append({'mp3': 'c_%s.mp3' % k, 'end': round(words[-1][0] + words[-1][1], 2), 'ph': marks})
    json.dump(res, io.open(os.path.join(OUT, 'voice.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('旁白全部好了，%.1f 秒' % sum(r['end'] for r in res)); return 0

if __name__ == '__main__': sys.exit(asyncio.run(main(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 20)))
