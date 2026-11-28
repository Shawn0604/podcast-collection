// Telegram webhook 的驗證碼：由 SEND_API_KEY 算出來（不用另外設 secret）。
// setWebhook 時帶這個值（tool/health_notify.js webhook），Telegram 每次呼叫 functions/telegram/webhook.js 都會放在
// X-Telegram-Bot-Api-Secret-Token 標頭，對不上就拒絕。Cloudflare Function 和 Node 22 都有 crypto.subtle。
export async function tgSecret(sendApiKey) {
  const data = new TextEncoder().encode('telegram-webhook:' + String(sendApiKey || ''));
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 48);
}
