# 短影音 v6（動畫解說）的旁白與時間軸：每一場念成一段語音，算出每句的開始與結束秒數。
# 用法：python3 tool/explainer/voice.py 稿子.json 輸出資料夾
#   輸出：輸出資料夾/voice.wav、timing.json（每場 t0/t1、每句 s/e，秒）
#   語音：預設 Gemini（GEMINI_API_KEY；沿用 tool/short_video.py 的模型、額度用完整支換模型、旁白快取）；
#         TTS_ENGINE=edge＝內部試聽用的聲音（不可公開發布）
import json, os, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import short_video as sv  # noqa: E402

LEAD_IN = 0.5    # 片頭封面先停一下再開口
LEAD = {'cover': LEAD_IN, 'direct': 0.15}  # 開頭版本（tool/explainer/hooks.json）：direct 沒有封面，幾乎馬上開口
BEAT_GAP = 0.6   # 場與場之間的停頓（2026-12-05 從 0.35 拉長，見下方語速說明）
# 音量（2026-12-05）：成品原本約 -17 LUFS，比別人的短影音小聲；使用者聽試聽檔嫌「聲音很低」、選了最大聲的那個（-13.7）。
#   主影片和短版都經過 assemble()，接好的旁白一律調到 -14 LUFS（短影音平台常見的音量）、峰值不超過 -1.5 dBTP，線性增益、不壓縮
TARGET_LUFS = -14.0
TAIL = 1.2       # 片尾多留
MAX_TOTAL = 175.0  # 2026-12-14 起一支 2–3 分鐘（原本 86）； short_video.py 超過 88 秒不發（V6_MAX）：旁白念完超過這個長度，整支等比例加速到剛好放得下（atempo，音高不變），影片一定發得出去
MAX_SERIES = {'台股收盤': 175.0, '深度解說': 420.0}  # 深度解說（2026-12-12，學價值股雷達）約 4–6 分鐘  # 使用者 2026-12-07：收盤照豪享生活約 2 分鐘，short_video.py V6_MAX_SERIES 是 130
# v6 一支約 60–80 秒、資訊密度高：語速用自然的解說節奏（v4／v5 的「稍慢」會拉到 90 秒以上）
# 2026-12-05 使用者聽了自我介紹片（3.1、這句風格改慢、場間 0.6 秒，約每秒 4 字）：「這個速度非常可以，聲音也有高低起伏，之後都用這個設定」
#   → 每日短片也改慢；片長約多 15–20%，看實際片長和看完率再調
# 2026-12-05 起和 3.8 的風格一致：二十出頭的年輕女生（人設小午、聲音 Leda）；3.8 額度用完換舊模型時才用這句
V6_STYLE = '用台灣口音的國語，像二十出頭的年輕女生在幫家裡長輩解說一則新聞：聲音明亮、甜、帶著笑意，語氣清楚、自然、有重點，語速比平常慢一點、從容不趕，每句講完稍微停一下，說：'


def tts_edge(text, wav):
    import asyncio, edge_tts
    mp3 = Path(wav).with_suffix('.mp3')
    rate = os.environ.get('EDGE_RATE', '+12%')

    async def go():
        await edge_tts.Communicate(text, 'zh-TW-HsiaoChenNeural', rate=rate).save(str(mp3))
    asyncio.run(go())
    sv.run([sv.FFMPEG, '-y', '-i', str(mp3), '-ar', '48000', '-ac', '1', str(wav)])


def scene_text(lines):
    text = '，'.join(l.rstrip('，。') for l in lines)
    return text if text.endswith(('？', '！')) else text + '。'


# 一次念幾場（2026-12-13，使用者：「這兩隻的品質拉高，尤其配音」）：以前一場念一次，
#   ① 場與場分開念，語氣、音量、速度每場都重新開始，接起來不連貫；② 一場用一次免費額度（每個模型一天 10 次），一天兩支 2–3 分鐘（各 7–9 場）不夠，
#   傍晚那支只能用輕量版模型（12/3 起一直是 gemini-3.8-flash-lite-tts）。
#   現在把相鄰幾場合成一段念（每段最多 CHUNK_CHARS 字、CHUNK_SCENES 場），念完照停頓切回每一場：一支約 3 次，兩支都用最好的模型，語氣也連貫。
#   切點：照音節數估每場結束的位置，對到最近的停頓（場尾是句號，停頓比句中長）；對不到夠長的停頓就整段改回一場一場念（不讓影片失敗）
CHUNK_CHARS = 230
CHUNK_SCENES = 3
CUT_GAP = 0.18     # 場與場之間至少要有這麼長的停頓才切
CUT_NEAR = 1.2     # 估的位置和停頓最多差幾秒


def chunks_of(scenes):
    """相鄰的場分組：[[場號, ...], ...]"""
    out, cur, n = [], [], 0
    for i, b in enumerate(scenes):
        t = len(scene_text(b['lines']))
        if cur and (n + t > CHUNK_CHARS or len(cur) >= CHUNK_SCENES):
            out.append(cur); cur, n = [], 0
        cur.append(i); n += t
    if cur:
        out.append(cur)
    return out


def silences(wav, d=0.12):
    r = sv.subprocess.run([sv.FFMPEG, '-i', str(wav), '-af', f'silencedetect=noise=-38dB:d={d}', '-f', 'null', '-'],
                          capture_output=True, text=True, encoding='utf-8', errors='replace')
    st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', r.stderr)]
    en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', r.stderr)]
    return list(zip(st, en))


def split_chunk(wav, groups, out, tag):
    """一段旁白（好幾場）照停頓切回每一場；groups＝[每場的 lines]。切不準回傳 None"""
    if len(groups) == 1:
        return [wav]
    L = sv.wav_len(wav)
    gaps = silences(wav)
    s0 = next((b for a, b in gaps if a < 0.05), 0.0)
    s1 = next((a for a, b in gaps if b > L - 0.05), L)
    inner = [(a, b) for a, b in gaps if s0 + 0.1 < a and b < s1 - 0.1]
    # 只算「講話的時間」來估位置（扣掉停頓），和 short_video.line_times 一樣
    speech, t = [], s0
    for a, b in inner:
        speech.append((t, a)); t = b
    speech.append((t, s1))
    T = sum(b - a for a, b in speech)

    def real_time(x):
        for a, b in speech:
            if x <= b - a:
                return a + x
            x -= b - a
        return s1
    w = [len(re.sub(r'[\s，。、？！：；「」]', '', ''.join(g))) for g in groups]
    tot, acc, cuts = sum(w), 0, []
    for k in range(len(groups) - 1):
        acc += w[k]
        guess = real_time(T * acc / tot)
        cand = [(a, b) for a, b in inner if b - a >= CUT_GAP and (not cuts or a > cuts[-1] + 0.5) and min(abs(a - guess), abs(b - guess)) < CUT_NEAR]
        if not cand:
            print(f'旁白第 {tag} 段：第 {k + 1} 場結尾找不到停頓（估在 {guess:.1f} 秒），這段改回一場一場念')
            return None
        # 離估的位置近、停頓又長的優先（場尾是句號）
        a, b = min(cand, key=lambda g: min(abs(g[0] - guess), abs(g[1] - guess)) - 0.5 * (g[1] - g[0]))
        cuts.append((a + b) / 2)
    edges = [0.0] + cuts + [L]
    parts = []
    for k in range(len(groups)):
        pw = out / f'chunk{tag}_s{k}.wav'
        sv.run([sv.FFMPEG, '-y', '-i', str(wav), '-ss', f'{edges[k]:.3f}', '-to', f'{edges[k + 1]:.3f}', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse', '-ar', '48000', '-ac', '1', str(pw)])
        if sv.wav_len(pw) < 0.3:
            print(f'旁白第 {tag} 段：切出來的第 {k + 1} 場太短，這段改回一場一場念')
            return None
        parts.append(pw)
    return parts


def narrate(script, out):
    """回傳 ([每場的 wav], 用的模型)。
    某個模型中途額度用完（例如切不準改一場一場念時），整支換下一個模型從頭念，不混用聲音、不放棄
    （2026-12-14：只准同一模型重念，3.8 用完就整支不做，備用模型根本沒輪到）"""
    if os.environ.get('TTS_ENGINE') == 'edge' or os.environ.get('GEMINI_MODELS'):
        return _narrate_once(script, out)
    models = list(sv.GEMINI_MODELS)
    for m in models:
        os.environ['GEMINI_MODELS'] = m
        try:
            return _narrate_once(script, out)
        except SystemExit as e:
            if '額度' not in str(e):
                raise
            print(f'{m} 額度不夠念完整支，換下一個模型從頭念')
        finally:
            os.environ.pop('GEMINI_MODELS', None)
    raise SystemExit('Gemini 語音模型今天的免費額度都用完了（' + '、'.join(models) + '），今天不發影片')


def _narrate_once(script, out):
    scenes = script.get('scenes') or script['beats']
    if os.environ.get('TTS_ENGINE') == 'edge' and os.environ.get('VOICE_CHUNK') != '1':
        wavs = []
        for i, b in enumerate(scenes):
            wav = out / f'edge_{i}.wav'
            if not wav.exists():
                tts_edge(scene_text(b['lines']), wav)
            wavs.append(wav)
        return wavs, 'edge'
    # Gemini：交給 short_video.narrate（快取、每分鐘額度、整支換模型都在那裡）。每句後面補逗號，語調才會分句
    sv.GEMINI_STYLE = V6_STYLE
    groups = chunks_of(scenes) if os.environ.get('VOICE_CHUNK', '1') != '0' else [[i] for i in range(len(scenes))]
    base = {'voice': script.get('voice', sv.GEMINI_VOICE), 'slot': script.get('slot', '')}
    if os.environ.get('TTS_ENGINE') == 'edge':  # 本機試切點用（VOICE_CHUNK=1 TTS_ENGINE=edge）
        cw = []
        for j, g in enumerate(groups):
            wav = out / f'edge_chunk{j}.wav'
            if not wav.exists():
                tts_edge(''.join(scene_text(scenes[i]['lines']) for i in g), wav)
            cw.append(wav)
        model = 'edge'
    else:
        # 兩支各用自己的模型（short_video.narrate：傍晚那支跳過第一個模型）。一次念幾場後兩支都夠用 3.8，傍晚那支也從 3.8 開始
        if os.environ.get('VOICE_CHUNK', '1') != '0':
            base['slot'] = ''
        cw, model = sv.narrate(dict(base, scenes=[{'lines': [''.join(scene_text(scenes[i]['lines']) for i in g)]} for g in groups]), out)
    wavs = []
    for j, (g, w) in enumerate(zip(groups, cw)):
        parts = split_chunk(w, [scenes[i]['lines'] for i in g], out, j)
        if parts is None:  # 切不準：這幾場改成一場念一次（同一個模型，不混用聲音）
            if model == 'edge':
                parts = []
                for i in g:
                    wav = out / f'edge_{i}.wav'
                    if not wav.exists():
                        tts_edge(scene_text(scenes[i]['lines']), wav)
                    parts.append(wav)
            else:
                prev = os.environ.get('GEMINI_MODELS')
                os.environ['GEMINI_MODELS'] = model
                try:
                    parts, _ = sv.narrate(dict(base, scenes=[{'lines': [scene_text(scenes[i]['lines'])]} for i in g]), out)
                finally:
                    if prev is None: os.environ.pop('GEMINI_MODELS', None)
                    else: os.environ['GEMINI_MODELS'] = prev
        wavs.extend(parts)
    print(f'旁白分 {len(groups)} 段念（{"、".join(str(len(g)) for g in groups)} 場），{model}')
    return wavs, model


def main(script_path, out_dir):
    script = json.loads(Path(script_path).read_text(encoding='utf-8'))
    scenes = script.get('scenes') or script['beats']
    out = Path(out_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    wav_list, model = narrate(script, out)
    hook = script.get('hook') or 'cover'
    timing = assemble(scenes, wav_list, out, LEAD.get(hook, LEAD_IN), TAIL, 'voice')
    cap = MAX_SERIES.get(script.get('series'), MAX_TOTAL) if script.get('length') != '15s' else MAX_TOTAL
    if timing['total'] > cap:  # 2026-12-05 語速改慢後的保險
        fixed = LEAD.get(hook, LEAD_IN) + TAIL + BEAT_GAP * len(scenes)
        f = (timing['total'] - fixed) / (cap - fixed)
        print(f'旁白 {timing["total"]:.1f} 秒超過 {cap:.0f} 秒，整支加速 {f:.2f} 倍')
        wav_list = [speedup(w, f) for w in wav_list]
        timing = assemble(scenes, wav_list, out, LEAD.get(hook, LEAD_IN), TAIL, 'voice')
    timing.update(model=model, hook=hook, wavs=[Path(w).name for w in wav_list])  # wavs：短版（clips.py）直接拿每場的旁白，不用再念
    (out / 'timing.json').write_text(json.dumps(timing, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'旁白 {timing["total"]:.1f} 秒，{sum(len(b["lines"]) for b in timing["beats"])} 句（{model}，開頭 {hook}）')
    return timing['total'], model


def speedup(wav, f):
    """wav 加速 f 倍（音高不變），回傳新檔"""
    fast = Path(wav).with_name(Path(wav).stem + '_fast.wav')
    sv.run([sv.FFMPEG, '-y', '-i', str(wav), '-af', f'atempo={f:.4f}', str(fast)])
    return fast


def assemble(scenes, wav_list, out, lead_in, tail, stem):
    """每場的旁白接成 out/stem.wav（片頭靜音＋每場＋場間停頓＋片尾），回傳時間軸 {total, beats}"""
    beats, t, lens = [], lead_in, []
    for b, wav in zip(scenes, wav_list):
        L = sv.wav_len(wav)
        starts, ends = sv.line_times(b['lines'], wav)
        beats.append(dict(t0=t, t1=t + L + BEAT_GAP, lines=[dict(s=t + s, e=t + e) for s, e in zip(starts, ends)]))
        lens.append(L)
        t += L + BEAT_GAP
    total = t + tail
    beats[-1]['t1'] = total
    # 接成一條：片頭靜音 + 每場 + 場間停頓 + 片尾
    sil = out / f'{stem}_sil.wav'
    sv.run([sv.FFMPEG, '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', str(lead_in), str(sil)])
    parts = [f"file '{sil.as_posix()}'"]
    for i, (w, L) in enumerate(zip(wav_list, lens)):
        pad = out / f'{stem}_beat{i}_pad.wav'
        extra = BEAT_GAP + (tail if i == len(lens) - 1 else 0)
        sv.run([sv.FFMPEG, '-y', '-i', str(w), '-af', f'apad=whole_dur={L + extra:.3f}', '-ar', '48000', '-ac', '1', str(pad)])
        parts.append(f"file '{pad.as_posix()}'")
    (out / f'{stem}_audio.txt').write_text('\n'.join(parts), encoding='utf-8')
    sv.run([sv.FFMPEG, '-y', '-f', 'concat', '-safe', '0', '-i', str(out / f'{stem}_audio.txt'), '-c', 'copy', str(out / f'{stem}.wav')])
    loudnorm(out / f'{stem}.wav')
    return dict(total=total, beats=beats)


def loudnorm(wav):
    """兩段式 loudnorm：先量，再用線性增益調到 TARGET_LUFS（長度不變，時間軸照舊）。量不到就維持原音量，不讓影片失敗"""
    af = f'loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11'
    r = sv.run([sv.FFMPEG, '-hide_banner', '-nostats', '-i', str(wav), '-af', af + ':print_format=json', '-f', 'null', '-'])
    m = re.search(r'\{[^{}]*"input_i"[^{}]*\}', r.stderr)
    if not m:
        print('音量：量不到，維持原音量')
        return
    j = json.loads(m.group(0))
    if float(j['input_i']) < -60:  # 幾乎沒聲音（不該發生），不放大雜訊
        return
    tmp = wav.with_name(wav.stem + '_ln.wav')
    sv.run([sv.FFMPEG, '-y', '-i', str(wav), '-af', af + f":measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}"
            f":measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true", '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', str(tmp)])
    tmp.replace(wav)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('用法：python3 tool/explainer/voice.py 稿子.json 輸出資料夾')
    main(sys.argv[1], sys.argv[2])
