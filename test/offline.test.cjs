// Intentionally isolated. Even on a configured workstation the report receives
// no credentials, no real transports and no access to the host process.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function fixture(fault) {
  const calls = {pages: [], notices: [], deliveries: 0, models: 0, exit: null, logs: []};
  const assets = {
    bitcoin: 'BTC', ethereum: 'ETH', solana: 'SOL', near: 'NEAR', 'internet-computer': 'ICP',
    'curve-dao-token': 'CRV', hive: 'HIVE', 'avalanche-2': 'AVAX', chainlink: 'LINK',
    dogecoin: 'DOGE', floki: 'FLOKI', cardano: 'ADA', binancecoin: 'BNB',
    ripple: 'XRP', 'the-open-network': 'GRAM', polkadot: 'DOT', uniswap: 'UNI'
  };
  const rows = Object.values(assets).map((symbol, i) =>
    '| ' + symbol + ' | $' + (i + 1) + '.00 | $3 | Hold | Test | $4 | Hold | Test |');
  const title = '# 📊 AIXBT Tracker Report';
  const metrics = '| Metric | Figure | Changes | Justification | Implication |';
  const coins = '| Coin | Current Price | 30D Predicted | ST Action | ST Justification | 6M Predicted | LT Action | LT Justification |';
  const report = [title, metrics, '|---|---|---|---|---|',
    '| Sample metric | 55% | 1% | Test | Hold |', '', coins, '|---|---|---|---|---|---|---|---|', ...rows].join('\n');
  const invalid = {
    format: 'private provider detail',
    headings: [title, metrics, coins].join('\n'),
    preamble: report.slice(title.length) + '\n' + title + '\nUnrelated text',
    missing: report.replace(rows[0], ''),
    duplicate: report.replace(rows[1], rows[0]),
    repriced: report.replace('$1.00', '$8.00'),
    placeholder: report.replace('$3', '[AI to predict]'),
    noMetric: report.replace('| Sample metric | 55% | 1% | Test | Hold |', '')
  };
  const fakes = {
    axios: {
      get: async (url, {params}) => {
        if (fault === 'prices') throw Error('private provider detail');
        const ids = params.ids.split(',');
        calls.ids = ids;
        const data = Object.fromEntries(Object.keys(assets).map((id, i) => [id, {usd: i + 1}]));
        if (fault === 'empty') return {data: {}};
        if (fault === 'partial') delete data.ethereum;
        if (fault === 'invalid') data.ripple.usd = 0;
        return {data};
      },
      post: async () => {
        calls.models++;
        if (fault === 'model') throw Error('private provider detail');
        const content = invalid[fault] || report;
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
  assert.ok(calls.ids.includes('ripple') && !calls.ids.includes('xrp'));
  assert.equal(calls.ids.length, 17);
  assert.equal(calls.pages[0].properties.Status.select.name, 'Published');
  assert.match(calls.logs.join('\n'), /completed successfully/);
});

for (const [fault, attempts] of [
  ['prices', 0], ['empty', 0], ['partial', 0], ['invalid', 0],
  ['model', 2], ['format', 2], ['headings', 2], ['missing', 2], ['duplicate', 2],
  ['repriced', 2], ['placeholder', 2], ['noMetric', 2], ['preamble', 2]
]) {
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
