// 從 sections.json 取出「今日重點」三件事的純文字（Threads、Facebook、Instagram、Telegram、LINE 卡片、社群圖卡共用）
// 標準格式是 text.takeaways 每件一行「1. 事實；說明。 網址」。
// 2026-11-19 routine 寫成「今日重點\n1　…… 來源 → 網址」，舊解析把標題當成第 1 件、第 3 件被擠掉、圖卡沒做成；
// 所以這裡寬鬆解析：只收有編號的行（1. 1、 1) 1＋空白／全形空白），去掉編號、網址、「來源 →／Source →」。
// 檢查（check_digest.js / check_digest_en.js）另外要求標準格式，讓 routine 自己修正。
//
// 使用者 2026-11-19：「無論如何都要有發文」。所以 takeawaysOf 一定給得出東西，依序：
//   1. text.takeaways 解析出像樣的 3 件
//   2. summary.json 的 takeaways（呼叫的人讀進 j.__tk）像樣的 3 件
//   3. 盡量湊：兩邊挑出看起來正常的句子（最多 3 件）
//   4. 還是沒有：當期標題一句（summary.json 的 headline，讀進 j.__headline；沒有就用 subject）
// takeawaysNote(j) 說明用了哪一層（第 1 層回傳 ''），寄信流程寫進失敗通知，貼文照發。

const NUM = /^\d{1,2}(?:\s*[.．、)）]\s*|[\s　]+)/;
const HEADINGS = /^(今日重點|本週重點|\d+ things to know.*|this week'?s \d+ things.*)$/i;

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
  const pick = numbered.length ? numbered : lines.filter(l => l !== head && !HEADINGS.test(l));
  return pick.map(clean).filter(Boolean).slice(0, 3);
}

// 一件看起來正常嗎（不是標題、不會太短、沒有殘留網址或「來源 →」）
const okItem = t => !HEADINGS.test(t) && t.length >= 8 && !/https?:\/\/|來源\s*→|Sources?\s*→/i.test(t);

// 三件事像不像樣。回傳問題描述，沒問題回傳 ''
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

function pickOf(j) {
  const text = takeawayLines(j && j.text && j.text.takeaways, j && j.sections && j.sections.takeaways && j.sections.takeaways.title);
  const textBad = takeawayProblem(text);
  if (!textBad) return { items: text, note: '' };
  const sum = Array.isArray(j && j.__tk) ? j.__tk.map(clean).filter(Boolean).slice(0, 3) : [];
  if (sum.length && !takeawayProblem(sum)) return { items: sum, note: 'text.takeaways ' + textBad + '，改用 summary.json 的三件事' };
  const some = [];
  for (const t of text.concat(sum)) if (okItem(t) && some.length < 3 && !some.includes(t)) some.push(t);
  if (some.length) return { items: some, note: 'text.takeaways ' + textBad + '，summary.json 也不完整，只放了 ' + some.length + ' 件' };
  const title = String((j && (j.__headline || j.subject)) || '').replace(/^📬\s*/, '').replace(/^(本週精選\s*)?(\d{1,2}\/\d{1,2}|[A-Z][a-z]{2} \d{1,2})\s*[｜|]\s*/, '').trim();
  return { items: title ? [title] : [], note: 'text.takeaways ' + textBad + '，summary.json 也沒有可用的句子，只放當期標題' };
}

function takeawaysOf(j) { return pickOf(j).items; }
function takeawaysNote(j) { return pickOf(j).note; }

// summary.json 讀進 j（__tk、__headline）：takeawaysOf 的備援。dir 是期數資料夾（中文版或 en）
function withSummary(j, dir) {
  try {
    const s = JSON.parse(require('fs').readFileSync(require('path').join(dir, 'summary.json'), 'utf8'));
    if (Array.isArray(s.takeaways)) j.__tk = s.takeaways.map(t => String(t).trim());
    if (s.headline) j.__headline = String(s.headline);
  } catch (e) { /* 沒有 summary.json 就只用 sections.json */ }
  return j;
}

module.exports = { takeawayLines, takeawaysOf, takeawaysNote, takeawayProblem, withSummary, clean };
