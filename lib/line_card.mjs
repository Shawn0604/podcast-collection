// LINE 卡片（Flex Message）：某一期的「今天要記住的 3 件事」＋「看全文」「下載 PDF」。
// 兩個地方共用：tool/send_mail.js（每天推送）、functions/line/webhook.js（加好友、傳「最新」時）。
// 配色和網站相同：墨綠 #0F3D2E 刊頭和主按鈕、萊姆 #C6F432 只放在墨綠底上、內文區淺綠灰底 #F2F5EF。
// opts.lang 'en'：英文版（FiveMinute Daily），連到 /en/issues/…，issue 要傳英文那期的內容
export const SITE = 'https://fiveminute.today';
const C = { ink: '#0F3D2E', ink2: '#3E5A4F', lime: '#C6F432', bg: '#F2F5EF', line: '#DCE5DF' };
const WD = '日一二三四五六';
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const T = {
  zh: { name: '早上五分鐘', three: '今日重點', follow: n => '你追蹤的 ' + n + ' 個項目有更新，請見全文', mine: '閱讀我的全文', full: '閱讀全文', pdf: '下載 PDF',
    date: d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) + '（' + WD[new Date(d + 'T12:00:00+08:00').getUTCDay()] + '）' },
  en: { name: 'FiveMinute Daily', three: '3 things to know today', follow: n => n + ' of your follows updated, in the full issue', mine: 'My full issue', full: 'Read in full', pdf: 'Download PDF',
    date: d => WD_EN[new Date(d + 'T12:00:00+08:00').getUTCDay()] + ', ' + MON[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8, 10)) },
};

// 一件事拆成「事實」和「所以呢」（和 Email 一樣分兩層）：先找分號，沒有就找第一個句號；拆不開就整句當事實
const tidy = t => t.trim().replace(/。([」』）)]*)$/, '$1').replace(/。/g, '，');  // 句尾不放句號（使用者 2026-12-19）
export function splitFact(t) {
  const m = t.match(/^(.{6,}?)[；;]\s*(.+)$/) || t.match(/^(.{6,}?)。\s*(.{2,})$/) || t.match(/^(.{8,}?(?:[a-z0-9%)’'"”]|[A-Z]{2,}))\.\s+(?=[A-Z])(.+)$/);  // 英文的句點前面要是小寫、數字或 ECB 這類縮寫，避開 U.S.
  return m ? [tidy(m[1]), tidy(m[2])] : [tidy(t), ''];
}

// issue：{ date: 'YYYY-MM-DD', subject, takeaways: ['…', '…', '…'] }
// opts.url：這個人的個人版（和他的 Email 內容一樣）；沒有就連共用版。opts.count：他追的項目有幾項更新
export function lineCard(issue, opts) {
  opts = opts || {};
  const en = opts.lang === 'en', L = T[en ? 'en' : 'zh'];
  const d = issue.date;
  const base = SITE + (en ? '/en' : '') + '/issues/' + d + '/';
  const page = opts.url || base;
  const txt = (text, o) => Object.assign({ type: 'text', text: String(text), wrap: true, color: C.ink, size: 'sm' }, o || {});
  const items = (issue.takeaways || []).map(t => String(t).replace(/\s*https?:\/\/\S+/g, '').replace(/^\d+\.\s*/, '').trim()).filter(Boolean).slice(0, 3).map(splitFact);
  // 編號：墨綠圓點、萊姆數字（萊姆只放在墨綠上）
  const num = i => ({ type: 'box', layout: 'vertical', width: '22px', height: '22px', cornerRadius: '11px', backgroundColor: C.ink,
    justifyContent: 'center', alignItems: 'center', flex: 0, contents: [txt(String(i + 1), { size: 'xs', weight: 'bold', color: C.lime, align: 'center', wrap: false })] });
  return {
    type: 'flex',
    altText: String(issue.subject || L.name).replace(/^📬\s*/, ''),
    contents: {
      type: 'bubble', size: 'mega',
      header: { type: 'box', layout: 'horizontal', backgroundColor: C.ink, paddingAll: '14px', paddingStart: '16px', paddingEnd: '16px', contents: [
        txt(L.name, { weight: 'bold', size: 'md', color: '#FFFFFF', flex: 0 }),
        txt(L.date(d), { size: 'sm', weight: 'bold', color: C.lime, align: 'end', gravity: 'center' }),
      ] },
      body: { type: 'box', layout: 'vertical', spacing: 'lg', backgroundColor: C.bg, paddingAll: '16px', contents:
        [txt(L.three, { weight: 'bold', size: 'xs', color: C.ink2 })]
          .concat(items.map((t, i) => ({ type: 'box', layout: 'horizontal', spacing: 'md', alignItems: 'flex-start', contents: [num(i),
            { type: 'box', layout: 'vertical', spacing: 'xs', contents: [txt(t[0], { size: '15px', weight: 'bold' })].concat(t[1] ? [txt(t[1], { size: '13px', color: C.ink2 })] : []) }] })))
          .concat(opts.count ? [txt(L.follow(opts.count), { size: 'xs', weight: 'bold', color: C.ink2 })] : []) },
      footer: { type: 'box', layout: 'horizontal', spacing: 'sm', backgroundColor: C.bg, paddingAll: '12px', paddingTop: '0px', contents: [
        { type: 'button', style: 'primary', color: C.ink, height: 'sm', action: { type: 'uri', label: opts.url ? L.mine : L.full, uri: page } },
        { type: 'button', style: 'secondary', color: C.line, height: 'sm', action: { type: 'uri', label: L.pdf, uri: base + 'fiveminute-' + d + (en ? '-en' : '') + '.pdf' } },
      ] },
    },
  };
}
