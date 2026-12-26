// How many days are left until the big days, and until the user's own. No Electron here.
// A record is {id, title, date: 'YYYY-MM-DD'}.

// Every year, so always the next one. Khmer New Year falls on about 13 to 16 April.
const YEARLY = [['🎆 New Year', 1, 1], ['🇰🇭 Khmer New Year', 4, 14], ['🎄 Christmas', 12, 25]] as const;
const MOST = 20;

const midnight = (when) => new Date(when).setHours(0, 0, 0, 0);
const daysBetween = (from, to) => Math.round((midnight(to) - midnight(from)) / 86400000);
const words = (days) => (days === 0 ? 'Today!' : days === 1 ? 'Tomorrow' : `${days} days`);

// Returns the record, or null if the title or date will not do.
function make(title, date, now = Date.now()) {
  const clean = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const day = String(date || '').match(/^(\d{4})-(\d\d)-(\d\d)$/);
  if (!clean || !day) return null;
  const at = new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
  if (at.getDate() !== Number(day[3]) || daysBetween(now, at) < 0) return null;
  return { id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, title: clean, date };
}

// The user's own days that have not passed, and the yearly ones, soonest first.
function upcoming(own, now = Date.now()) {
  const year = new Date(now).getFullYear();
  const yearly = YEARLY.map(([title, month, day]) => {
    let at = new Date(year, month - 1, day);
    if (daysBetween(now, at) < 0) at = new Date(year + 1, month - 1, day);
    return { id: '', title, days: daysBetween(now, at) };
  });
  const mine = own.map((c) => {
    const [y, m, d] = c.date.split('-').map(Number);
    return { id: c.id, title: c.title, days: daysBetween(now, new Date(y, m - 1, d)) };
  }).filter((c) => c.days >= 0);
  return [...mine, ...yearly].sort((a, b) => a.days - b.days).map((c) => ({ ...c, when: words(c.days) }));
}

export { MOST, make, upcoming };
