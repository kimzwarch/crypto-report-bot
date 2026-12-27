// Separate browser check. Only local data URLs, no remote pages or tokens.
const assert = require('node:assert/strict');
const test = require('node:test');
const {takeScreenshot} = require('../src/screenshot');

test('sandboxed Chrome captures a delayed report as a PNG', {timeout: 60000}, async () => {
  const page = '<!DOCTYPE html><div class="notion-page-content" id="block">Pending</div>' +
    '<script>setTimeout(() => document.getElementById("block").innerText = ' +
    '"AIXBT Tracker Report\\n| Metric | Figure |", 250)</script>';
  const png = await takeScreenshot('data:text/html;charset=utf-8,' + encodeURIComponent(page));
  assert.ok(Buffer.isBuffer(png));
  assert.ok(png.length > 1024);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});
