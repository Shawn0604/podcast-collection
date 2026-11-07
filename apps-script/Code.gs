// 早上五分鐘（v7.1 訂閱版）
// - 網頁（部署成網頁應用程式）：訂閱、確認、修改喜好、取消訂閱。畫面在 Page.html。
// - 每天 08:45：從 GitHub 抓 issues/DATE/sections.json，依每位訂閱者勾選的區塊組信，用 Gmail 寄出。
// 指令碼屬性：GITHUB_TOKEN（讀私人 repo）；SHEET_ID、WEB_URL 由程式自己寫入。
// 左側「服務」要加入 Gmail API（GmailApp/MailApp 會把主旨的 emoji 變亂碼）。
const REPO = 'Shawn0604/podcast-collection';
const TZ = 'Asia/Taipei';
// 失敗通知與測試信寄到這裡；setup 也會把它加成全區塊訂閱者。寄件信箱是執行這個專案的帳號。
const ADMIN = 'shawn901011@gmail.com';
const SHEET = '訂閱者';
const COLS = ['email', 'sections', 'token', 'status', 'created', 'updated', 'last_sent'];
// 訂閱者可勾選的區塊；key 與 routine/prompt.txt 第 3 節一致。takeaways 每個人都會收到。
const SECTIONS = [
  { key: 'markets', label: '市場數字', desc: '美股、美債、VIX、油價、台幣與澳幣，附一年前比較' },
  { key: 'macro', label: '總經與央行', desc: 'Fed、RBA、通膨、就業、利率與全球市場大事' },
  { key: 'tw', label: '台股與半導體', desc: '台股、台積電與供應鏈、全球半導體與記憶體' },
  { key: 'ai', label: 'AI 與科技產業', desc: 'AI 公司與模型、雲端與資料中心、大型科技、創投' },
  { key: 'podcasts', label: 'Podcast 精選', desc: 'All-In、Odd Lots、股癌、M觀點等節目的新集數，附建議收聽段落' },
  { key: 'calendar', label: '接下來要看', desc: '未來幾天的重要數據與事件' },
];
const KEYS = SECTIONS.map(s => s.key);
const RETRY_MINUTES = 15;
const MAX_RETRIES = 4;

const props = () => PropertiesService.getScriptProperties();
const owner = () => Session.getEffectiveUser().getEmail();
const today = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const newToken = () => Utilities.getUuid().replace(/-/g, '');
const cleanKeys = keys => KEYS.filter(k => (keys || []).indexOf(k) >= 0);
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ===== 第一次設定：在編輯器選 setup 執行一次 =====
// 建立訂閱者試算表、把自己加成全區塊訂閱者、換掉舊的觸發器。
function setup() {
  let id = props().getProperty('SHEET_ID');
  if (!id) {
    const ss = SpreadsheetApp.create('早上五分鐘 訂閱者');
    ss.getSheets()[0].setName(SHEET).appendRow(COLS);
    id = ss.getId();
    props().setProperty('SHEET_ID', id);
  }
  const me = ADMIN;
  if (!findRow('email', me)) {
    const now = new Date();
    sheet().appendRow([me, KEYS.join(','), newToken(), 'active', now, now, '']);
  }
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('daily').timeBased().atHour(8).nearMinute(45).everyDays(1).inTimezone(TZ).create();
  Logger.log('試算表：https://docs.google.com/spreadsheets/d/' + id + '\n觸發器：每天 08:45（台北）');
}

// ===== 試算表 =====
function sheet() {
  const id = props().getProperty('SHEET_ID');
  if (!id) throw new Error('還沒有訂閱者試算表：請先在函式選單選 setup 執行一次。');
  return SpreadsheetApp.openById(id).getSheetByName(SHEET);
}
function rows() {
  const v = sheet().getDataRange().getValues();
  return v.slice(1).map((r, i) => {
    const o = { row: i + 2 };
    COLS.forEach((c, j) => o[c] = r[j]);
    o.keys = String(o.sections || '').split(',').filter(Boolean);
    return o;
  });
}
function findRow(col, val) {
  if (!val) return null;
  const v = String(val).trim().toLowerCase();
  return rows().find(r => String(r[col]).trim().toLowerCase() === v) || null;
}
function update(r, fields) {
  const s = sheet();
  Object.keys(fields).forEach(k => s.getRange(r.row, COLS.indexOf(k) + 1).setValue(fields[k]));
  s.getRange(r.row, COLS.indexOf('updated') + 1).setValue(new Date());
}

// ===== 網頁 =====
// 信裡的連結（確認訂閱、修改喜好）用 PUBLIC_URL：Cloudflare Pages 的短網址，用 iframe 包著這個網頁應用程式。
// 留空就直接用 Apps Script 的 /exec 網址。
const PUBLIC_URL = 'https://fiveminute-5hu.pages.dev';
function webUrl() { return PUBLIC_URL || props().getProperty('WEB_URL') || ScriptApp.getService().getUrl(); }
function manageUrl(token) { return webUrl() + '?t=' + token; }

function doGet(e) {
  // 第一次從 /exec 打開時記下正式網址，寄信時才連得到
  const url = ScriptApp.getService().getUrl();
  if (url && /\/exec$/.test(url) && props().getProperty('WEB_URL') !== url) props().setProperty('WEB_URL', url);

  const p = e.parameter || {};
  const t = HtmlService.createTemplateFromFile('Page');
  t.sections = SECTIONS;
  t.mode = 'signup';
  t.token = '';
  t.email = '';
  t.keys = KEYS;
  t.status = '';
  const token = p.confirm || p.t;
  if (token) {
    const r = findRow('token', token);
    if (!r) t.mode = 'invalid';
    else {
      if (p.confirm && r.status === 'pending') { update(r, { status: 'active' }); r.status = 'active'; t.mode = 'confirmed'; }
      else t.mode = 'manage';
      t.token = r.token; t.email = r.email; t.keys = r.keys; t.status = r.status;
    }
  }
  t.home = webUrl();
  // 允許被 PUBLIC_URL 的頁面用 iframe 嵌入
  return t.evaluate().setTitle('早上五分鐘｜訂閱').addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// 以下三個由 Page.html 的 google.script.run 呼叫
function subscribe(email, keys) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, msg: 'Email 格式不對。' };
  keys = cleanKeys(keys);
  if (!keys.length) return { ok: false, msg: '請至少勾選一個區塊。' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const r = findRow('email', email);
    if (r && r.status === 'active') {
      // 不透露是否已訂閱，只把管理連結寄到那個信箱
      mail(email, '早上五分鐘：修改喜好的連結', note('你已經訂閱了早上五分鐘。要修改區塊或取消訂閱，請點下面的連結。', '修改喜好', manageUrl(r.token)));
    } else if (r) {
      // 同一個信箱 10 分鐘內不重寄確認信，避免被拿來洗信
      if (r.status === 'pending' && new Date() - new Date(r.updated) < 10 * 60e3) return { ok: true, msg: '確認信已寄出，請到信箱點連結（也看一下垃圾郵件）。' };
      const token = newToken();
      update(r, { sections: keys.join(','), token: token, status: 'pending' });
      mail(email, '請確認訂閱早上五分鐘', note('點下面的按鈕完成訂閱。如果不是你本人申請，忽略這封信即可。', '確認訂閱', webUrl() + '?confirm=' + token));
    } else {
      const token = newToken(), now = new Date();
      sheet().appendRow([email, keys.join(','), token, 'pending', now, now, '']);
      mail(email, '請確認訂閱早上五分鐘', note('點下面的按鈕完成訂閱。如果不是你本人申請，忽略這封信即可。', '確認訂閱', webUrl() + '?confirm=' + token));
    }
  } finally { lock.releaseLock(); }
  return { ok: true, msg: '確認信已寄出，請到信箱點連結（也看一下垃圾郵件）。' };
}

function savePrefs(token, keys) {
  const r = findRow('token', token);
  if (!r) return { ok: false, msg: '連結已失效，請重新訂閱。' };
  keys = cleanKeys(keys);
  if (!keys.length) return { ok: false, msg: '請至少勾選一個區塊；不想收了請按「取消訂閱」。' };
  update(r, { sections: keys.join(','), status: 'active' });
  return { ok: true, msg: '已儲存，下一封就照新的區塊寄。' };
}

function unsubscribe(token) {
  const r = findRow('token', token);
  if (!r) return { ok: false, msg: '連結已失效。' };
  update(r, { status: 'unsubscribed' });
  return { ok: true, msg: '已取消訂閱，不會再寄信給你。想回來的話，在這頁重新勾選並儲存即可。' };
}

// ===== 每天寄信 =====
// 週六休刊（週一到週五日報、週日本週精選），和 routine/prompt.txt 的星期規則一致
function daily() {
  if (Utilities.formatDate(new Date(), TZ, 'u') === '6') return;
  run(today(), true);
}

// 由 run 排的一次性重試
function retry() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'retry').forEach(t => ScriptApp.deleteTrigger(t));
  daily();
}

// 手動測試：在編輯器選 testToMe 執行，把 v7-test 分支上的測試期寄給自己（不改 last_sent）
function testToMe() { sendSampleToMe('test/2026-11-06-v7', 'v7-test'); }

function sendSampleToMe(path, ref) {
  const res = gh(path + '/sections.json', ref);
  const j = res.getResponseCode() === 200 ? JSON.parse(res.getContentText('UTF-8')) : null;
  if (!j) throw new Error('找不到 sections.json');
  const me = findRow('email', ADMIN);
  const keys = me ? me.keys : KEYS;
  const m = assemble(j, keys, manageUrl(me ? me.token : ''));
  send(ADMIN, '[測試] ' + j.subject, m.text, m.html, manageUrl(me ? me.token : ''));
}

function run(d, canRetry) {
  try {
    const res = gh('issues/' + d + '/sections.json');
    if (res.getResponseCode() !== 200) {
      // 雲端排程可能還沒推上來：每 15 分鐘再試，最多 4 次
      const key = 'retries_' + d, n = Number(props().getProperty(key) || 0);
      if (canRetry && res.getResponseCode() === 404 && n < MAX_RETRIES) {
        props().setProperty(key, String(n + 1));
        ScriptApp.newTrigger('retry').timeBased().after(RETRY_MINUTES * 60 * 1000).create();
        return;
      }
      return fail(d, '找不到今天的 sections.json（HTTP ' + res.getResponseCode() + '，已重試 ' + n + ' 次）。雲端排程可能沒有推上 GitHub。今天沒有寄給任何訂閱者。');
    }
    const j = JSON.parse(res.getContentText('UTF-8'));
    if (!j.subject || !j.sections || !j.sections.takeaways) return fail(d, 'sections.json 缺欄位（subject / sections.takeaways）。今天沒有寄給任何訂閱者。');

    const errors = [];
    let sent = 0;
    for (const r of rows()) {
      if (r.status !== 'active' || String(r.last_sent) === d) continue;
      try {
        const url = manageUrl(r.token);
        const m = assemble(j, r.keys, url);
        send(r.email, j.subject, m.text, m.html, url);
        update(r, { last_sent: d });
        sent++;
      } catch (e) {
        errors.push(r.email + '：' + e.message);
        if (/quota|limit|配額/i.test(e.message)) break; // 超過當天寄信上限就停，剩下的不會標 last_sent
      }
    }
    if (errors.length) fail(d, '寄出 ' + sent + ' 封，' + errors.length + ' 封失敗：\n' + errors.join('\n'));
  } catch (e) {
    try { fail(d, '執行錯誤：' + (e && e.stack || e)); }
    catch (e2) { MailApp.sendEmail(ADMIN, '[失敗] 早上五分鐘 ' + d, '執行錯誤：' + e + '\n寄信也失敗：' + e2); }
  }
}

// 依勾選的區塊組信：刊頭 → 3 件事 → 勾選的區塊（固定順序）→ 頁尾
function assemble(j, keys, url) {
  const S = j.sections, T = j.text || {};
  const d = new Date(j.date + 'T00:00:00+08:00');
  const wd = '日一二三四五六'[Number(Utilities.formatDate(d, TZ, 'u')) % 7];
  const picked = SECTIONS.filter(s => keys.indexOf(s.key) >= 0 && S[s.key] && S[s.key].html);
  const title = s => '<div style="font-size:13px;font-weight:700;color:#495057;border-bottom:2px solid #1a2233;padding-bottom:4px;margin-top:24px">' + esc(S[s.key].title || s.label) + '</div>';
  const html = '<div style="max-width:600px;margin:0 auto;font-family:-apple-system,\'PingFang TC\',\'Noto Sans TC\',\'Microsoft JhengHei\',sans-serif;color:#1a2233;font-size:15px;line-height:1.6">'
    + '<div style="font-size:12px;color:#7a869a;letter-spacing:.5px"><b style="color:#d9480f">早上五分鐘</b>　' + j.date.slice(5).replace('-', '/') + '（' + wd + '）</div>'
    + S.takeaways.html
    + picked.map(s => title(s) + S[s.key].html).join('')
    + '<div style="font-size:11px;color:#adb5bd;margin-top:28px;border-top:1px solid #e9ecef;padding-top:8px">資訊整理，不是買賣建議。摘要依各來源內容撰寫，細節以原文為準。<br>你收到這封信是因為訂閱了早上五分鐘。<a href="' + esc(url) + '" style="color:#adb5bd">修改喜好或取消訂閱</a></div>'
    + '</div>';
  const text = ['早上五分鐘 ' + j.date, '', T.takeaways || '']
    .concat(picked.map(s => '\n【' + (S[s.key].title || s.label) + '】\n' + (T[s.key] || '')))
    .concat(['', '修改喜好或取消訂閱：' + url]).join('\n');
  return { html: html, text: text };
}

// 確認信、管理連結信的內文
function note(msg, button, link) {
  return '<div style="font-family:-apple-system,\'PingFang TC\',sans-serif;color:#1a2233;max-width:480px;font-size:15px;line-height:1.6">'
    + '<div style="font-size:12px;color:#d9480f;font-weight:700">早上五分鐘</div><p>' + esc(msg) + '</p>'
    + '<p><a href="' + esc(link) + '" style="display:inline-block;background:#d9480f;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:700">' + esc(button) + '</a></p>'
    + '<p style="font-size:12px;color:#868e96">按鈕打不開就複製這個網址：<br>' + esc(link) + '</p></div>';
}
function mail(to, subject, html) { send(to, subject, html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), html, null); }

// 失敗通知附上查原因的地方：routine 的執行紀錄、GitHub 上當天的資料夾
const ROUTINE_URL = 'https://claude.ai/code/routines/trig_01SWDjN5zW9Jxp8MiEWVJ7sr';
function fail(d, msg) {
  msg += '\n\n查原因：\n- routine 執行紀錄：' + ROUTINE_URL + '\n- GitHub 當天資料夾：https://github.com/' + REPO + '/tree/main/issues/' + d
    + '\n- data snapshot Action：https://github.com/' + REPO + '/actions/workflows/data.yml';
  send(ADMIN, '[失敗] 早上五分鐘 ' + d, msg, null, null);
}

// ===== GitHub 與 Gmail =====
function gh(path, ref) {
  const token = props().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('指令碼屬性裡沒有 GITHUB_TOKEN');
  return UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + '/contents/' + path + (ref ? '?ref=' + ref : ''), {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw' },
    muteHttpExceptions: true,
  });
}

// 用 Gmail API 寄 UTF-8 信，主旨與寄件人名稱用 RFC 2047 編碼；有 unsubUrl 就加 List-Unsubscribe
function send(to, subject, text, html, unsubUrl) {
  const enc = s => '=?UTF-8?B?' + Utilities.base64Encode(s, Utilities.Charset.UTF_8) + '?=';
  const b64 = s => Utilities.base64Encode(s, Utilities.Charset.UTF_8).replace(/.{76}/g, '$&\r\n');
  const alt = 'alt' + Utilities.getUuid();
  const lines = [
    'From: ' + enc('早上五分鐘') + ' <' + owner() + '>',
    'To: ' + to,
    'Subject: ' + enc(subject),
    'MIME-Version: 1.0',
  ];
  if (unsubUrl) lines.push('List-Unsubscribe: <' + unsubUrl + '>');
  lines.push(
    'Content-Type: multipart/alternative; boundary="' + alt + '"',
    '',
    '--' + alt,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(text),
    '--' + alt,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(html || esc(text).replace(/\n/g, '<br>')),
    '--' + alt + '--');
  const raw = Utilities.base64EncodeWebSafe(lines.join('\r\n'), Utilities.Charset.UTF_8);
  Gmail.Users.Messages.send({ raw: raw }, 'me');
}
