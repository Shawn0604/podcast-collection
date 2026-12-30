# 短影音 v6（動畫解說）的旁白與時間軸：每一場念成一段語音，算出每句的開始與結束秒數。
# 用法：python3 tool/explainer/voice.py 稿子.json 輸出資料夾
#   輸出：輸出資料夾/voice.wav、timing.json（每場 t0/t1、每句 s/e，秒）
#   語音：預設 Gemini（GEMINI_API_KEY；沿用 tool/short_video.py 的模型、額度用完整支換模型、旁白快取）；
#         TTS_ENGINE=edge＝內部試聽用的聲音（不可公開發布）
import json, os, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import short_video as sv  # noqa: E402

LEAD_IN = 0.5    # 片頭封面先停一下再開口
LEAD = {'cover': LEAD_IN, 'direct': 0.15}  # 開頭版本（tool/explainer/hooks.json）：direct 沒有封面，幾乎馬上開口
BEAT_GAP = 0.35  # 場與場之間的停頓
TAIL = 1.2       # 片尾多留
# v6 一支約 60–80 秒、資訊密度高：語速用自然的解說節奏（v4／v5 的「稍慢」會拉到 90 秒以上）
V6_STYLE = '用台灣口音的國語，像節目主持人在解說一則新聞：語氣清楚、自然、有重點，語速正常不拖長，句子之間短暫停頓，說：'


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
                wav.with_suffix('.ok').unlink(missing_ok=True)
                tts_edge(scene_text(b['lines']), wav)
            sv.check_voice(scene_text(b['lines']), wav, tts_edge, {'scenes': []}, [sv.VOICE_RETRY_ALL])  # 數字核對和正式聲音走同一段程式，試做時也驗得到
            wavs.append(wav)
        return wavs, 'edge'
    # Gemini：交給 short_video.narrate（快取、每分鐘額度、整支換模型都在那裡）。每句後面補逗號，語調才會分句
    sv.GEMINI_STYLE = V6_STYLE
    pseudo = {'voice': script.get('voice', sv.GEMINI_VOICE), 'slot': script.get('slot', ''), 'scenes': [{'lines': [scene_text(b['lines'])]} for b in scenes]}
    wavs, model = sv.narrate(pseudo, out)
    if script.get('solo'):  # 傍晚獨立短片：其中 3 支（每天換時段，clips.py full_order）換成完整版語音；say＝同一段旁白、標點照要念的輕重寫
        import clips
        wavs = sv.full_voice([b.get('say') or scene_text(b['lines']) for b in scenes], clips.full_order(script), wavs, pseudo['voice'], out)
    return wavs, model


# 最後跳一張「追蹤 早上五分鐘」的卡（使用者 2026-12-30：早晨日報的動畫要「另外跳一張卡更好」，早上五分鐘也做），沒有旁白、不用語音額度。
# 獨立短片從 12/30 傍晚那批、完整版從 12/31 起；要退回原本的結尾，把日期改成 9999-12-31。卡片畫在 player.html 的 #follow
FOLLOW_FROM = {'b': '2026-12-30', '': '2026-12-31'}
FOLLOW_TAIL = 1.8  # 有卡的完整版片尾多留 0.6 秒，卡片才看得完（約 2 秒）；短片的 END_S 本來就是 1.8，長度不變


def follow(script):
    return script.get('lang', 'zh') == 'zh' and script.get('series') != '深度解說' and str(script.get('date', '')) >= FOLLOW_FROM.get(script.get('slot') or '', '9999')


def main(script_path, out_dir):
    script = json.loads(Path(script_path).read_text(encoding='utf-8'))
    scenes = script.get('scenes') or script['beats']
    out = Path(out_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    wav_list, model = narrate(script, out)
    hook = script.get('hook') or 'cover'
    timing = assemble(scenes, wav_list, out, LEAD.get(hook, LEAD_IN), FOLLOW_TAIL if follow(script) else TAIL, 'voice')
    if follow(script):
        timing['follow_at'] = timing['beats'][-1]['lines'][-1]['e'] + 0.4
    timing.update(model=model, hook=hook, wavs=[Path(w).name for w in wav_list])  # wavs：短版（clips.py）直接拿每場的旁白，不用再念
    (out / 'timing.json').write_text(json.dumps(timing, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'旁白 {timing["total"]:.1f} 秒，{sum(len(b["lines"]) for b in timing["beats"])} 句（{model}，開頭 {hook}）')
    return timing['total'], model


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
    return dict(total=total, beats=beats)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('用法：python3 tool/explainer/voice.py 稿子.json 輸出資料夾')
    main(sys.argv[1], sys.argv[2])
