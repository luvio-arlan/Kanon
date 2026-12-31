# KANON 界面规范

> 一句话：**五个声部，一张总谱。** 标有 `[名称]` 的条款由 `pnpm design:check` 拦截。章节编号被守卫的报错引用，改动时保持编号。
>
> **守住结果，做法自由。** 带标签的条款防的是真实发生过的故障，必须通过。其余条款写的是当前做法：有更好的设计就整体换掉，同时改这份文件，不必迁就。判断标准只有三条：研究者更快看懂、更少分心、数字更可信。改完要在浅色、深色、窄屏和减弱动效下实看，并让检查全部通过。

## 0. 设计语言

- **五个声部，五种颜色**。每个研究步骤固定一种颜料：1 朱砂、2 赭黄、3 群青、4 石绿、5 紫藤（`--voice-1..5`，浅底用 `--voice-soft-*`，环境光用 `--voice-glow-*`）。步骤号、诊断维度和当前页签取同一种颜色。装饰不取色：颜色出现，就说明它属于哪个声部。只有当前步骤上色，其余步骤、指标卡和说明性标签保持灰色；诊断维度只用一个色点。
- **房间随声部变色**。侧栏与画布外缘由 `.kanon-room` 染上当前声部的环境光，切换步骤或在主页、档案、策略实验室之间跳转时，从上一页的颜色缓慢过渡。左下角的回光始终是暖色。文字始终落在 `--bg-surface` 上，不压在环境光上。
- **一张纸**。环境光之上是一张连续的纸面（`rounded-sheet`）。纸内先用留白分区，再用 `1px` 细线；只有可以整体操作或整体阅读的内容才成为卡片。投影只给浮层。
- **主行动用墨色**，`--accent-coral` 只留给当前位置和需要处理的结论。亏损与失败用绯红（`--status-fail`）。文字链接、行情时段和「高影响」一类说明不用珊瑚色。涨跌不靠颜色单独表达。
- **数字是主角**。数字用 `font-figure tabular-nums`，右对齐，单位和币种跟随数值。一屏只有一个最大的数字。
- **公司有面孔**。凡是出现公司的地方用 `CompanyMark`：收录过的用官方图标，其余用代码字母。图标仅用于识别，不改色、不拉伸。
- **入场只有一次**。内容进入页面时就能读，不为了动画先隐藏。数据刷新、切换标签和返回页面不重播。
- **共同刻度**。比较多家公司时使用同一根轴。总谱以现价为零点、对数刻度，超出范围时标出截断，不各自缩放。
- **先结论，后依据**。诊断项的顺序固定为：结论、依据、来源、下一步核对。没有数据写「未检查」，不写「正常」。

## 1. 文案与减法

- 每个字都要服务当前操作，删掉不影响理解就删掉。不写装饰眉题、副标题、版本号、技术标签和重复口号。「记一笔」只有标题、文本框和「保存」。
- 面向用户的功能层不出现 `Postgres`、`落库` 等基础设施词 `[no-user-facing-db-jargon]`。
- 使用克制的买方术语，不用口语、惊悚或戏谑说法 `[institutional-copy-hygiene]`。例如「逆向压力推演」「反向质询」「财务法证」「暂不纳入」「离场条件」。
- 纪律提醒与策略实验室只陈述事实，不写买卖建议、胜负评语或加杠杆引导 `[lab-fact-only-copy]`。
- 术语解释继承正文字体，仅用点状下划线提示 `[no-jarring-inline-mono-glossary]`。
- 五步名称只取自 `RESEARCH_STEP_META` `[single-source-step-names]`。
- 视图、筛选、排序写入 `?view=&filter=&sort=`，刷新或返回后保持原位。`[` / `]` 切换标的时保持当前步骤。

## 2. 布局与动效

- **容器断点**。画布、日志、估值与组合视图按容器宽度换列（`@md` `@3xl` `@5xl` `@7xl`），不按视口。Agent 停靠后画布会变窄，视口断点会算错。
- **同一副骨架**。主页、档案与策略实验室都由 `WorkbenchRoom` 和 `WORKBENCH_SHEET` 搭成，加载页用同样的尺寸。标志、检索、账号栏在每一页的位置相同，侧栏行高不变。
- **先标题，后诊断**。档案页的步骤标题在最上，诊断只占标题下的一行细线，展开才显示明细。
- **零位移**。同组标签固定上边距；会变化的文字预留宽度；`html` 声明 `scrollbar-gutter: stable` `[css-scrollbar-gutter-stable]`，工作台由纸面自己预留滚动条。
- 标签与步骤切换不用 `AnimatePresence mode="wait"`，不做模糊过渡 `[no-mode-wait-tab-collapse]` `[no-filter-blur-transition]`。使用 `KANON_LENS_VARIANTS` 与 `KANON_TAB_TRANSITION`。
- **连续，不闪断** `[one-room-motion]`。换页、换步骤、开合侧栏和 Agent 时，旧画面留到新画面就绪再交接，中间不出现空白或骨架。同一家公司、同一个面板在前后两个画面里是同一个东西，就让它移动过去，而不是消失再出现。这类切换都走 `moveRoom` 与 `RoomPart`，一次操作只有一段动画。开合侧栏和 Agent 时，在浏览器截取旧画面后同步更新布局，保留截图期间的键盘输入。新动效集中在 `room-motion.tsx`。
- **从哪里点，就从哪里长出来**。弹层从触发它的位置展开，关闭时更快离开。先预载再播放：动画进行中不加载代码、不做重计算。
- **流畅度用数字说话**。`pnpm perf` 在 2 倍降速下操作一遍常用路径，任何一步出现超过 150 ms 的卡顿就失败。动画怎么设计不限，过线即可。
- 不加全局顶部进度条 `[no-route-progress-bar]`。自动保存静默进行，只有变慢或失败时提示并给出重试。
- **圆角**只用语义令牌 `[semantic-radius-only]`：`sheet 20` → `card 16` → `panel 14` → `control 10` → `item 8` → `badge 6` → `pill`。内层圆角小于外层。列表行不加圆角。
- **曲线**只用 `--ease-kanon`、`--ease-overlay`、`--ease-exit` `[css-concentric-tokens-and-motion]`。退场短于入场。按压只加深颜色，不缩放。所有关键帧都要有 `prefers-reduced-motion` 兜底。
- **焦点**轮廓写在 `@layer base` `[css-layered-focus-visible]`。每个操作都能用键盘完成。
- 下拉菜单用 `ActionMenu`，不用原生 `<select>` `[no-native-select]`。图标按钮与截断文字使用共享 `Tooltip`，不用 `title`。
- 揭示动画的 `clip-path` 终态为 `none`；向外悬浮的元素不放进裁切容器 `[no-permanent-clip-path-forwards]` `[no-clipped-floating-overlay]`。`sr-only` 元素的父级要有定位，否则会撑出横向滚动。
- 触控目标由 `touch-targets.css` 统一放大；行内链接用 `.kanon-touch-exempt` 退出。

### Agent 面板

- 视口 ≥ 1440px 时停靠在右侧（440px），画布同时可编辑；更窄或展开时为弹层。`⌘J` 开合，弹层里按 `F` 切换全屏。
- 顺序固定：结论 → 分歧与依据 → 修订提案 → 可展开的核验轨迹。运行中只显示正在做的一件事。
- 输入框支持 `/` 命令与 `@` 引用。推荐问题来自当前诊断，点击只填入，不自动发送。
- 提案逐条显示原值与新值。`⌘↵` 接受，`⌘⌫` 跳过，写回前始终由用户确认。
- 模型回答、本地规则与未核验句子要能一眼分开。

## 3. 表单

- 自动填充底色由 `editorial.css` 统一覆盖 `[css-autofill-hygiene]`。
- 密码框声明 `maxLength={PASSWORD_MAX_LENGTH}` `[bounded-password-input]`；长度文案引用 `PASSWORD_RULE_HINT` `[no-hardcoded-length-copy]`。
- 每个输入都有可访问名称，占位符不算。错误显示在字段旁，用 `role="alert"`。
- 金额标签按标的币种显示：`formatMoney(value, resolveThesisCurrency({ ticker }))`，不手写 `$` `[ux-single-money-format]`。
- 输入法选词时回车不提交；全角数字与分组逗号由共享解析器处理。

## 4. 图形与官网

- 含 `<circle>` 的 SVG 不用 `preserveAspectRatio="none"` `[svg-no-distorted-circles]`。
- 带 `transform-origin: center` 的 SVG 动画同时声明 `transform-box: fill-box` `[svg-beacon-fill-box]`。
- 描边动画声明 `pathLength="100"` `[svg-pathlength-draw]`。
- 官网（`marketing/`）、官方影片（`film/`）与登录页共用一套画面：由发光珠子聚成的 K 标志，聚散之间变成每一步的图形；底色明亮，标题用思源宋体。口号只有一句「研究，有自己的节奏。」。文字一律是网页文字，不放进视频或图片；演示要能按、能拖、能出声；窄屏单独构图；不贴产品截图。珠子之间不许穿插，飘散的珠子不挡文字；图形上的名称直接写在图形表面，跟着它走，不悬在旁边；连线用流动的珠串，不用直杆。工作台内部仍按本规范保持克制。

## 5. 性能

- 首页不引入 `recharts` `[no-recharts-in-cockpit]`。总谱是纯 SVG 与 CSS。
- 次级视图、弹层、Agent 面板和图表用 `next/dynamic` 分包，配合 `useHasOpened` 在首次打开后挂载。
- 服务端引导一次并行查询；鉴权用 `React.cache()` 去重。
- 性能改动以 `pnpm perf` 的结果为准，见[性能基线](../docs/PERF_BASELINE.md)。
