// Podcast 收斂：每天從 GitHub 抓當天 PDF，存 Drive 並寄到 Gmail（附件）。
// GITHUB_TOKEN 放在「專案設定 → 指令碼屬性」，不要寫進程式碼。
// 需要在左側「服務」加入 Gmail API（GmailApp/MailApp 會把主旨的 emoji 變亂碼）。
const REPO = 'Shawn0604/podcast-collection';
const FOLDER_ID = '12uhMlol10Gg0YlNbYUhUibKftuNVqhbl';
const TZ = 'Asia/Taipei';

function gh(path) {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('指令碼屬性裡沒有 GITHUB_TOKEN');
  return UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + '/contents/' + path, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw' },
    muteHttpExceptions: true,
  });
}

// 用 Gmail API 寄 UTF-8 信，主旨與寄件人名稱用 RFC 2047 編碼
function send(subject, text, html, blob) {
  const me = Session.getActiveUser().getEmail();
  const enc = s => '=?UTF-8?B?' + Utilities.base64Encode(s, Utilities.Charset.UTF_8) + '?=';
  const b64 = s => Utilities.base64Encode(s, Utilities.Charset.UTF_8).replace(/.{76}/g, '$&\r\n');
  const mix = 'mix' + Utilities.getUuid(), alt = 'alt' + Utilities.getUuid();
  const lines = [
    'From: ' + enc('Podcast 收斂') + ' <' + me + '>',
    'To: ' + me,
    'Subject: ' + enc(subject),
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="' + mix + '"',
    '',
    '--' + mix,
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
    b64(html || text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')),
    '--' + alt + '--',
  ];
  if (blob) {
    lines.push(
      '--' + mix,
      'Content-Type: application/pdf; name="' + enc(blob.getName()) + '"',
      'Content-Disposition: attachment; filename="' + enc(blob.getName()) + '"',
      'Content-Transfer-Encoding: base64',
      '',
      Utilities.base64Encode(blob.getBytes()).replace(/.{76}/g, '$&\r\n'));
  }
  lines.push('--' + mix + '--');
  const raw = Utilities.base64EncodeWebSafe(lines.join('\r\n'), Utilities.Charset.UTF_8);
  Gmail.Users.Messages.send({ raw: raw }, 'me');
}

function fail(d, msg) {
  send('[失敗] Podcast 收斂 ' + d, msg);
}

const RETRY_MINUTES = 15;
const MAX_RETRIES = 4;

// 時間觸發器呼叫這個
function daily() {
  run(Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), true);
}

// 由 daily 排的一次性重試
function retry() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'retry').forEach(t => ScriptApp.deleteTrigger(t));
  daily();
}

// 手動測試用：跑 10/29 的範例
function testSample() {
  run('2026-10-29', false);
}

// 手動測試用：重寄今天的每日信（週日或 weekly/今天 有檔案時也會寄週複習）
function testToday() {
  run(Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), false);
}

function run(d, canRetry) {
  try {
    const pdfRes = gh('issues/' + d + '/podcast.pdf');
    if (pdfRes.getResponseCode() !== 200) {
      // 雲端排程可能還沒推上來：每 15 分鐘再試，最多 4 次
      const props = PropertiesService.getScriptProperties();
      const key = 'retries_' + d;
      const n = Number(props.getProperty(key) || 0);
      if (canRetry && pdfRes.getResponseCode() === 404 && n < MAX_RETRIES) {
        props.setProperty(key, String(n + 1));
        ScriptApp.newTrigger('retry').timeBased().after(RETRY_MINUTES * 60 * 1000).create();
        return;
      }
      fail(d, '找不到今天的 PDF（HTTP ' + pdfRes.getResponseCode() + '，已重試 ' + n + ' 次）。雲端排程可能沒有推上 GitHub。');
      return weekly(d);
    }
    const sumRes = gh('issues/' + d + '/summary.json');
    if (sumRes.getResponseCode() !== 200) {
      return fail(d, '找不到今天的 summary.json（HTTP ' + sumRes.getResponseCode() + '）。');
    }
    const s = JSON.parse(sumRes.getContentText('UTF-8'));
    if (!s.subject || !s.headline || !Array.isArray(s.takeaways)) {
      return fail(d, 'summary.json 缺欄位（subject / headline / takeaways）。');
    }

    const name = 'Podcast收斂_' + d + '.pdf';
    const blob = pdfRes.getBlob().setName(name).setContentType('application/pdf');

    // 存 Drive（同名就先丟垃圾桶，避免重跑時重複）
    const folder = DriveApp.getFolderById(FOLDER_ID);
    const old = folder.getFilesByName(name);
    while (old.hasNext()) old.next().setTrashed(true);
    folder.createFile(blob);

    const m = mail(d, s, 'PODCAST 收斂', '今天帶走');
    send(s.subject, m.text, m.html, blob);
  } catch (e) {
    try { fail(d, '執行錯誤：' + (e && e.stack || e)); }
    catch (e2) { MailApp.sendEmail(Session.getActiveUser().getEmail(), '[失敗] Podcast 收斂 ' + d, '執行錯誤：' + e + '\n寄信也失敗：' + e2); }
  }
  weekly(d);
}

// 信件內文：白底深字、PDF 當附件、沒有外部連結
function mail(d, s, label, lead) {
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const li = s.takeaways.map((t, i) => '<p style="margin:6px 0;font-size:15px;line-height:1.6"><b style="color:#ff7a45">' + (i + 1) + '</b>　' + esc(t) + '</p>').join('');
  const html = '<div style="font-family:-apple-system,\'PingFang TC\',sans-serif;color:#1a2233;max-width:480px">'
    + '<div style="font-size:12px;color:#7a869a"><b style="color:#ff7a45">' + label + '</b>　' + d.slice(5).replace('-', '/') + '</div>'
    + '<div style="font-size:22px;font-weight:900;line-height:1.35;margin:10px 0 16px">' + esc(s.headline) + '</div>'
    + '<div style="font-size:13px;color:#ff7a45;font-weight:700">' + lead + ' ' + s.takeaways.length + ' 件事</div>' + li
    + '<p style="font-size:13px;color:#7a869a;margin-top:16px">完整 PDF 在附件' + (s.pages ? '（' + s.pages + ' 頁）' : '') + '，也已存到 Drive「Podcast 收斂」資料夾。資訊整理，不是買賣建議。</p></div>';
  const text = s.headline + '\n\n' + s.takeaways.map((t, i) => (i + 1) + '. ' + t).join('\n') + '\n\n完整 PDF 在附件。';
  return { html: html, text: text };
}

// 週複習：weekly/DATE/ 有檔案就另外寄一封；週日卻沒有就寄失敗信。錯誤不影響每日信。
function weekly(d) {
  try {
    const res = gh('weekly/' + d + '/podcast.pdf');
    if (res.getResponseCode() === 404) {
      const now = new Date();
      if (Utilities.formatDate(now, TZ, 'u') === '7' && d === Utilities.formatDate(now, TZ, 'yyyy-MM-dd')) {
        fail(d, '今天是週日，但找不到本週複習（weekly/' + d + '/podcast.pdf）。週複習排程可能沒有推上 GitHub。');
      }
      return;
    }
    if (res.getResponseCode() !== 200) return fail(d, '週複習 PDF 抓取失敗（HTTP ' + res.getResponseCode() + '）。');
    const sumRes = gh('weekly/' + d + '/summary.json');
    if (sumRes.getResponseCode() !== 200) return fail(d, '找不到週複習的 summary.json（HTTP ' + sumRes.getResponseCode() + '）。');
    const s = JSON.parse(sumRes.getContentText('UTF-8'));
    if (!s.subject || !s.headline || !Array.isArray(s.takeaways)) return fail(d, '週複習 summary.json 缺欄位。');
    const name = 'Podcast週複習_' + d + '.pdf';
    const blob = res.getBlob().setName(name).setContentType('application/pdf');
    const folder = DriveApp.getFolderById(FOLDER_ID);
    const old = folder.getFilesByName(name);
    while (old.hasNext()) old.next().setTrashed(true);
    folder.createFile(blob);
    const m = mail(d, s, '每週複習', '本週記住');
    send(s.subject, m.text, m.html, blob);
  } catch (e) {
    try { fail(d, '週複習執行錯誤：' + (e && e.stack || e)); } catch (e2) { }
  }
}

// 執行一次即可建立每天 09:30–10:00 的觸發器
function installTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'daily').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('daily').timeBased().atHour(9).nearMinute(30).everyDays(1).inTimezone(TZ).create();
}
