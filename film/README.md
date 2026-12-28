# 官方影片

50 秒，1080p60。画面是 WebGL2，配乐用 JavaScript 逐个采样算出来，没有素材库，也没有外部依赖。

主角是 KANON 的标志：三万二千颗珠子聚成一个 K，散开，再变成每一步的图形。珠子由弹簧牵着走，引擎和官网共用一份 [swarm.js](../marketing/swarm.js) 与 [shapes.js](../marketing/shapes.js)。配乐是 128 BPM、C 大调的卡农进行，鼓、马林巴、吉他和口哨先后加入。画面和声音读同一张时间表 [score-map.js](src/score-map.js)，改一处，两边一起动。

| 时间 | 画面                               |
| ---- | ---------------------------------- |
| 0:00 | 珠子聚成 K，跟着节拍换色、换机位   |
| 0:04 | 看懂 / 一家公司 / 也可以 / 很轻快  |
| 0:07 | 市场很吵。先别急。                 |
| 0:15 | 五步：质量、风险、出处、估值、纪律 |
| 0:34 | Agent 提修订，你来确认             |
| 0:37 | 接入你自己的工具                   |
| 0:41 | 快切回顾，回到 K                   |
| 0:45 | KANON，研究，有自己的节奏。        |

## 重新制作

需要 macOS、Google Chrome、FFmpeg 和 Node.js 24。先在仓库根目录运行 `pnpm install`，再到本目录：

```bash
node synth.mjs                 # out/score.wav
node render.mjs sheet 1        # 每拍一格的总览图
node render.mjs stills 17 41   # 按拍号抽查大图
node tools/overlap.mjs         # 珠子穿插检查，有穿插就报错
node render.mjs video          # 3,024 帧，约 2 GB
node render.mjs encode         # out/kanon-film-1080p60.mp4
node tools/publish.mjs film    # 影片、海报与分享图写入官网和文档
```

改了官网或登录页要用的画面、文案时：

```bash
node tools/login.mjs             # 登录页主视觉
node tools/fetch-fonts.mjs       # 影片字体，按用字裁剪
node tools/fetch-fonts.mjs site  # 官网字体，按用字裁剪
```

README 里的工作台截图来自真实产品：先运行 `pnpm build`，再运行 `node tools/capture.mjs` 与 `node tools/publish.mjs images`。

`shots/` 与 `out/` 不进仓库。镜头与字幕在 [film.js](src/film.js)，只有影片才用的图形在 [figures.js](src/figures.js)。每一帧都依赖上一帧，所以抽查某一拍时会先把弹簧推演到那里。
