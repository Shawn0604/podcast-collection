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


def narrate(script, out):
    """回傳 ([每場的 wav], 用的模型)"""
    scenes = script.get('scenes') or script['beats']
    if os.environ.get('TTS_ENGINE') == 'edge':
        wavs = []
        for i, b in enumerate(scenes):
            wav = out / f'edge_{i}.wav'
            if not wav.exists():
                tts_edge(scene_text(b['lines']), wav)
            wavs.append(wav)
        return wavs, 'edge'
    # Gemini：交給 short_video.narrate（快取、每分鐘額度、整支換模型都在那裡）。每句後面補逗號，語調才會分句
    sv.GEMINI_STYLE = V6_STYLE
    pseudo = {'voice': script.get('voice', sv.GEMINI_VOICE), 'slot': script.get('slot', ''), 'scenes': [{'lines': [scene_text(b['lines'])]} for b in scenes]}
    return sv.narrate(pseudo, out)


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
