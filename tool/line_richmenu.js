// 把圖文選單上傳到 LINE 官方帳號並設成預設：node tool/line_richmenu.js richmenu.png
// 圖和可以點的範圍由 tool/line_richmenu.py 產生（richmenu.png、richmenu.json）。
// 執行：.github/workflows/line-richmenu.yml（改了選單或手動按 Run workflow）。需要 LINE_CHANNEL_ACCESS_TOKEN。
// 會先刪掉舊的 fiveminute 選單，再建新的。
'use strict';
const fs = require('fs');
const path = require('path');

const SITE = 'https://fiveminute-5hu.pages.dev';
const TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const png = process.argv[2] || 'richmenu.png';
const tiles = JSON.parse(fs.readFileSync(png.replace(/\.png$/, '.json'), 'utf8'));
const SHARE_TEXT = '我每天早上看「早上五分鐘」，5 分鐘看完昨晚的市場，推薦給你：' + SITE;

// 每一格按下去做什麼：message = 幫讀者傳出這句話（functions/line/webhook.js 回覆）；uri = 打開網址
const ACTIONS = {
  today: { type: 'message', label: '今天這期', text: '最新' },
  archive: { type: 'uri', label: '過去各期', uri: SITE + '/?archive' },
  share: { type: 'uri', label: '分享給朋友', uri: 'https://line.me/R/share?text=' + encodeURIComponent(SHARE_TEXT) },
  settings: { type: 'message', label: '我的設定', text: '設定' },
  help: { type: 'message', label: '怎麼用', text: '怎麼用' },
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
  const menu = {
    size: { width: 2500, height: 1686 },
    selected: true, // 打開聊天室時選單預設展開
    name: 'fiveminute-' + new Date().toISOString().slice(0, 10),
    chatBarText: '選單',
    areas: Object.keys(ACTIONS).map(k => ({ bounds: { x: tiles[k][0], y: tiles[k][1], width: tiles[k][2], height: tiles[k][3] }, action: ACTIONS[k] })),
  };
  await line('POST', API + '/richmenu/validate', menu);
  const { richMenuId } = await line('POST', API + '/richmenu', menu);
  await line('POST', 'https://api-data.line.me/v2/bot/richmenu/' + richMenuId + '/content', fs.readFileSync(png), 'image/png');
  await line('POST', API + '/user/all/richmenu/' + richMenuId);
  console.log('新選單 ' + richMenuId + ' 已設為預設');
  const { richmenus } = await line('GET', API + '/richmenu/list');
  for (const m of richmenus || []) {
    if (m.richMenuId !== richMenuId && String(m.name).startsWith('fiveminute')) {
      await line('DELETE', API + '/richmenu/' + m.richMenuId);
      console.log('刪除舊選單 ' + m.richMenuId);
    }
  }
})().catch(e => { console.error(e.message); process.exit(1); });
