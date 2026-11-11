// LINE 卡片（Flex Message）：某一期的「今天要記住的 3 件事」＋「看全文」「下載 PDF」。
// 兩個地方共用：tool/send_mail.js（每天推送）、functions/line/webhook.js（加好友、傳「最新」時）。
// 配色和網站相同：墨綠 #0F3D2E 刊頭和主按鈕、萊姆 #C6F432 只放在墨綠底上、內文區淺綠灰底 #F2F5EF。
export const SITE = 'https://fiveminute-5hu.pages.dev';
const C = { ink: '#0F3D2E', ink2: '#3E5A4F', lime: '#C6F432', bg: '#F2F5EF', line: '#DCE5DF' };
const WD = '日一二三四五六';

// issue：{ date: 'YYYY-MM-DD', subject, takeaways: ['…', '…', '…'] }
// opts.url：這個人的個人版（和他的 Email 內容一樣）；沒有就連共用版。opts.count：他追的項目有幾項更新
export function lineCard(issue, opts) {
  opts = opts || {};
  const d = issue.date;
  const wd = WD[new Date(d + 'T12:00:00+08:00').getUTCDay()];
  const base = SITE + '/issues/' + d + '/';
  const page = opts.url || base;
  const txt = (text, o) => Object.assign({ type: 'text', text: String(text), wrap: true, color: C.ink, size: 'sm' }, o || {});
  const items = (issue.takeaways || []).map(t => String(t).replace(/\s*https?:\/\/\S+/g, '').trim()).filter(Boolean).slice(0, 3);
  // 編號：墨綠圓點、萊姆數字（萊姆只放在墨綠上）
  const num = i => ({ type: 'box', layout: 'vertical', width: '22px', height: '22px', cornerRadius: '11px', backgroundColor: C.ink,
    justifyContent: 'center', alignItems: 'center', flex: 0, contents: [txt(String(i + 1), { size: 'xs', weight: 'bold', color: C.lime, align: 'center', wrap: false })] });
  return {
    type: 'flex',
    altText: String(issue.subject || '早上五分鐘').replace(/^📬\s*/, ''),
    contents: {
      type: 'bubble', size: 'mega',
      header: { type: 'box', layout: 'horizontal', backgroundColor: C.ink, paddingAll: '14px', paddingStart: '16px', paddingEnd: '16px', contents: [
        txt('早上五分鐘', { weight: 'bold', size: 'md', color: '#FFFFFF', flex: 0 }),
        txt(Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) + '（' + wd + '）', { size: 'sm', weight: 'bold', color: C.lime, align: 'end', gravity: 'center' }),
      ] },
      body: { type: 'box', layout: 'vertical', spacing: 'md', backgroundColor: C.bg, paddingAll: '16px', contents:
        [txt('今天要記住的 3 件事', { weight: 'bold', size: 'xs', color: C.ink2 })]
          .concat(items.map((t, i) => ({ type: 'box', layout: 'horizontal', spacing: 'md', alignItems: 'flex-start', contents: [num(i), txt(t)] })))
          .concat(opts.count ? [txt('你追的 ' + opts.count + ' 項有更新，在全文裡', { size: 'xs', weight: 'bold', color: C.ink2 })] : []) },
      footer: { type: 'box', layout: 'horizontal', spacing: 'sm', backgroundColor: C.bg, paddingAll: '12px', paddingTop: '0px', contents: [
        { type: 'button', style: 'primary', color: C.ink, height: 'sm', action: { type: 'uri', label: opts.url ? '看我的全文' : '看全文', uri: page } },
        { type: 'button', style: 'secondary', color: C.line, height: 'sm', action: { type: 'uri', label: '下載 PDF', uri: base + 'fiveminute-' + d + '.pdf' } },
      ] },
    },
  };
}
