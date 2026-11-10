// LINE 卡片（Flex Message）：某一期的「今天要記住的 3 件事」＋「看全文」「下載 PDF」。
// 兩個地方共用：tool/send_mail.js（每天推送）、functions/line/webhook.js（加好友時先送最新一期）。
// 配色和信件相同（FT 風格：暖灰黑字、鮭魚粉框、酒紅按鈕）。
export const SITE = 'https://fiveminute-5hu.pages.dev';
const C = { ink: '#33302E', sub: '#66605C', red: '#990F3D', box: '#FFF1E5' };
const WD = '日一二三四五六';

// issue：{ date: 'YYYY-MM-DD', subject, takeaways: ['…', '…', '…'] }
export function lineCard(issue) {
  const d = issue.date;
  const wd = WD[new Date(d + 'T12:00:00+08:00').getUTCDay()];
  const page = SITE + '/issues/' + d + '/';
  const txt = (text, o) => Object.assign({ type: 'text', text: String(text), wrap: true, color: C.ink, size: 'sm' }, o || {});
  const items = (issue.takeaways || []).map(t => String(t).replace(/\s*https?:\/\/\S+/g, '').trim()).filter(Boolean).slice(0, 3);
  return {
    type: 'flex',
    altText: String(issue.subject || '早上五分鐘').replace(/^📬\s*/, ''),
    contents: {
      type: 'bubble', size: 'mega',
      header: { type: 'box', layout: 'horizontal', paddingBottom: '8px', contents: [
        txt('早上五分鐘', { weight: 'bold', size: 'md', flex: 0 }),
        txt(Number(d.slice(5, 7)) + ' 月 ' + Number(d.slice(8, 10)) + ' 日・週' + wd, { size: 'xs', color: C.sub, align: 'end', gravity: 'center' }),
      ] },
      body: { type: 'box', layout: 'vertical', spacing: 'md', backgroundColor: C.box, paddingAll: '14px', contents:
        [txt('今天要記住的 3 件事', { weight: 'bold', size: 'xs', color: C.sub })]
          .concat(items.map((t, i) => ({ type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
            txt(String(i + 1), { weight: 'bold', flex: 0 }), txt(t) ] }))) },
      footer: { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
        { type: 'button', style: 'primary', color: C.red, height: 'sm', action: { type: 'uri', label: '看全文', uri: page } },
        { type: 'button', style: 'secondary', height: 'sm', action: { type: 'uri', label: '下載 PDF', uri: page + 'fiveminute-' + d + '.pdf' } },
      ] },
    },
  };
}
