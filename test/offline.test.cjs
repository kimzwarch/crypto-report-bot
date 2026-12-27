// Intentionally isolated. Even on a configured workstation the report receives
// no credentials, no real transports and no access to the host process.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function fixture(fault) {
  const calls = {pages: [], notices: [], deliveries: 0, models: 0, exit: null, logs: []};
  const report = '# 📊 AIXBT Tracker Report\n| Metric | Figure |\n| Coin | Current Price |';
  const fakes = {
    axios: {
      get: async () => {
        if (fault === 'prices') throw Error('private provider detail');
        const data = fault === 'empty' ? {} : {bitcoin: {usd: 1}};
        return {data};
      },
      post: async () => {
        calls.models++;
        if (fault === 'model') throw Error('private provider detail');
        const content = fault === 'format' ? 'private provider detail' : report;
        return {status: 200, data: {choices: [{message: {content}}]}};
      }
    },
    '@notionhq/client': {Client: class {
      pages = {create: async page => {
        if (fault === 'page') throw Error('private provider detail');
        calls.pages.push(page);
        return {id: 'fixture', url: 'https://example.invalid/synthetic'};
      }};
    }},
    './screenshot': {takeScreenshot: async () => {
      if (fault === 'image') throw Error('private provider detail');
      return 'synthetic image placeholder';
    }},
    './telegram-bot': {
      sendToTelegram: async () => {
        calls.deliveries++;
        if (fault === 'delivery') throw Error('private provider detail');
      },
      sendErrorNotification: async message => { calls.notices.push(message); }
    }
  };
  const log = (...args) => calls.logs.push(args.map(String).join(' '));
  function load(name) {
    if (Object.hasOwn(fakes, name)) return fakes[name];
    assert.ok(['./grok-client', './notion-formatter', './main'].includes(name));
    const module = {exports: {}};
    const code = fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8');
    vm.runInNewContext(code, {
      require: load, module, setTimeout: fn => fn(), console: {log, error: log},
      process: {env: {}, exit: code => { calls.exit = code; }}
    }, {filename: name, timeout: 2000});
    return module.exports;
  }
  const createPage = text => load('./notion-formatter').createNotionPage(text);
  return {run: () => load('./main').runDailyReport(), calls, createPage};
}

test('one healthy run creates one page and delivers once', async () => {
  const {run, calls} = fixture();
  await run();
  assert.deepEqual([calls.pages.length, calls.deliveries, calls.notices.length, calls.exit], [1, 1, 0, null]);
  assert.equal(calls.pages[0].properties.Status.select.name, 'Published');
  assert.match(calls.logs.join('\n'), /completed successfully/);
});

for (const [fault, attempts] of [['prices', 0], ['empty', 0], ['model', 2], ['format', 2]]) {
  test(fault + ' failure cannot publish or report success', async () => {
    const {run, calls} = fixture(fault);
    await run();
    assert.equal(calls.models, attempts);
    assert.deepEqual([calls.pages.length, calls.deliveries, calls.notices.length, calls.exit], [0, 0, 1, 1]);
    assert.doesNotMatch([...calls.logs, ...calls.notices].join('\n'), /completed successfully|private provider detail/);
  });
}

for (const [fault, pages, deliveries] of [['page', 0, 0], ['image', 1, 0], ['delivery', 1, 1]]) {
  test(fault + ' failure identifies the interrupted stage without retrying', async () => {
    const {run, calls} = fixture(fault);
    await run();
    assert.deepEqual([calls.pages.length, calls.deliveries, calls.notices.length, calls.exit],
      [pages, deliveries, 1, 1]);
    assert.match(calls.notices[0], new RegExp(fault));
    assert.doesNotMatch([...calls.logs, ...calls.notices].join('\n'), /completed successfully|private provider detail/);
  });
}

for (const raw of ['x'.repeat(2100), 'x'.repeat(1999) + '😀' + 'a'.repeat(2500) + '\n' + 'b'.repeat(2000)]) {
  test('preserve ' + raw.length + ' UTF-16 units without empty or broken blocks', async () => {
    const {createPage, calls} = fixture();
    await createPage(raw);
    const blocks = calls.pages[0].children.filter(b => b.type === 'code')
      .map(b => b.code.rich_text[0].text.content);
    assert.ok(blocks.every(s => s.length && s.length <= 2000 && s.isWellFormed()));
    assert.equal(blocks.join(''), raw);
  });
}

test('reject empty or oversized reports before writing', async () => {
  const {createPage, calls} = fixture();
  for (const text of ['', '   ', 'x'.repeat(2000 * 96 + 1)]) {
    await assert.rejects(createPage(text));
  }
  assert.equal(calls.pages.length, 0);
});
