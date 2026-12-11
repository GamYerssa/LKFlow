export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(200).json({ ok: true });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  const apiKey = process.env.VITE_FIREBASE_API_KEY;
  const webAppUrl = process.env.WEBAPP_URL;

  try {
    const update = req.body;
    const msg = update?.message;
    if (!msg || !msg.from) {
      return res.status(200).json({ ok: true });
    }

    const chatId = String(msg.chat.id);
    const userId = String(msg.from.id);
    const firstName = msg.from.first_name || 'Студент';
    const lastName = msg.from.last_name || '';
    const username = (msg.from.username || '').toLowerCase();
    const fullName = `${firstName} ${lastName}`.trim();

    if (projectId && apiKey) {
      const docUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/members/${userId}?updateMask.fieldPaths=botStarted&updateMask.fieldPaths=chatId&updateMask.fieldPaths=name&updateMask.fieldPaths=username&key=${apiKey}`;
      await fetch(docUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            botStarted: { booleanValue: true },
            chatId: { stringValue: chatId },
            name: { stringValue: fullName },
            username: { stringValue: username }
          }
        })
      }).catch(() => {});
    }

    if (token) {
      const replyMarkup = webAppUrl
        ? {
            inline_keyboard: [
              [{ text: 'Відкрити LKFlow', web_app: { url: webAppUrl } }]
            ]
          }
        : undefined;

      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `Привіт, ${firstName}! Сповіщення про нові завдання та дедлайни за 7 днів увімкнено.\n\nНатисни кнопку нижче, щоб відкрити LKFlow:`,
          reply_markup: replyMarkup
        })
      }).catch(() => {});
    }

    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(200).json({ ok: true, error: e.message });
  }
}
