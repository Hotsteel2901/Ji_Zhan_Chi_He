import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startupMessage, showStartupError } from '../src/startup.mjs';

test('startup errors distinguish WebGL, missing modules and other faults', () => {
  assert.match(startupMessage(new Error('Error creating WebGL context.')), /WebGL/);
  assert.match(startupMessage(new TypeError('Failed to fetch dynamically imported module')), /游戏文件未加载完整/);
  assert.match(startupMessage(new Error('unexpected data')), /游戏启动失败/);
});

test('startup failure replaces the spinner status and offers reload', t => {
  const log = t.mock.method(console, 'error', () => {});
  let click, reloaded = false;
  const nodes = {
    loadingText: { textContent: '正在注水……' },
    startupError: { hidden: true },
    startupRetry: { hidden: true, addEventListener(name, event, options) {
      assert.equal(name, 'click');
      assert.equal(options.once, true);
      click = event;
    } },
  };
  showStartupError(new Error('Error creating WebGL context.'), {
    getElementById: (id) => nodes[id],
  }, { reload: () => { reloaded = true; } });
  assert.equal(nodes.loadingText.textContent, '无法进入游戏');
  assert.equal(nodes.startupError.hidden, false);
  assert.equal(nodes.startupRetry.hidden, false);
  assert.equal(log.mock.callCount(), 1);
  click();
  assert.equal(reloaded, true);
});
