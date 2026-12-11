export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  const apiKey = process.env.VITE_FIREBASE_API_KEY;

  if (!token || !projectId || !apiKey) {
    return res.status(200).json({ ok: false, reason: 'Missing env vars' });
  }

  try {
    const {
      group = 'lk52',
      subjectName = 'Дисципліна',
      title = 'Нове завдання',
      deadline = '',
      isElective = false,
      electiveSlotId = ''
    } = req.body || {};

    const membersRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/members?pageSize=300&key=${apiKey}`
    );
    const membersData = await membersRes.json();
    const docs = membersData.documents || [];

    let sentCount = 0;

    for (const d of docs) {
      const f = d.fields || {};
      const mGroup = f.group?.stringValue || 'lk52';
      const botStarted = f.botStarted?.booleanValue || false;
      const chatId = f.chatId?.stringValue || d.name.split('/').pop();

      if (mGroup !== group || !botStarted || !chatId || chatId.startsWith('pre-') || chatId === 'local-admin') {
        continue;
      }

      if (isElective && electiveSlotId) {
        const electivesMap = f.electives?.mapValue?.fields || {};
        if (!electivesMap[electiveSlotId]) {
          continue;
        }
      }

      const deadlineText = deadline
        ? `\nДедлайн: <b>${new Date(deadline).toLocaleDateString('uk-UA')}</b>`
        : '';

      const text =
        `📌 <b>Нове завдання (${group.toUpperCase()})</b>\n` +
        `Предмет: <b>${subjectName}</b>\n` +
        `Робота: ${title}${deadlineText}`;

      const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML'
        })
      });

      if (tgRes.ok) sentCount++;
    }

    return res.status(200).json({ ok: true, sentCount });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
