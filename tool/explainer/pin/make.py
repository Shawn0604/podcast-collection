# -*- coding: utf-8 -*-
# 置頂說明短片「謝謝你點進來」（2026-12-24 使用者：「重做一個說明影片 同樣用現在字卡的規格」）：約 23 秒，和傍晚獨立短片同一套立體字卡，一張版面講完、中間不換畫面。
# 取代 2026-12-05 發過的自我介紹片（tool/explainer/intro，講「一封信」，FB 58 次觀看）。會看到置頂的是從短影音點進來的人，所以只講：平常講什麼、憑什麼信、怎麼每天看到。
# 語氣：溫和、有禮貌、但要吸引人（使用者 2026-12-24：「第一次來？有點太衝了」）。先道謝、不用問句開頭、用「歡迎」「請放心」，不用命令句。
# 2026-12-24 已在 FB 粉專發成 Reel 並置頂。之後要換在 FB 上手動換，程式不發文。
# 用法（在 repo 根目錄）：
#   GEMINI_MODELS=gemini-3.1-flash-tts-preview python3 tool/explainer/pin/make.py _pin   → _pin/pin.mp4（整段一次念完，只用 1 次語音額度；念過的有快取，重跑不再花）
#   試聲音、看版面：TTS_ENGINE=edge python3 tool/explainer/pin/make.py _pin（這個聲音不可公開發布）
# 額度：不要用 3.8 和 3.8 輕量版（每天早上、傍晚出片用的），備用模型也最多用 3 次，留 7 次給出片當備援
# 觀看次數來自 data/learning/views.json（粉專，2026-12-24 每支量到的最高值：48,110、38,375、32,423），更新時一起改 source 的日期
import json, os, subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent)); sys.path.insert(0, str(HERE.parent.parent))
import short_video as sv  # noqa: E402
import voice  # noqa: E402

# 這支不是在報新聞，語氣另外寫（每天的短片照 voice.py 的 V6_STYLE）
voice.V6_STYLE = '用台灣口音的國語，像在親切招呼第一次見面的客人：溫和、有禮貌、帶著微笑，語速從容不趕，句子之間稍微停一下，說：'

SPEED = 1.12  # 溫和的語氣念出來偏慢（25.6 秒），收快一點、音調不變，不用重念

SCENE = {"type": "beat", "lines": [
    "謝謝你點進來，這裡是早上五分鐘", "新聞很多，我們一件一件說給你聽", "像是南韓出口、台灣載板、美元走勢",
    "每個數字，都會附上資料來源", "不收費，也不報明牌，請放心看", "喜歡的話，歡迎追蹤我們"],
 "source": "資料｜早上五分鐘粉專觀看次數，2026.12.24",
 "els": [
  {"type": "bars", "at": 0, "label": "最多人看的三支（觀看次數）", "items": [
    ["南韓 11 月出口", 48110, "4.8 萬", 0, "hl"], ["景碩砸錢擴產", 38375, "3.8 萬", 2], ["美元 11 年來最強", 32423, "3.2 萬", 2]]},
  {"type": "checks", "at": 3, "items": [["每個數字", "都附資料來源", 3], ["看影片、收日報", "不收費、不報明牌", 4], ["喜歡的話", "歡迎追蹤", 5, "hl"]]}]}
SCRIPT = {"date": "2026-12-24", "no_date": True, "lang": "zh", "style": "v6", "hook": "direct", "solo": True, "polish": True,
          "series": "認識我們", "head": "謝謝你點進來", "head_hl": "每天陪你看懂一件事", "cover": ["謝謝你點進來", "早上五分鐘"],
          "endcard": "每天早上五分鐘，明天見", "scenes": [SCENE]}


def main(out):
    out = Path(out).resolve(); out.mkdir(parents=True, exist_ok=True)
    wavs, model = voice.narrate(SCRIPT, out)
    fast = out / 'voice_fast.wav'
    sv.run([sv.FFMPEG, '-y', '-i', str(wavs[0]), '-af', f'atempo={SPEED}', '-ar', '48000', '-ac', '1', str(fast)])
    wavs = [fast]
    t = voice.assemble(SCRIPT['scenes'], wavs, out, voice.LEAD['direct'], 2.0, 'voice')
    t['endcard_at'] = t['beats'][-1]['lines'][-1]['e'] + 0.4
    (out / 'timing.json').write_text(json.dumps(t, ensure_ascii=False, indent=1), encoding='utf-8')
    (out / 'script.json').write_text(json.dumps(SCRIPT, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'旁白 {t["total"]:.1f} 秒（{model}）')
    if '--no-render' in sys.argv:
        return
    subprocess.run(['node', str(HERE.parent / 'render.js'), str(out / 'script.json'), str(out), str(out / 'pin.mp4')], check=True, env=dict(os.environ, FFMPEG=sv.FFMPEG))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit('用法：python3 tool/explainer/pin/make.py 輸出資料夾 [--no-render]')
    main(sys.argv[1])
