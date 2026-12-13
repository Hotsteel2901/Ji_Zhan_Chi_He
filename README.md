# 激战池核 v5 · 潮汐档案 / POOLCORE: Tidal Archive

离线 WebGL 第一人称虚构游戏。此次更新保留回声、四类碎片共鸣、武器补给、守潮者与逃生玩法，将原本的无尽方格房间替换成一张完整、可学习路线的手工地图。

## 运行

**在线版**：[GitHub Pages](https://hotsteel2901.github.io/Ji_Zhan_Chi_He/)。Pages 从仓库根目录发布；仓库保留锁定的 Three.js 运行文件，不依赖 CDN。更新依赖时请在运行构建后提交 `vendor/three/` 的对应改动。

**Web 包**：解压进入目录，运行 `python3 -m http.server 8000`，浏览器打开 `http://localhost:8000`。不要双击 HTML：浏览器会禁止 `file://` 导入 ES Modules 或载入音频。Web 包已经包含 Three.js 和全部 Ogg 文件，不需要 CDN/network 请求。需支持 WebGL 和 Web Audio 的浏览器；在设备过热或帧率低时，用设置里的「低」。移动设备打开部署到静态主机的同一包，不需要 APK。

**源码**：

```sh
npm ci
npm test
npm run build
cd release
python3 -m http.server 8000
```

需要产物名是 `dist` 时运行 `npm run build -- dist`。项目没有原生 Android 工程或原生安装包。Three.js 0.160.0 的授权文件随 Web 包分发。上游游戏及素材没有单独的授权声明；新加代码、几何与音频均为本次制作，不包含外部采样。不要把上游无授权声明理解为它已获某种许可。

## 路线与操作

- 沿青色门廊进入回声中庭。西翼有暖色折光泵站；东翼有蓝色回流环廊；北端紫色升潮穹顶是最后的信标与守潮者场地。岸边环路、湾底切线和斜向上行可互相接续；主地图固定，世界种子洗牌碎片类型及普通敌人出场随机数。
- **12 枚碎片 → 守潮者 → 穹顶信标**。两座潮汐站是可选支线：近距离长按 **E／校准** 约 1.3 秒，或在范围内释放回声脉冲立即复位。开启后降低对应水流、补给，并让守潮者生命按启用数量变为 87% 或 72%。
- 深水可以直接横切，但有水流和氧气。长按空格／跳跃按钮上浮，下潜用 C 或手机「下潜」。健康的水线不等于角色换气，必须让头部出水。
- 键鼠：WASD、鼠标、Shift 冲刺、Space 跳／上浮、R 换弹、F 回声、E 校准、Tab 日志、Esc 暂停、M 音乐静音、[ ] 手动试听。触屏：左摇杆，空白区域拖动转向，右侧动作钮，顶部日志/暂停。浏览器返回优先退出这次触控对局层到暂停。
- 「复用上次种子」不会恢复生命、弹药或进度；它不是存档。
- 为遵守浏览器自动播放策略，首次有效手势解锁音频。设置中分别调整主音量、配乐、音效和水下闷音。浏览器切后台暂停并不抢回控制。

## 验证与再制作

- `npm test`：运动精度、接触投影、薄面高速、转角、射线、岸线、目标分布与机制。
- `node tools/browser-qa.cjs release qa`：需另外提供 Playwright 和 Chromium；可通过 `PLAYWRIGHT`、`CHROMIUM`、`SUITE`、`PORT` 环境变量设置。验收用 `?debug=1&manual=1` 钩子不会在正常游戏页中出现。
- `node tools/compare-collision.mjs /path/to/baseline`：需要同样的 Three.js 依赖可被基线导入。使用同一输入和几何比较。
- `python3 tools/render-audio.py --wav /your/pcm-output`：Python、NumPy、SciPy、FFmpeg（带 libvorbis）重建 6 段配乐、19 段游戏音效、2 段环境循环。WAV 为 32 kHz/16-bit 双声道；游戏用对应的 Ogg。菜单到探索跨淡，探索/危险相位同步，守潮曲仅在交战范围附近接入，结算使用一次性尾奏。
