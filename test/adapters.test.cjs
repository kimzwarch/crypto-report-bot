// Exercise the installed SDKs with fake transports. No browser, auth or network.
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const {Client} = require('@notionhq/client');
const {Api, InputFile} = require('node-telegram-bot-api');

function load(file, imports) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
  const module = {exports: {}};
  const env = {TELEGRAM_BOT_TOKEN: '123:fixture', TELEGRAM_CHAT_ID: '42',
    NOTION_TOKEN: 'fixture', NOTION_DATABASE_ID: 'fixture-database'};
  function stub(name) {
    assert.ok(Object.hasOwn(imports, name));
    return imports[name];
  }
  vm.runInNewContext(code, {module, require: stub, process: {env},
    console: {log() {}, error() {}}, Buffer}, {filename: file, timeout: 2000});
  return module.exports;
}

test('Notion SDK keeps the configured database contract without retrying writes', async () => {
  const requests = [];
  class OfflineClient extends Client {
    constructor(options) {
      assert.equal(options.retry.maxRetries, 0);
      super({...options, fetch: async (url, init) => {
        requests.push({url, init});
        return Response.json({id: 'fixture', url: 'https://example.invalid'});
      }});
    }
  }
  const formatter = load('notion-formatter.js', {'@notionhq/client': {Client: OfflineClient}});
  await formatter.createNotionPage('Synthetic note');
  assert.equal(requests.length, 1);
  const {url, init} = requests[0];
  assert.equal(new URL(url).pathname, '/v1/pages');
  assert.equal(init.method, 'POST');
  assert.equal(new Headers(init.headers).get('Notion-Version'), '2022-06-28');
  assert.equal(JSON.parse(init.body).parent.database_id, 'fixture-database');
});

test('Telegram sends one PNG and a distinct notice through the v2 transport', async () => {
  const requests = [];
  class OfflineApi extends Api {
    constructor(token, options) {
      assert.equal(options.maxRetries, 0);
      super(token, {...options, fetch: async (url, init) => {
        const form = await new Response(init.body, {headers: init.headers}).formData();
        requests.push({url, form});
        return Response.json({ok: true, result: {message_id: 1}});
      }});
    }
  }
  const bot = load('telegram-bot.js', {'node-telegram-bot-api': {Api: OfflineApi, InputFile}});
  const png = Buffer.from([137, 80, 78, 71]);
  await bot.sendToTelegram(png, 'test', 'https://example.invalid');
  await bot.sendErrorNotification('Failed at delivery.');
  assert.equal(requests.length, 2);
  assert.match(String(requests[0].url), /\/sendPhoto$/);
  const form = requests[0].form;
  assert.equal(form.get('chat_id'), '42');
  assert.match(form.get('caption'), /test/);
  const photo = form.get('photo');
  assert.equal(photo.type, 'image/png');
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), png);
  assert.match(String(requests[1].url), /\/sendMessage$/);
  assert.match(requests[1].form.get('text'), /Failed at delivery/);
});

for (const ready of [true, false]) {
  test('capture requires visible report content, ready=' + ready, async () => {
    let captures = 0;
    let closed = false;
    let checked = false;
    const page = {
      async setViewport() {}, async goto() {}, async evaluate() {},
      async waitForFunction(predicate, options) {
        assert.ok(options.timeout > 0 && options.timeout <= 30000);
        const document = {querySelectorAll: () => ready
          ? [{innerText: 'AIXBT Tracker Report\n| Metric | Figure |', getBoundingClientRect: () => ({width: 120, height: 60})}]
          : []};
        const match = vm.runInNewContext('(' + predicate.toString() + ')()', {document});
        assert.equal(match, ready);
        checked = true;
        if (!match) throw Error('content unavailable');
      },
      async screenshot() { captures++; return new Uint8Array([1]); }
    };
    const puppeteer = {launch: async () => ({newPage: async () => page, close: async () => { closed = true; }})};
    const capture = load('screenshot.js', {puppeteer});
    const result = capture.takeScreenshot('https://example.invalid');
    if (ready) assert.ok(Buffer.isBuffer(await result));
    else await assert.rejects(result);
    assert.equal(checked, true);
    assert.equal(captures, Number(ready));
    assert.equal(closed, true);
  });
}
