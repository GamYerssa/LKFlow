export default async function handler(req, res) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  const apiKey = process.env.VITE_FIREBASE_API_KEY;

  if (!token || !projectId || !apiKey) {
    return res.status(200).json({ ok: false, reason: 'Missing env vars' });
  }

  try {
    const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

    const [tasksRes, subjRes, membersRes, progRes] = await Promise.all([
      fetch(`${base}/tasks?pageSize=500&key=${apiKey}`),
      fetch(`${base}/subjects?pageSize=300&key=${apiKey}`),
      fetch(`${base}/members?pageSize=300&key=${apiKey}`),
      fetch(`${base}/progress?pageSize=300&key=${apiKey}`)
    ]);

    const [tasksJson, subjJson, membersJson, progJson] = await Promise.all([
      tasksRes.json(),
      subjRes.json(),
      membersRes.json(),
      progRes.json()
    ]);

    const subjectNames = {};
    (subjJson.documents || []).forEach((d) => {
      const id = d.name.split('/').pop();
      subjectNames[id] = d.fields?.name?.stringValue || 'Дисципліна';
    });

    const progressByUser = {};
    (progJson.documents || []).forEach((d) => {
      const uid = d.name.split('/').pop();
      progressByUser[uid] = d.fields?.tasks?.mapValue?.fields || {};
    });

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const upcomingTasks = (tasksJson.documents || [])
      .map((d) => {
        const f = d.fields || {};
        return {
          id: d.name.split('/').pop(),
          group: f.group?.stringValue || 'lk52',
          subjectId: f.subjectId?.stringValue || '',
          type: f.type?.stringValue || 'lab',
          title: f.title?.stringValue || '',
          deadline: f.deadline?.stringValue || '',
          isElective: f.isElective?.booleanValue || false,
          electiveSlotId: f.electiveSlotId?.stringValue || '',
          ownerId: f.ownerId?.stringValue || ''
        };
      })
      .filter((t) => {
        if (t.type === 'lecture' || !t.deadline) return false;
        const dl = new Date(t.deadline);
        dl.setUTCHours(0, 0, 0, 0);
        const diffDays = Math.round((dl - today) / (1000 * 60 * 60 * 24));
        return diffDays === 7;
      });

    let remindedCount = 0;

    for (const d of membersJson.documents || []) {
      const uid = d.name.split('/').pop();
      const f = d.fields || {};
      const mGroup = f.group?.stringValue || 'lk52';
      const botStarted = f.botStarted?.booleanValue || false;
      const chatId = f.chatId?.stringValue || uid;

      if (!botStarted || !chatId || uid.startsWith('pre-') || uid === 'local-admin') {
        continue;
      }

      const userTasksMap = progressByUser[uid] || {};
      const userElectives = f.electives?.mapValue?.fields || {};

      for (const task of upcomingTasks) {
        if (task.group !== mGroup) continue;
        if (task.isElective) {
          if (task.ownerId && task.ownerId !== uid) continue;
          if (!task.ownerId && task.electiveSlotId && !userElectives[task.electiveSlotId]) continue;
        }

        const taskState = userTasksMap[task.id]?.mapValue?.fields || {};
        const isDone = taskState.done?.booleanValue || false;
        const alreadyReminded = taskState.reminded7d?.booleanValue || false;

        if (isDone || alreadyReminded) continue;

        const subjTitle = task.isElective
          ? userElectives[task.electiveSlotId]?.mapValue?.fields?.name?.stringValue || 'Вибіркова дисципліна'
          : subjectNames[task.subjectId] || 'Дисципліна';

        const text =
          `⏳ <b>Нагадування: до дедлайну 7 днів!</b>\n` +
          `Предмет: <b>${subjTitle}</b>\n` +
          `Завдання: ${task.title}\n` +
          `Дата здачі: <b>${new Date(task.deadline).toLocaleDateString('uk-UA')}</b>`;

        const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML'
          })
        });

        if (tgRes.ok) {
          remindedCount++;
          const updatedFields = {
            ...taskState,
            reminded7d: { booleanValue: true }
          };
          const newTasksFields = {
            ...userTasksMap,
            [task.id]: { mapValue: { fields: updatedFields } }
          };

          await fetch(
            `${base}/progress/${uid}?updateMask.fieldPaths=tasks&key=${apiKey}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                fields: {
                  tasks: { mapValue: { fields: newTasksFields } }
                }
              })
            }
          ).catch(() => {});
        }
      }
    }

    return res.status(200).json({ ok: true, remindedCount });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
