# -*- coding: utf-8 -*-
import json, re, sys, io
import numpy as np, pandas as pd
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
d = json.load(io.open(sys.argv[1], encoding='utf-8'))
rows = []
for ch in d:
    if ch['count'] < 20 or not ch['median']:
        continue
    for s in ch['shorts']:
        if not s['views']:
            continue
        rows.append(dict(ch=ch['name'], kind=ch['kind'], title=s['title'], views=s['views'], ratio=s['views'] / ch['median']))
df = pd.DataFrame(rows)
df['lr'] = np.log2(df.ratio)
T = df.title
F = {
 'num_any': T.str.contains(r'\d'),
 'num_big': T.str.contains(r'\d[\d,.]*\s*(?:萬|億|兆|%|倍|元|美元|點)'),
 'question': T.str.contains(r'[？?]|嗎|會不會|怎麼|為什麼|為何|誰|哪|是否|能不能|還能'),
 'exclaim': T.str.contains(r'[！!]'),
 'taiwan': T.str.contains(r'台灣|台股|台積電|新台幣|台幣|勞保|健保|國人|台灣人|我國|全台'),
 'you': T.str.contains(r'你|您'),
 'money_personal': T.str.contains(r'薪水|退休|存款|房貸|存股|股息|配息|月領|領多少|賺|虧|省|荷包|養老|保險|稅'),
 'person': T.str.contains(r'黃仁勳|川普|馬斯克|巴菲特|習近平|魏哲家|賴清德|鮑爾|蘇姿丰|奧特曼|祖克柏|郭台銘'),
 'shock': T.str.contains(r'崩|暴|狂|慘|驚|竟|爆|恐|警告|危機|完了|噴|飆|血洗|大屠殺|震撼|嚇|史上|首次|創新高|新低'),
 'negative': T.str.contains(r'跌|崩|虧|危機|裁員|慘|倒閉|衰退|泡沫|賣壓|下修|失業'),
 'contrast': T.str.contains(r'卻|竟|反而|但|不是.*而是|vs|VS|比|超越|打敗|輸給'),
 'china': T.str.contains(r'中國|大陸|北京|陸股|人民幣'),
 'us_trump': T.str.contains(r'川普|關稅|美國|白宮|聯準會|Fed'),
 'ai_chip': T.str.contains(r'AI|輝達|NVIDIA|晶片|半導體|台積電|伺服器|GPU', case=False),
 'oil_energy': T.str.contains(r'油價|石油|電價|能源|核電|天然氣'),
 'housing': T.str.contains(r'房價|房市|房貸|買房|租金|打房'),
 'etf_div': T.str.contains(r'ETF|00\d{2,3}|高股息|配息|存股', case=False),
 'hashtag': T.str.contains(r'#'),
 'action': T.str.contains(r'停損|加碼|抄底|買點|怎麼買|這樣買|該不該|能買|進場|出場|賣掉|買進|布局|存什麼|選股|撿便宜|甜甜價|買爆'),
 'forecast': T.str.contains(r'目標價|上看|明年|高點|挑戰|預測|會到|喊|看多|看空|20\d\d年'),
 'expert': T.str.contains(r'闕又上|杜金龍|游庭皓|蕭碧燕|張錫|謝金河|阮慕驊|鄭廳宜|夏韻芬|蔡明彰|蕭光哲|分析師|教母|專家|老師|ft\.|｜[^｜#]{2,4}｜', case=False),
 'politics': T.str.contains(r'國民黨|民進黨|藍|綠|選舉|大選|市長|立委|賴清德|鄭麗文|柯文哲|2028|罷免'),
 'named_stock': T.str.contains(r'\b\d{4}\b|鴻海|聯發科|廣達|緯創|長榮|中鋼|台塑'),
}
for k, v in F.items():
    df[k] = v.astype(int)
df['len'] = T.str.replace(r'#\S+', '', regex=True).str.len()
df['len_short'] = (df['len'] <= 25).astype(int)
df['top'] = (df.ratio >= 2.5).astype(int)
print('N videos', len(df), 'channels', df.ch.nunique(), 'top(>=2.5x)', df.top.sum())
print()
def summ(sub, label):
    out = []
    base_top = sub.top.mean()
    for k in list(F.keys()) + ['len_short']:
        a = sub[sub[k] == 1]; b = sub[sub[k] == 0]
        if len(a) < 15 or len(b) < 15:
            continue
        # bootstrap CI for difference in median log-ratio
        rng = np.random.default_rng(1)
        diffs = []
        av, bv = a.lr.values, b.lr.values
        for _ in range(600):
            diffs.append(np.median(rng.choice(av, len(av))) - np.median(rng.choice(bv, len(bv))))
        lo, hi = np.percentile(diffs, [5, 95])
        out.append((k, len(a), round(2 ** (np.median(av) - np.median(bv)), 2), round(2 ** lo, 2), round(2 ** hi, 2), round(a.top.mean() * 100, 1), round(b.top.mean() * 100, 1)))
    out.sort(key=lambda r: -r[2])
    print('==', label, 'n=', len(sub), 'top% base', round(base_top * 100, 1))
    print('feature, n_with, median_ratio_with/without, 90%CI, top%_with, top%_without')
    for r in out:
        flag = '*' if (r[3] > 1 or r[4] < 1) else ' '
        print(flag, r)
    print()
summ(df, 'ALL')
summ(df[df.kind.isin(['creator'])], 'CREATORS')
summ(df[df.kind.isin(['news', 'media', 'talkshow'])], 'NEWS/MEDIA/TALK')
# regression with channel fixed effects (lr already channel-normalized)
X = df[list(F.keys()) + ['len_short']].values.astype(float)
X = np.column_stack([np.ones(len(X)), X])
beta, *_ = np.linalg.lstsq(X, df.lr.values, rcond=None)
res = df.lr.values - X @ beta
sigma2 = res @ res / (len(X) - X.shape[1])
se = np.sqrt(np.diag(sigma2 * np.linalg.inv(X.T @ X)))
print('== OLS on log2(ratio), all features together (x = multiplicative effect)')
for name, b, s in sorted(zip(['const'] + list(F.keys()) + ['len_short'], beta, se), key=lambda r: -r[1]):
    print(f'{name:15s} x{2**b:5.2f}  t={b/s:5.1f}')
df.to_csv(sys.argv[2], index=False, encoding='utf-8-sig')
print()
print('== top 40 by ratio')
for r in df.sort_values('ratio', ascending=False).head(40).itertuples():
    print(round(r.ratio, 1), r.views, r.ch, '|', r.title[:70])
