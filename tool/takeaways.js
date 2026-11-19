// 從 sections.json 取出「今日重點」三件事的純文字（Threads、Facebook、Instagram、Telegram、LINE 卡片、社群圖卡共用）
// 標準格式是 text.takeaways 每件一行「1. 事實；說明。 網址」。
// 2026-11-19 routine 寫成「今日重點\n1　…… 來源 → 網址」，舊解析把標題當成第 1 件、第 3 件被擠掉、圖卡沒做成；
// 所以這裡寬鬆解析：只收有編號的行（1. 1、 1) 1＋空白／全形空白），去掉編號、網址、「來源 →／Source →」。
// 檢查（check_digest.js / check_digest_en.js）另外要求標準格式，讓 routine 自己修正。

const NUM = /^\d{1,2}(?:\s*[.．、)）]\s*|[\s　]+)/;

function clean(t) {
  return String(t)
    .replace(/\s*https?:\/\/\S+/g, '')
    .replace(/\s*(來源|Source|Sources)\s*[→>]\s*$/i, '')
    .replace(/\s*[→]\s*$/, '')
    .replace(NUM, '')
    .trim();
}

// text：text.takeaways 字串；title：區塊標題（今日重點／3 things to know today…），同名的行不算一件
function takeawayLines(text, title) {
  const head = String(title || '').trim();
  const lines = String(text || '').split('\n').map(s => s.trim()).filter(Boolean);
  const numbered = lines.filter(l => l !== head && NUM.test(l));
  // 完全沒有編號（很舊的格式）：照舊每行一件，但拿掉標題行
  const pick = numbered.length ? numbered : lines.filter(l => l !== head && !/^(今日重點|本週重點)$/.test(l));
  return pick.map(clean).filter(Boolean).slice(0, 3);
}

function takeawaysOf(j) {
  return takeawayLines(j && j.text && j.text.takeaways, j && j.sections && j.sections.takeaways && j.sections.takeaways.title);
}

// 發文前的把關（send_mail.js）：解析出來的三件事像不像樣。回傳問題描述，沒問題回傳 ''。
// 不像樣就不發公開貼文（Threads、Facebook、Instagram、Telegram），寫進失敗通知，修好後用手動 Action 補發。
const HEADINGS = /^(今日重點|本週重點|\d+ things to know.*|this week'?s \d+ things.*)$/i;
function takeawayProblem(items) {
  items = items || [];
  if (items.length !== 3) return '三件事只解析出 ' + items.length + ' 件';
  for (const t of items) {
    if (HEADINGS.test(t)) return '三件事裡有一件是區塊標題「' + t + '」';
    if (t.length < 8) return '三件事裡有一件太短，可能解析錯了：「' + t + '」';
    if (/https?:\/\/|來源\s*→|Sources?\s*→/i.test(t)) return '三件事裡還留著網址或「來源 →」：「' + t.slice(0, 30) + '…」';
  }
  return '';
}

module.exports = { takeawayLines, takeawaysOf, takeawayProblem, clean };
