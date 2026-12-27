/* Pure helpers for the journal, quote, important days, challenges and the year heatmap.
   SOPs: architecture/21_important_days.md, 22_challenges.md, 24_journal_quote.md */
(function (root) {
  const pad = (n) => String(n).padStart(2, "0");
  const utc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const isoOf = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const DAY = 86400000;
  const addDays = (iso, n) => isoOf(utc(iso) + n * DAY);
  const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / DAY);
  const dayOfYear = (iso) => diffDays(`${iso.slice(0, 4)}-01-01`, iso);

  /* Short original lines. No attributed quotes, so nothing can be misquoted. */
  const QUOTES = [
    "Small things, done every day, become a life.", "Start where you are. Use what you have.", "One honest hour beats a perfect plan.",
    "Show up first. Feel ready later.", "Do the next small thing.", "Consistency is quiet and it wins.", "Today only needs your attention, not your fear.",
    "Progress is a habit with patience.", "Finish the hard thing before it grows.", "A slow day still counts.", "Make it easy to begin.",
    "You are building a life, one choice at a time.", "Rest is part of the plan.", "Be kind to the person you were yesterday.",
    "Focus is a decision, made again and again.", "Do less, but do it fully.", "What you repeat, you become.", "The first step is the loudest. Take it anyway.",
    "Tidy the corner, then the room.", "Your future self is watching. Give them a gift.", "Good days are made of ordinary hours.", "Keep the promise you made to yourself.",
    "Energy follows action.", "Plan the day, then let it breathe.", "Better a little each day than a lot once.", "Do it badly, then do it better.",
    "Stay with it a little longer.", "Clear the table, clear the mind.", "Choose the version of today you will thank tomorrow.", "A calm start sets the whole day.",
    "Say no to the noise, yes to the work.", "Small wins are still wins.", "Breathe. Then begin.", "Don't wait for motivation. Build momentum.",
    "Make today the easy day for tomorrow.", "Every tick on the list is a vote for who you are.", "Gentle with the pace, firm with the direction.",
    "Keep your streak, or keep your calm, but keep going.", "Nothing is too small to be worth doing well.", "Be present for the hour you are in.",
    "Drink water. Take the walk. Write the line.", "The work is the reward, the result is a bonus.", "Make room for what matters.", "Look how far one steady month goes.",
    "You don't need more time, you need a start.", "Let the plan be simple enough to follow.", "Tired is not the same as done.", "Finish one thing properly.",
    "Today is a fresh page. Write one good line.", "Curiosity beats pressure.", "Slow is smooth, smooth is fast.", "Care about the process and the numbers follow.",
    "Turn the page without tearing it.", "If it matters, give it a time and a place.", "A small yes today, a big yes later.", "Doing it scared still counts.",
    "Be someone your plans can count on.", "Let tonight's rest pay for tomorrow's effort.", "Notice what went well before you fix what didn't.", "Build the habit, and the habit builds you.",
    "Ask: what is the one thing that makes the rest easier?", "The best time to start was earlier. The second best is now.", "Keep it light, keep it going.", "Little by little is a real speed.",
    "Look after your energy and your energy looks after your goals.", "Close the day with one line of gratitude.", "There is no wrong size for a first step.", "Today I choose steady.",
    "The list is a guide, not a judge.", "Remember why you began.", "You are allowed to start again, any day.", "Protect the morning, and the day follows.",
    "Make the ordinary days count.", "Enough is a powerful word.", "Aim for better, not perfect.", "Joy is also a goal.", "Do the thing you've been circling.",
    "Your pace is your own.", "End strong, even if you started slow.", "Be here. Be kind. Be at it.", "Plant something today.", "A tidy habit, a tidy mind.",
  ];
  const quoteFor = (iso, shift = 0) => QUOTES[(((dayOfYear(iso) + shift) % QUOTES.length) + QUOTES.length) % QUOTES.length];

  const hasLine = (v) => !!(v && typeof v.one_line === "string" && v.one_line.trim());
  function daysWritten(days, year) {
    return Object.entries(days || {}).filter(([d, v]) => d.startsWith(`${year}-`) && hasLine(v)).length;
  }
  function monthCounts(days, year) {
    const out = Array(12).fill(0);
    Object.entries(days || {}).forEach(([d, v]) => { if (d.startsWith(`${year}-`) && hasLine(v)) out[Number(d.slice(5, 7)) - 1]++; });
    return out;
  }

  /* An event matches a date: yearly events by MM-DD, one-off events by the full date. */
  const matches = (e, iso) => (e.dates || []).some((d) => (e.yearly ? d === iso.slice(5) : d === iso));
  const eventsOn = (events, iso) => (events || []).filter((e) => matches(e, iso));
  /* Occurrences from `fromIso - back` days up to `horizon` days ahead, soonest first. */
  function upcoming(events, fromIso, horizon = 90, back = 2) {
    const lo = addDays(fromIso, -back), hi = addDays(fromIso, horizon), out = [];
    const y0 = Number(lo.slice(0, 4)), y1 = Number(hi.slice(0, 4));
    (events || []).forEach((e) => (e.dates || []).forEach((d) => {
      const cands = e.yearly ? Array.from({ length: y1 - y0 + 1 }, (_, i) => `${y0 + i}-${d}`) : [d];
      cands.forEach((iso) => {
        if (iso.slice(5) === "02-29" && !Number.isFinite(utc(iso))) return;
        if (isoOf(utc(iso)) !== iso) return;                       // 02-29 in a non-leap year does not exist
        if (iso >= lo && iso <= hi) out.push({ event: e, date: iso, inDays: diffDays(fromIso, iso) });
      });
    }));
    return out.sort((a, b) => a.inDays - b.inDays || a.event.title.localeCompare(b.event.title));
  }

  function challengeStats(ch, todayIso) {
    const ticks = new Set(ch.done_dates || []);
    const done = ticks.size, total = ch.days;
    let streak = 0, d = ticks.has(todayIso) ? todayIso : addDays(todayIso, -1);
    while (ticks.has(d)) { streak++; d = addDays(d, -1); }
    return { done, total, left: Math.max(0, total - done), pct: Math.min(100, Math.round((done / total) * 100)), finished: done >= total, doneToday: ticks.has(todayIso), streak };
  }

  /* What was done on a day: habits ticked plus tasks completed. */
  function activity(data, iso) {
    const month = (data.months || []).find((m) => m.id === iso.slice(0, 7));
    if (!month) return 0;
    const idx = Number(iso.slice(8, 10)) - 1;
    const habits = (month.habits || []).filter((h) => (h.days || [])[idx] === 1).length;
    const tasks = ((month.tasks_by_date || {})[iso] || []).filter((t) => t.done).length;
    return habits + tasks;
  }
  const level = (count, max) => (count <= 0 || max <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((count / max) * 4))));
  /* Monday-first weeks for the heatmap: [{iso, col, row}] for every day of the year. */
  function yearCells(year) {
    const out = [], first = `${year}-01-01`;
    const lead = (new Date(utc(first)).getUTCDay() + 6) % 7;        // Monday = 0
    const total = dayOfYear(`${year}-12-31`) + 1;
    for (let i = 0; i < total; i++) out.push({ iso: addDays(first, i), col: Math.floor((i + lead) / 7), row: (i + lead) % 7 });
    return out;
  }

  const api = { QUOTES, quoteFor, daysWritten, monthCounts, eventsOn, upcoming, challengeStats, activity, level, yearCells, addDays, diffDays, dayOfYear };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ExtrasLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
