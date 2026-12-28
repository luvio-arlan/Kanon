# 官方影片

90 秒，1080p60。画面是 WebGL2，配乐是用 JavaScript 逐个采样算出来的，没有素材库，也没有外部依赖。

配乐是一首真正的卡农：80 BPM，同一条旋律由钢琴、拨弦、低弦、钟与高弦先后进入。画面里每亮起一根弦，就有一件乐器加入。两边读同一张时间表 [score-map.js](src/score-map.js)，改一处，画面和声音一起动。

| 时间  | 画面                 | 声音             |
| ----- | -------------------- | ---------------- |
| 0:00  | 一万个报价挤成噪音   | 滑音音簇与点击声 |
| 0:09  | 全黑，一个光点       | 一个钢琴单音     |
| 0:15  | 五根弦、五个问题     | 五件乐器依次进入 |
| 0:51  | Agent、修订提案、MCP | 旋律退后，脉冲   |
| 1:03  | 穿过所有画布，合成总谱 | 五个声部齐奏     |
| 1:18  | K                    | 回到钢琴         |

## 重新制作

需要 macOS、Google Chrome、FFmpeg 和 Node.js 24。先在仓库根目录运行 `pnpm build`，然后在本目录：

```bash
node tools/capture.mjs            # 用演示数据启动工作台并截图到 shots/
node tools/fetch-fonts.mjs        # 改过文案才需要：按用字重新裁剪字体
node synth.mjs                    # out/score.wav
node render.mjs stills 17 41 72   # 抽查几帧
node render.mjs video --workers 3 # 5,400 帧 4K，约 10 分钟、15 GB
node render.mjs encode            # out/kanon-film-1080p60.mp4
node tools/publish.mjs images     # 截图写入文档
node tools/publish.mjs film       # 影片、海报与分享图写入官网
```

`shots/` 与 `out/` 不进仓库。所有屏幕文字在 [copy.js](src/copy.js)，镜头与灯光在 [direct.js](src/direct.js)，粒子与弦的形态在 [shaders.js](src/shaders.js)。
