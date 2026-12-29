// All weights are whole numbers of half-ounces: 1 oz = 2, 1 lb = 32, 1 st = 448.
const DAY = 864e5;
const day = s => Date.parse(s + 'T00:00:00Z') / DAY;
const iso = n => new Date(n * DAY).toISOString().slice(0, 10);
const units = (st, lb, oz) => st * 448 + lb * 32 + Math.round(oz * 2);
function fmt(u) {
  const v = Math.abs(u), st = Math.floor(v / 448), lb = Math.floor(v % 448 / 32), oz = (v % 32) / 2;
  return [st ? st + ' st' : '', lb ? lb + ' lb' : '', oz || !v || (!st && !lb) ? oz + ' oz' : ''].filter(Boolean).join(' ');
}
function addMonths(s, m) {
  const [y, mo, d] = s.split('-').map(Number);
  const last = new Date(Date.UTC(y, mo - 1 + m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, mo - 1 + m, Math.min(d, last))).toISOString().slice(0, 10);
}
// Starting weight: last reading on or before the start date, else the first after it.
function baseline(readings, goal) {
  const before = readings.filter(r => r.date <= goal.start);
  return before.length ? before[before.length - 1] : readings[0];
}
// Straight-line plan that steps down once per completed week.
function plan(goal, date) {
  const end = addMonths(goal.start, goal.months);
  const total = day(end) - day(goal.start), gone = Math.max(0, day(date) - day(goal.start));
  const weeks = total / 7;
  const loss = gone >= total ? goal.loss : goal.loss * Math.floor(gone / 7) / weeks;
  const basis = goal.basis === 'total' ? goal.loss : Math.max(loss, goal.loss / weeks);
  return { loss, tol: basis * 0.1, end };
}
function assess(readings, goal) {
  const eligible = readings.filter(r => r.date >= goal.start);
  if (!eligible.length) return null;
  const base = baseline(readings, goal), last = eligible[eligible.length - 1];
  const p = plan(goal, last.date), lost = base.w - last.w, behind = p.loss - lost;
  const rag = behind <= 0.001 ? 'g' : behind <= p.tol + 0.001 ? 'a' : 'r';
  return { rag, lost, behind, planned: p.loss, target: base.w - goal.loss, base: base.w, end: p.end, date: last.date };
}
if (typeof module !== 'undefined') module.exports = { day, iso, units, fmt, addMonths, baseline, plan, assess };
