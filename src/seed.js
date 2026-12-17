// First-run snippets for quick_clip.
// Loaded as a classic <script> (merges into window.QuickClip) and via require() in the tests.
(function (root) {
  'use strict';

  // The work-log template from Readme.md. Blank lines are part of it. The week heading is only
  // emitted on Mondays, so one snippet covers the whole week.
  const WORK_LOG_TEMPLATE = [
    '{{#if weekday == 周一}}#### 第{{week}}周',
    '',
    '{{/if}}##### {{date}} {{weekday}}',
    '',
    '- [ ]',
  ].join('\n');

  const SEED_SNIPPETS = [
    { id: 'seed-date', title: '今日日期', content: '{{date}}' },
    { id: 'seed-full-date', title: '完整日期', content: '{{fullDate}}' },
    { id: 'seed-time', title: '当前时间', content: '{{time}}' },
    { id: 'seed-work-log', title: '工作日志模板', content: WORK_LOG_TEMPLATE },
  ];

  const api = { SEED_SNIPPETS, WORK_LOG_TEMPLATE };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QuickClip = Object.assign(root.QuickClip || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
