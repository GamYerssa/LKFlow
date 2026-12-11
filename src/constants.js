export const GROUPS = [
  { id: 'lk52', label: 'ЛК-52' },
  { id: 'lk51', label: 'ЛК-51' }
];

export const ROOT_ADMIN_USERNAMES = ['calverique'];
export const BOT_USERNAME = 'LKFlow_bot';

export const DAYS_UA = [
  { id: 1, short: 'Пн', full: 'Понеділок' },
  { id: 2, short: 'Вт', full: 'Вівторок' },
  { id: 3, short: 'Ср', full: 'Середа' },
  { id: 4, short: 'Чт', full: 'Четвер' },
  { id: 5, short: 'Пт', full: "П'ятниця" },
  { id: 6, short: 'Сб', full: 'Субота' }
];

export const getTodayDayId = () => {
  const day = new Date().getDay();
  return day === 0 ? 1 : day;
};

export const calcWeekParity = (startDateStr) => {
  if (!startDateStr) return '1';
  const start = new Date(startDateStr);
  const now = new Date();
  start.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((now - start) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return '1';
  const weekNum = Math.floor(diffDays / 7) + 1;
  return weekNum % 2 === 1 ? '1' : '2';
};

export const getDeadlineBadge = (deadlineStr) => {
  if (!deadlineStr) return null;
  const target = new Date(deadlineStr);
  const now = new Date();
  target.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target - now) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      text: `Прострочено (${Math.abs(diffDays)} дн.)`,
      color: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    };
  }
  if (diffDays === 0) {
    return {
      text: 'Сьогодні',
      color: 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    };
  }
  if (diffDays === 1) {
    return {
      text: 'Завтра',
      color: 'bg-amber-500/15 text-amber-200 border-amber-500/30'
    };
  }
  return {
    text: `Через ${diffDays} дн. (${target.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' })})`,
    color: 'bg-blue-500/10 text-blue-300 border-blue-500/25'
  };
};
