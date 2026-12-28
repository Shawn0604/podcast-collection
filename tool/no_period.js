// 中文句尾不放句號（使用者 2026-12-19：「不管是影片還是日報，任何一切，最後面都不要句號；英文可以有句點，但中文每段都有句號很明顯就是 AI」）
// 每一段、每一行、每一格最後的「。」拿掉；段落中間的「。」改成「，」（使用者同一天：「連中間的句號也不要，改成逗號」）。英文的「.」不動。
// 寫稿規則（routine/prompt.txt）已經要求不寫句尾句號，這裡是發出去前的最後一道：信件、網頁、PDF、LINE、Telegram、FB、YouTube 都會經過
'use strict';

// 句號後面可以跟著的收尾符號（引號、括號），再來是行尾
const TAIL = '[」』）)\\]]*';
const TEXT_RE = new RegExp('。(' + TAIL + ')(?=[ \\t\\u3000]*(?:\\r?\\n|$))', 'g');
// HTML：句號後面接著區塊結尾、換行、或行尾的「來源 →」這類小連結
const HTML_RE = new RegExp('。(' + TAIL + ')(?=\\s*(?:</(?:div|p|td|th|li|b|strong|span|h[1-6]|blockquote|figcaption)>|<br\\s*/?>|<a\\s[^>]*>[^<]{0,24}(?:→|↗)[^<]{0,4}</a>|$))', 'g');

const text = s => String(s == null ? '' : s).replace(TEXT_RE, '$1').replace(/。/g, '，');
const tail = s => String(s == null ? '' : s).replace(TEXT_RE, '$1');  // 只拿掉行尾的，中間的留著：供應鏈分析用（使用者 2026-12-28 自己改寫的範本，段落中間有句號）
const html = h => String(h == null ? '' : h).replace(HTML_RE, '$1').replace(/。/g, '，');

module.exports = { text, tail, html };
