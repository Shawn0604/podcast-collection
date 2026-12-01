# 解說影片 v6 的旁白與時間軸：讀稿子 JSON，每段（beat）念成一段語音，算出每句的開始與結束秒數。
# 用法：python tool/explainer/voice.py 稿子.json 輸出資料夾
#   輸出：輸出資料夾/voice.wav、timing.json（每段 t0/t1、每句 s/e，秒）
#   語音：TTS_ENGINE=edge（預設，只供內部試聽）或 gemini（正式發布用，沿用 tool/short_video.py 的 Gemini 設定）
import json, os, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import short_video as sv  # noqa: E402

LEAD_IN = 0.5    # 片頭封面先停一下再開口
BEAT_GAP = 0.35  # 段與段之間的停頓
TAIL = 1.2       # 片尾多留


def tts_edge(text, wav):
    import asyncio, edge_tts
    mp3 = Path(wav).with_suffix('.mp3')
    rate = os.environ.get('EDGE_RATE', '+12%')

    async def go():
        await edge_tts.Communicate(text, 'zh-TW-HsiaoChenNeural', rate=rate).save(str(mp3))
    asyncio.run(go())
    sv.run([sv.FFMPEG, '-y', '-i', str(mp3), '-ar', '48000', '-ac', '1', str(wav)])


def main(script_path, out_dir):
    script = json.loads(Path(script_path).read_text(encoding='utf-8'))
    out = Path(out_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    engine = os.environ.get('TTS_ENGINE', 'edge')
    wavs, beats, t = [], [], LEAD_IN
    for bi, b in enumerate(script['beats']):
        text = '，'.join(l.rstrip('，。') for l in b['lines'])
        if not text.endswith(('？', '！')):
            text += '。'
        wav = out / f'beat{bi}.wav'
        if not wav.exists():
            if engine == 'gemini':
                sv.tts_gemini(text, sv.GEMINI_VOICE, sv.GEMINI_STYLE, str(wav), sv.GEMINI_MODELS[0])
            else:
                tts_edge(text, wav)
        L = sv.wav_len(wav)
        starts, ends = sv.line_times(b['lines'], wav)
        beats.append(dict(t0=t, t1=t + L + BEAT_GAP, lines=[dict(s=t + s, e=t + e) for s, e in zip(starts, ends)]))
        wavs.append((wav, L))
        t += L + BEAT_GAP
    total = t + TAIL
    beats[-1]['t1'] = total
    # 接成一條：片頭靜音 + 每段 + 段間停頓 + 片尾
    parts = []
    sil = out / 'sil.wav'
    sv.run([sv.FFMPEG, '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', str(LEAD_IN), str(sil)])
    parts.append(f"file '{sil.as_posix()}'")
    for i, (w, L) in enumerate(wavs):
        pad = out / f'beat{i}_pad.wav'
        extra = BEAT_GAP + (TAIL if i == len(wavs) - 1 else 0)
        sv.run([sv.FFMPEG, '-y', '-i', str(w), '-af', f'apad=whole_dur={L + extra:.3f}', '-ar', '48000', '-ac', '1', str(pad)])
        parts.append(f"file '{pad.as_posix()}'")
    (out / 'audio.txt').write_text('\n'.join(parts), encoding='utf-8')
    sv.run([sv.FFMPEG, '-y', '-f', 'concat', '-safe', '0', '-i', str(out / 'audio.txt'), '-c', 'copy', str(out / 'voice.wav')])
    (out / 'timing.json').write_text(json.dumps(dict(total=total, beats=beats), ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'旁白 {total:.1f} 秒，{sum(len(b["lines"]) for b in beats)} 句（{engine}）')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('用法：python tool/explainer/voice.py 稿子.json 輸出資料夾')
    main(sys.argv[1], sys.argv[2])
