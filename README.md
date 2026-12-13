# 激战池核 v6 · 池核回响 / POOLCORE: Living Archive

离线 WebGL 第一人称虚构游戏。保留 v5 的建模、水体、贴墙滑行、移动控制和原声；旧四区现在只是枢纽。西翼听潮/沉镜、东翼虹吸/高差和北侧压力廊/池核总腔把它接成十区。

## 直接玩 / 源码

- **GitHub Pages 根目录**：index.html、vendor/、assets/ 同目录，不需要 npm、CDN 或联网加载额外依赖。也保留了无 WebGL/模块失败时的启动提示。发布需另行确认。
- **Web ZIP**：解压进入包内目录，运行 `python3 -m http.server 8000`，打开 `http://localhost:8000`。不要双击 HTML；浏览器可能拦截 file:// 的模块和音频。安卓/iOS 用具备 WebGL 的浏览器打开静态站；项目不是原生 APK。
- **源码**：直接用本地 HTTP 也能跑；开发用 `npm ci && npm test`；`npm run build` 生成 release，如需 dist 运行 `npm run build -- dist`。
- Three.js 0.160.0 的 MIT 文件在 vendor/three/LICENSE。原游戏素材沿用；v5 原声文件及生成脚本保持不变。

## 围绕池核探索

以中庭测绘台为起点。不同方向会遇到不同地貌，路都可往返，接通支路仪表后打开回程闸。初始罗盘、小地图不标碎片。

- **西翼回声**：看暖色拱和悬钟，接通耦合仪后会从更远处听见碎片的定向滴答。
- **东翼虹吸**：高处栈庭与低处井场相连。仪表真实降低为较窄、较深的水面，露出原来无法取的残片。入水留意氧气。
- **北侧压力**：东西两条路线都可走，两个分压台均须接通。远处会先看见发光池核，进总腔时可以看见三路传动的玻璃心室。
- 找全十二枚，并接通信号/水位/压力后，在北侧总控启动池核。三段守潮者可以完全不做两座可选潮汐站，做了则柱子更易校准、逆涌安全范围更大，不直接减首领 HP。
- **守潮三相**：看红环，跳过潮波或拉开，抓护甲打开。第二段防蓝色扫线，可长按校准两根柱或让蓝线击中它们。第三段池核逆涌，先看亮柱并换水压岛；度过两次逆涌、把握破绽。之后绕过玻璃心室进入内腔排潮。

键鼠：WASD；鼠标；Shift 冲刺；Space 跳/上浮，C 下潜；E 长按操作（近处非总控仪器也可用 F 回声脉冲）；G 线索；R 换弹；Tab 日志；Esc 暂停；M 静音。手机：左摇杆、空白区拖转向、动作键与顶部问号。线索由你主动请求：大区→具体环境线索→靠近后罗盘给方向；不要求用辅助。

## 验证 / 可重现

- `npm test` 运行核心、碰撞、地图、水与启动回归。
- `node tools/browser-qa-v6.cjs . qa-v6`，需提供 Playwright 与 Chromium（支持 PLAYWRIGHT、CHROMIUM 环境变量）。测试脚本的普通移动/拾取使用已知 QA 坐标，不代表真人初见；debug/manual 是单步工具，不影响正常入口。
- `node tools/map-metrics.mjs qa-v6 /path/to/v5-checkout` 比较基线地图、地面取样、路线，并生成无藏点剧透的地图。
- `node tools/warden-metrics.mjs` 是极限伤害门槛探针，输出仿真秒，不是玩家用时。
- `python3 tools/render-audio.py --wav /your/pcm-output` 可重制原声，依赖 NumPy、SciPy 和 FFmpeg / libvorbis。
