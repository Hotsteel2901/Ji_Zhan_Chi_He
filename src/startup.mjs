// A failed module or unavailable GPU must not leave the loading screen hanging.
export function startupMessage(error) {
  const reason = String(error?.message ?? error ?? '');
  if (/WebGL|graphics context/i.test(reason)) {
    return '当前浏览器无法启动 WebGL。请用最新版 Chrome、Edge 或 Safari 打开；如果禁用了图形加速，请启用后重试。';
  }
  if (/import|module|fetch|network/i.test(reason)) {
    return '游戏文件未加载完整。请检查网络后重新加载；若在聊天应用内打开，请改用系统浏览器。';
  }
  return '游戏启动失败。请重新加载页面；如果仍无法进入，请换用支持 WebGL 的浏览器。';
}

export function showStartupError(error, doc, location) {
  console.error('POOLCORE startup failed:', error);
  doc.getElementById('loadingText').textContent = '无法进入游戏';
  const message = doc.getElementById('startupError');
  message.textContent = startupMessage(error);
  message.hidden = false;
  const retry = doc.getElementById('startupRetry');
  retry.addEventListener('click', () => location.reload(), { once: true });
  retry.hidden = false;
}
