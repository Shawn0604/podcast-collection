// Podcast 收斂：每天從 GitHub 抓當天 PDF，存 Drive 並寄到 Gmail（附件）。
// GITHUB_TOKEN 放在「專案設定 → 指令碼屬性」，不要寫進程式碼。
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

function fail(d, msg) {
  GmailApp.sendEmail(Session.getActiveUser().getEmail(), '[失敗] Podcast 收斂 ' + d, msg);
}

// 時間觸發器呼叫這個
function daily() {
  run(Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
}

// 手動測試用：跑 10/29 的範例
function testSample() {
  run('2026-10-29');
}

function run(d) {
  try {
    const pdfRes = gh('issues/' + d + '/podcast.pdf');
    if (pdfRes.getResponseCode() !== 200) {
      return fail(d, '找不到今天的 PDF（HTTP ' + pdfRes.getResponseCode() + '）。雲端排程可能沒有推上 GitHub。');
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

    // 寄信：白底深字、PDF 當附件、沒有外部連結
    const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const li = s.takeaways.map((t, i) => '<p style="margin:6px 0;font-size:15px;line-height:1.6"><b style="color:#ff7a45">' + (i + 1) + '</b>　' + esc(t) + '</p>').join('');
    const html = '<div style="font-family:-apple-system,\'PingFang TC\',sans-serif;color:#1a2233;max-width:480px">'
      + '<div style="font-size:12px;color:#7a869a"><b style="color:#ff7a45">PODCAST 收斂</b>　' + d.slice(5).replace('-', '/') + '</div>'
      + '<div style="font-size:22px;font-weight:900;line-height:1.35;margin:10px 0 16px">' + esc(s.headline) + '</div>'
      + '<div style="font-size:13px;color:#ff7a45;font-weight:700">今天帶走 ' + s.takeaways.length + ' 件事</div>' + li
      + '<p style="font-size:13px;color:#7a869a;margin-top:16px">完整 PDF 在附件' + (s.pages ? '（' + s.pages + ' 頁）' : '') + '，也已存到 Drive「Podcast 收斂」資料夾。資訊整理，不是買賣建議。</p></div>';
    const text = s.headline + '\n\n' + s.takeaways.map((t, i) => (i + 1) + '. ' + t).join('\n') + '\n\n完整 PDF 在附件。';
    GmailApp.sendEmail(Session.getActiveUser().getEmail(), s.subject, text, { htmlBody: html, attachments: [blob], name: 'Podcast 收斂' });
  } catch (e) {
    fail(d, '執行錯誤：' + (e && e.stack || e));
  }
}

// 執行一次即可建立每天 09:30–10:00 的觸發器
function installTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'daily').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('daily').timeBased().atHour(9).nearMinute(30).everyDays(1).inTimezone(TZ).create();
}
