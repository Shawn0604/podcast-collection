"""短影音 v5 的照片：照 short.json 每一場的 image 關鍵字，到維基共享資源（Wikimedia Commons）找可以自由使用的照片。

使用者 2026-12-01：影片要大改，學晶思 Chip Think「一支講一件事、畫面是那件事的真實照片」。
- 只收公有領域、CC0、CC BY、CC BY-SA（維基共享資源本來就只放自由授權的檔案，這裡再確認一次），記下作者與授權，畫面上標出處
- 不用新聞台影片、新聞網站照片（每天自動抓，被檢舉下架的風險太高）
- 找不到合適的照片：那一場回傳 None，影片改用圖卡（照「一定要發」的原則，不會因為缺圖不發）
- 在 GitHub Actions 跑（雲端排程的 Claude 連不到大部分網站）；本機也可以：python tool/short_images.py issues/日期 輸出資料夾

image 欄位：{"wiki": "United States Capitol", "q": "Jensen Huang", "alt": ["Jensen Huang Computex"], "file": "File:xxx.jpg"}
  依序試：file（直接指定維基共享資源的檔名）→ wiki（英文維基百科條目的主圖，最貼題；主角是公司、建築、地方時優先用）
  → q、alt 搜尋（檔名要包含關鍵字裡的每個英文字，避免搜到不相干的照片，例如搜「Capitol」搜到州議會）
"""
import hashlib
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

API = 'https://commons.wikimedia.org/w/api.php'
WIKI = 'https://en.wikipedia.org/w/api.php'
UA = 'fiveminute-shorts/1.0 (https://fiveminute.today)'  # 維基媒體要求自動程式帶可識別的 User-Agent
LICENSE_OK = re.compile(r'^(cc0|public domain|pd\b.*|cc[ -]by(-sa)?[ -]\d(\.\d)?.*|cc[ -]by(-sa)?)$', re.I)
SKIP_NAME = re.compile(r'logo|map|chart|graph|diagram|icon|flag|seal|coat of arms|signature|\.svg|\.gif|\.tif', re.I)
MIN_W = 1000


def _get(params, api=API):
    url = api + '?' + urllib.parse.urlencode({**params, 'format': 'json', 'formatversion': 2})
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode('utf-8'))


def _strip(html):
    s = re.sub(r'<[^>]+>', '', html or '')
    s = re.sub(r'\s+', ' ', s).strip()
    return s[:48] + '…' if len(s) > 48 else s


def _pick(pages, need=()):
    """搜尋結果照相關度排；只留照片（jpg/png）、夠大、授權合格的；need＝檔名一定要有的字"""
    for p in sorted(pages, key=lambda p: p.get('index', 99)):
        info = (p.get('imageinfo') or [{}])[0]
        title = p.get('title', '')
        if SKIP_NAME.search(title) or info.get('mime') not in ('image/jpeg', 'image/png'):
            continue
        if any(w.lower() not in title.lower() for w in need):
            continue
        if (info.get('width') or 0) < MIN_W:
            continue
        ext = info.get('extmetadata') or {}
        lic = (ext.get('LicenseShortName') or {}).get('value', '')
        if not LICENSE_OK.match(lic.strip()):
            continue
        ratio = info['width'] / max(1, info['height'])
        if not 0.55 <= ratio <= 2.4:
            continue
        return dict(title=title, url=info.get('thumburl') or info['url'], page=info.get('descriptionurl', ''),
                    license=lic, artist=_strip((ext.get('Artist') or {}).get('value', '')) or '維基共享資源',
                    width=info['width'], height=info['height'])
    return None


def search(q, n=20):
    j = _get({'action': 'query', 'generator': 'search', 'gsrsearch': f'{q} filetype:bitmap', 'gsrnamespace': 6, 'gsrlimit': n,
              'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata', 'iiurlwidth': 2000})
    need = [w for w in re.findall(r'[A-Za-z0-9]+', q) if len(w) > 2]
    return _pick((j.get('query') or {}).get('pages', []), need)


def from_wiki(article):
    """英文維基百科條目的主圖（自由授權的那張）"""
    j = _get({'action': 'query', 'titles': article, 'prop': 'pageimages', 'piprop': 'name', 'pilicense': 'free', 'redirects': 1}, WIKI)
    pages = (j.get('query') or {}).get('pages', [])
    name = pages and pages[0].get('pageimage')
    return by_file(name) if name else None


def by_file(name):
    j = _get({'action': 'query', 'titles': name if name.startswith('File:') else 'File:' + name,
              'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata', 'iiurlwidth': 2000})
    return _pick((j.get('query') or {}).get('pages', []))


def credit(hit):
    lic = re.sub(r'^Public domain$', '公有領域', hit['license'], flags=re.I)
    return f"照片：{hit['artist']}／Wikimedia Commons（{lic}）"


def fetch(short, out_dir):
    """回傳 [每一場的 {file, credit, title, page} 或 None]，照片下載到 out_dir，清單寫進 out_dir/images.json"""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    res = []
    for si, sc in enumerate(short['scenes']):
        img = sc.get('image') or {}
        hit = None
        try:
            if img.get('file'):
                hit = by_file(img['file'])
            if not hit and img.get('wiki'):
                hit = from_wiki(img['wiki'])
            for q in [img.get('q')] + list(img.get('alt') or []):
                if hit or not q:
                    continue
                hit = search(q)
        except Exception as e:  # 網路或維基共享資源出錯：那一場用圖卡
            print(f'第 {si + 1} 場找照片出錯：{e}')
        if not hit:
            if img:
                print(f'第 {si + 1} 場找不到合適的照片（{img.get("q")}），改用圖卡')
            res.append(None)
            continue
        key = hashlib.sha1((short.get('date', '') + json.dumps(img, sort_keys=True, ensure_ascii=False) + hit['title']).encode()).hexdigest()[:10]
        f = out_dir / f'img{si}_{key}.jpg'  # 檔名帶日期與關鍵字：雲端沿用前幾天的暫存資料夾時，不會拿到前一天的照片
        if not f.exists():
            req = urllib.request.Request(hit['url'], headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                f.write_bytes(r.read())
        res.append(dict(file=str(f), credit=credit(hit), title=hit['title'], page=hit['page'], license=hit['license']))
        print(f'第 {si + 1} 場：{hit["title"]}（{hit["license"]}）')
    (out_dir / 'images.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
    return res


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('用法：python tool/short_images.py issues/日期 輸出資料夾')
    fetch(json.loads((Path(sys.argv[1]) / 'short.json').read_text(encoding='utf-8')), sys.argv[2])
