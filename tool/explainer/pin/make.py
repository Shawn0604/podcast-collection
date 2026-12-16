# 置頂短片「第一次來？」（2026-12-16 使用者「都做」，FB 追蹤成長清單 4）：約 15 秒，只講追蹤後每天會看到什麼，結尾請人追蹤。
# 取代 2026-12-05 的自我介紹片（tool/explainer/intro，結尾叫人到網站訂閱）。置頂要使用者在 FB 上手動換，程式不發文。
# 用法（在 repo 根目錄）：
#   python3 tool/explainer/pin/make.py                                   → tool/explainer/pin/pin.json
#   python3 tool/explainer/voice.py tool/explainer/pin/pin.json _pin       （Gemini 約 3 次額度，排在每天出片之後跑）
#   node tool/explainer/render.js tool/explainer/pin/pin.json _pin _pin/pin.mp4
# 第 1 場的四個題目是粉專觀看最多的幾支（data/learning/views.json，12/02–12/06：4.8 萬、1.5 萬、1.2 萬、8,533 次），講的是題目，不重報當時的數字
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
j = {"date": "2026-12-16", "lang": "zh", "style": "v6", "hook": "direct", "series": "第一次來", "no_date": True,
     "title": "第一次來？每天 1 分鐘，看懂一件跟錢有關的事",
     "head": "第一次來？", "head_hl": "每天看懂一件事", "cover": ["第一次來？", "早上五分鐘"], "voice_style": "A"}
j['scenes'] = [
 {"type": "beat", "lines": ["新聞那麼多，跟你的錢有關的是哪一件？", "我們每天挑一件，1 分鐘講清楚"],
  "source": "早上五分鐘｜粉專觀看最多的幾支（12/2–12/6）",
  "els": [{"type": "chips", "at": 0, "label": "大家看最多的幾支", "items": ["南韓出口贏台灣？", "10 萬美元保單換台幣", "油價凍漲誰買單", "台股一週跌兩成"]}]},
 {"type": "beat", "lines": ["台股、出口、物價、利率", "早上和傍晚各一支"],
  "source": "早上五分鐘｜每天發片時間",
  "els": [{"type": "checks", "at": 0, "items": [["早上", "今天要知道的一件事", 1], ["傍晚", "台股與全球大事", 2]]}]},
 {"type": "question", "lines": ["不報明牌、不收費", "我是小午，按個追蹤，明天見。"],
  "source": "早上五分鐘",
  "els": [{"type": "note", "at": 0, "label": "我們的原則", "text": "只整理新聞和數字，不報明牌、不收費、不拉群組"}]}]
json.dump(j, open(os.path.join(HERE, 'pin.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok')
