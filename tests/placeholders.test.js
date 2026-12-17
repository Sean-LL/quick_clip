const test = require('node:test');
const assert = require('node:assert/strict');
const { resolve, isoWeek } = require('../src/placeholders.js');
const { SEED_SNIPPETS, WORK_LOG_TEMPLATE } = require('../src/seed.js');

// Local time on purpose: the resolver reads local date parts.
const at = (year, month, day, hour = 14, minute = 5) => new Date(year, month - 1, day, hour, minute);

test('value placeholders resolve from the given moment', () => {
  assert.equal(resolve('{{date}}', at(2026, 12, 17)), '12-17');
  assert.equal(resolve('{{fullDate}}', at(2026, 12, 17)), '2026-12-17');
  assert.equal(resolve('{{year}}-{{month}}-{{day}}', at(2026, 12, 17)), '2026-12-17');
  assert.equal(resolve('{{weekday}}', at(2026, 12, 17)), '周四');
  assert.equal(resolve('{{week}}', at(2026, 12, 17)), '51');
  assert.equal(resolve('{{time}}', at(2026, 12, 17, 9, 5)), '09:05');
});

test('unknown placeholders are kept as written', () => {
  assert.equal(resolve('{{nope}} {{date}}', at(2026, 12, 17)), '{{nope}} 12-17');
});

test('ISO week numbers, including year boundaries', () => {
  const cases = [
    [at(2026, 12, 14), 51],
    [at(2026, 12, 17), 51],
    [at(2026, 1, 1), 1], // Thursday: week 1 of 2026
    [at(2026, 12, 28), 53], // 2026 is a long year
    [at(2027, 1, 1), 53], // Friday: still week 53 of 2026
    [at(2027, 1, 4), 1],
    [at(2024, 12, 30), 1], // Monday: week 1 of 2025 starts in 2024
  ];
  for (const [date, week] of cases) assert.equal(isoWeek(date), week, date.toDateString());
});

test('{{#if}} keeps its block only when the condition holds', () => {
  const template = '{{#if weekday == 周一}}A{{/if}}B';
  assert.equal(resolve(template, at(2026, 12, 14)), 'AB');
  assert.equal(resolve(template, at(2026, 12, 17)), 'B');
  assert.equal(resolve('{{#if weekday != 周一}}A{{/if}}B', at(2026, 12, 14)), 'B');
  assert.equal(resolve('{{#if weekday != 周一}}A{{/if}}B', at(2026, 12, 17)), 'AB');
});

test('{{else}} picks the other branch', () => {
  const template = '{{#if week == 51}}A{{else}}C{{/if}}';
  assert.equal(resolve(template, at(2026, 12, 14)), 'A');
  assert.equal(resolve(template, at(2026, 12, 28)), 'C');
});

test('numeric comparison ignores leading zeros', () => {
  assert.equal(resolve('{{#if day == 1}}yes{{/if}}', at(2026, 12, 1)), 'yes');
  assert.equal(resolve('{{#if day == "01"}}yes{{/if}}', at(2026, 12, 1)), 'yes');
  assert.equal(resolve('{{#if month == 12}}yes{{/if}}', at(2026, 12, 17)), 'yes');
  assert.equal(resolve('{{#if month == 1}}yes{{/if}}', at(2026, 12, 17)), '');
});

test('nested ifs resolve from the inside out', () => {
  const template = '{{#if month == 12}}{{#if day == 14}}X{{/if}}{{/if}}';
  assert.equal(resolve(template, at(2026, 12, 14)), 'X');
  assert.equal(resolve(template, at(2026, 12, 15)), '');
  assert.equal(resolve(template, at(2026, 11, 14)), '');
});

test('malformed ifs are left as written', () => {
  const now = at(2026, 12, 14);
  assert.equal(resolve('{{#if nope == 1}}A{{/if}}', now), '{{#if nope == 1}}A{{/if}}');
  assert.equal(resolve('{{#if weekday}}A{{/if}}', now), '{{#if weekday}}A{{/if}}');
  assert.equal(resolve('{{#if weekday == 周一}}A', now), '{{#if weekday == 周一}}A');
  assert.equal(resolve('{{#if weekday == 周一}}A{{#if nope}}B{{/if}}{{/if}}', now), 'A{{#if nope}}B{{/if}}');
});

test('work-log template on a Monday starts with the week heading', () => {
  assert.equal(resolve(WORK_LOG_TEMPLATE, at(2026, 12, 14)), '#### 第51周\n\n##### 12-14 周一\n\n- [ ]');
});

test('work-log template on other weekdays starts with the day heading', () => {
  assert.equal(resolve(WORK_LOG_TEMPLATE, at(2026, 12, 15)), '##### 12-15 周二\n\n- [ ]');
  assert.equal(resolve(WORK_LOG_TEMPLATE, at(2026, 12, 17)), '##### 12-17 周四\n\n- [ ]');
  assert.equal(resolve(WORK_LOG_TEMPLATE, at(2026, 12, 20)), '##### 12-20 周日\n\n- [ ]');
});

test('seed snippets use known placeholders only', () => {
  const ids = new Set();
  for (const snippet of SEED_SNIPPETS) {
    assert.ok(!ids.has(snippet.id), `duplicate id ${snippet.id}`);
    ids.add(snippet.id);
    assert.equal(resolve(snippet.content, at(2026, 12, 17)).includes('{{'), false, snippet.title);
  }
});
