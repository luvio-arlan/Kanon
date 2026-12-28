# 官方影片

50 秒，1080p60。画面是 WebGL2，配乐用 JavaScript 逐个采样算出来，没有素材库，也没有外部依赖。

主角是一颗小球和五个彩色按键。五个键就是五步研究，也是 K-A-N-O-N 五个字母。配乐是 128 BPM、C 大调的卡农进行，鼓、马林巴、吉他和口哨先后加入。画面和声音读同一张时间表 [score-map.js](src/score-map.js)：每次按下、落地、弹起都卡在拍点上，改一处，两边一起动。

| 时间 | 画面                              |
| ---- | --------------------------------- |
| 0:00 | 小球落下，按亮五个键              |
| 0:15 | 五步：质量、风险、出处、估值、纪律 |
| 0:34 | Agent 提修订，你来确认            |
| 0:38 | 接入 MCP                          |
| 0:43 | 五个键一起弹                      |
| 0:45 | KANON，研究，有自己的节奏。       |

## 重新制作

需要 macOS、Google Chrome、FFmpeg 和 Node.js 24。先在仓库根目录运行 `pnpm install`，再到本目录：

```bash
node synth.mjs                 # out/score.wav
node render.mjs sheet 1        # 每拍一格的总览图
node render.mjs stills 17 41   # 按拍号抽查大图
node render.mjs video          # 3,024 帧，约 2 GB
node render.mjs encode         # out/kanon-film-1080p60.mp4
node tools/publish.mjs film    # 影片、海报与分享图写入官网和文档
```

改了官网或登录页要用的画面、文案时：

```bash
node tools/clips.mjs all         # 官网五步、Agent 与 MCP 的短片
node tools/clips.mjs login       # 登录页主视觉
node tools/fetch-fonts.mjs       # 影片字体，按用字裁剪
node tools/fetch-fonts.mjs site  # 官网字体，按用字裁剪
```

README 里的工作台截图来自真实产品：先运行 `pnpm build`，再运行 `node tools/capture.mjs` 与 `node tools/publish.mjs images`。

`shots/` 与 `out/` 不进仓库。镜头在 [scenes.js](src/scenes.js)，按键、小球等零件在 [parts.js](src/parts.js)，官网和登录页的机位在 [web.js](src/web.js)。
