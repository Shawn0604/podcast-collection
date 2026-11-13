// 把圖文選單上傳到 LINE 官方帳號：node tool/line_richmenu.js richmenu.png richmenu-en.png
// 中文選單設成所有人的預設；英文選單（名稱 fiveminute-en-…）由 lib/line_menu.mjs 個別接給英文讀者。
// 圖和可以點的範圍由 tool/line_richmenu.py 產生（richmenu.png／.json；加 en 參數畫英文）。
// 執行：.github/workflows/line-richmenu.yml（改了選單或手動按 Run workflow）。需要 LINE_CHANNEL_ACCESS_TOKEN。
// 會先建新的兩個，再刪掉舊的 fiveminute 選單（英文讀者會先回到中文選單，下次推送或傳訊息時自動接回英文）。
'use strict';
const fs = require('fs');
const path = require('path');

const SITE = 'https://fiveminute-5hu.pages.dev';
const TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const PNG = { zh: process.argv[2] || 'richmenu.png', en: process.argv[3] || '' };
// 每一格按下去做什麼：message = 幫讀者傳出這句話（functions/line/webhook.js 回覆）；uri = 打開網址
const ACTIONS = {
  zh: {
    today: { type: 'message', label: '今日內容', text: '最新' },
    archive: { type: 'uri', label: '往期內容', uri: SITE + '/?archive' },
    share: { type: 'uri', label: '分享給朋友', uri: 'https://line.me/R/share?text=' + encodeURIComponent('我每天早上閱讀「早上五分鐘」，5 分鐘掌握昨晚的市場動態，推薦給你：' + SITE) },
    settings: { type: 'message', label: '我的設定', text: '設定' },
    help: { type: 'message', label: '使用說明', text: '說明' },
  },
  en: {
    today: { type: 'message', label: 'Today', text: 'latest' },
    archive: { type: 'uri', label: 'Past issues', uri: SITE + '/en/issues/' },
    share: { type: 'uri', label: 'Share', uri: 'https://line.me/R/share?text=' + encodeURIComponent('I read FiveMinute Daily every morning: markets, chips and AI from Taipei in five minutes. ' + SITE + '/en/') },
    settings: { type: 'message', label: 'My settings', text: 'settings' },
    help: { type: 'message', label: 'How to use', text: 'help' },
  },
};

async function line(method, url, body, type) {
  const r = await fetch(url, {
    method,
    headers: Object.assign({ Authorization: 'Bearer ' + TOKEN }, body ? { 'Content-Type': type || 'application/json' } : {}),
    body: body && !type ? JSON.stringify(body) : body,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(method + ' ' + url + ' → ' + r.status + ' ' + t);
  return t ? JSON.parse(t) : {};
}

(async () => {
  if (!TOKEN) throw new Error('沒有 LINE_CHANNEL_ACCESS_TOKEN');
  const API = 'https://api.line.me/v2/bot';
  const day = new Date().toISOString().slice(0, 10);
  const keep = [];
  for (const lang of ['zh', 'en']) {
    if (!PNG[lang]) continue;
    const tiles = JSON.parse(fs.readFileSync(PNG[lang].replace(/\.png$/, '.json'), 'utf8'));
    const menu = {
      size: { width: 2500, height: 1686 },
      selected: true, // 打開聊天室時選單預設展開
      name: 'fiveminute-' + lang + '-' + day,
      chatBarText: lang === 'en' ? 'Menu' : '選單',
      areas: Object.keys(ACTIONS[lang]).map(k => ({ bounds: { x: tiles[k][0], y: tiles[k][1], width: tiles[k][2], height: tiles[k][3] }, action: ACTIONS[lang][k] })),
    };
    await line('POST', API + '/richmenu/validate', menu);
    const { richMenuId } = await line('POST', API + '/richmenu', menu);
    await line('POST', 'https://api-data.line.me/v2/bot/richmenu/' + richMenuId + '/content', fs.readFileSync(PNG[lang]), 'image/png');
    if (lang === 'zh') { await line('POST', API + '/user/all/richmenu/' + richMenuId); console.log('中文選單 ' + richMenuId + ' 已設為預設'); }
    else console.log('英文選單 ' + richMenuId + ' 建好了（英文讀者個別接上）');
    keep.push(richMenuId);
  }
  const { richmenus } = await line('GET', API + '/richmenu/list');
  for (const m of richmenus || []) {
    if (keep.indexOf(m.richMenuId) < 0 && String(m.name).startsWith('fiveminute')) {
      await line('DELETE', API + '/richmenu/' + m.richMenuId);
      console.log('刪除舊選單 ' + m.richMenuId);
    }
  }
})().catch(e => { console.error(e.message); process.exit(1); });
