// Template resolution for quick_clip: {{token}} values and {{#if}} blocks.
// Loaded as a classic <script> (attaches to window.QuickClip) and via require() in the tests.
(function (root) {
  'use strict';

  const WEEKDAY_SHORT = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' });

  // Value placeholders a template may use; also the left-hand side of an {{#if}} condition.
  const TOKENS = ['date', 'fullDate', 'year', 'month', 'day', 'weekday', 'week', 'time'];

  const pad = (n) => String(n).padStart(2, '0');
  const mondayBased = (d) => (d.getUTCDay() + 6) % 7; // Monday = 0

  // ISO-8601 week number: weeks start on Monday and week 1 is the week holding the year's first Thursday.
  function isoWeek(now) {
    const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    date.setUTCDate(date.getUTCDate() - mondayBased(date) + 3); // this week's Thursday
    const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4)); // Jan 4 is always in week 1
    firstThursday.setUTCDate(firstThursday.getUTCDate() - mondayBased(firstThursday) + 3);
    return 1 + Math.round((date - firstThursday) / 604800000);
  }

  function values(now) {
    return {
      year: String(now.getFullYear()),
      month: pad(now.getMonth() + 1),
      day: pad(now.getDate()),
      date: `${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
      fullDate: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
      weekday: WEEKDAY_SHORT.format(now),
      week: String(isoWeek(now)),
      time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    };
  }

  // Innermost {{#if}} block: its body contains no other {{#if}}, so nesting resolves from the inside out.
  const INNERMOST_IF = /\{\{\s*#if\s+([^{}]+)\}\}((?:(?!\{\{\s*#if)[\s\S])*?)\{\{\s*\/if\s*\}\}/;
  const CONDITION = /^(\w+)\s*(==|!=)\s*([\s\S]+)$/;
  const ELSE = /\{\{\s*else\s*\}\}/;
  const TOKEN = /\{\{\s*(\w+)\s*\}\}/g;
  const isNumeric = (s) => s.trim() !== '' && Number.isFinite(Number(s));

  // Returns true/false for a well-formed condition, or null when it can't be understood.
  function evaluate(condition, vals) {
    const m = CONDITION.exec(condition.trim());
    if (!m || !Object.prototype.hasOwnProperty.call(vals, m[1])) return null;
    let literal = m[3].trim();
    const quoted = /^(['"])([\s\S]*)\1$/.exec(literal);
    if (quoted) literal = quoted[2];
    const left = vals[m[1]];
    const equal = isNumeric(left) && isNumeric(literal) ? Number(left) === Number(literal) : left === literal;
    return m[2] === '==' ? equal : !equal;
  }

  function pickBranch(body, verdict) {
    const m = ELSE.exec(body);
    if (!m) return verdict ? body : '';
    return verdict ? body.slice(0, m.index) : body.slice(m.index + m[0].length);
  }

  function resolveIfs(text, vals) {
    const kept = []; // blocks with a condition we can't read, stashed until the end so outer blocks still match
    let rest = text;
    let m = INNERMOST_IF.exec(rest);
    while (m) {
      const verdict = evaluate(m[1], vals);
      const replacement = verdict === null ? `\u0000${kept.length}\u0000` : pickBranch(m[2], verdict);
      if (verdict === null) kept.push(m[0]);
      rest = rest.slice(0, m.index) + replacement + rest.slice(m.index + m[0].length);
      m = INNERMOST_IF.exec(rest);
    }
    return kept.length ? rest.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]) : rest;
  }

  // Resolves a snippet's content for the given moment. Never trims: blank lines and
  // trailing spaces are part of the template. Unknown tokens stay as written.
  function resolve(template, now = new Date()) {
    const vals = values(now);
    return resolveIfs(template, vals).replace(TOKEN, (match, key) =>
      Object.prototype.hasOwnProperty.call(vals, key) ? vals[key] : match,
    );
  }

  const api = { TOKENS, resolve, values, isoWeek };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QuickClip = Object.assign(root.QuickClip || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
