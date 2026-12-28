// Every word in the film. x/y are the left (or centre) anchor in a 1920×1080 frame.
import { CUE } from "./score-map.js";

const V = CUE.voices;
const VOICE = ["#ff8a66", "#ffcb66", "#8fa6ff", "#5fdcc0", "#e29cea"];

const chapter = (index, from, to, side, name, question, note, lift = 0) => {
  const x = side === "left" ? 132 : 1210;
  const color = VOICE[index];
  const lines = question.map((text, row) => ({ text, x, y: 452 - lift + row * 100, from: from + 0.12 + row * 0.22, to, cls: "serif t-question" }));
  const base = 452 - lift + question.length * 100;
  return [
    { text: String(index + 1), x: x - 4, y: 322 - lift, from, to, cls: "t-num", color },
    { text: name, x: x + 76, y: 372 - lift, from: from + 0.1, to, cls: "t-name", color },
    ...lines,
    { text: note, x, y: base + 34, from: from + 0.75, to, cls: "t-note" },
  ];
};

const centred = (text, y, from, to, cls = "serif t-hero") => ({ text, x: 0, y, from, to, cls: `center ${cls}` });

export const COPY = [
  centred("每天，市场给出一万个答案。", 478, 1.6, 4.7),
  centred("没有一个，是替你想的。", 478, 5.3, 8.98),
  centred("先安静下来。", 330, 10.6, 12.7),
  centred("只问一个问题。", 330, 13.0, 14.95),

  centred("客户为什么愿意", 300, V[0] + 0.2, 19.3),
  centred("一直付更多的钱？", 640, V[0] + 0.9, 19.3),
  ...chapter(0, 20.1, 26.9, "left", "商业质量评估", ["先看懂生意，", "再看价格。"], "通过、观察或排除，每一项都要表态"),
  ...chapter(1, V[1], V[2] - 0.1, "right", "核心假设与催化剂", ["如果错了，", "最早会在哪里", "看到？"], "写下指标、期限和证伪阈值"),
  ...chapter(2, V[2], V[3] - 0.1, "left", "一阶资料印证", ["财报原文", "支持它吗？"], "每个数字都带着期间、单位和出处"),
  ...chapter(3, V[3], V[4] - 0.1, "right", "三情景估值与赔率", ["现在的价格，", "预支了多少", "增长？"], "悲观、中性、乐观，与反向 DCF", 130),
  ...chapter(4, V[4], CUE.agent - 0.1, "left", "纪律与备忘录", ["哪个信号出现，", "你会重新评估？"], "仓位上限与离场条件，先写后做"),

  centred("再请一位 Agent，站到你的对面。", 800, CUE.agent + 0.1, CUE.audit - 0.15),
  { text: "正反双方，", x: 132, y: 420, from: CUE.audit, to: CUE.approve - 0.1, cls: "serif t-question" },
  { text: "逐句要出处。", x: 132, y: 520, from: CUE.audit + 0.25, to: CUE.approve - 0.1, cls: "serif t-question" },
  { text: "数字对不上原文，就不写进结论", x: 132, y: 654, from: CUE.audit + 0.6, to: CUE.approve - 0.1, cls: "t-note" },
  { text: "它提修改，", x: 1240, y: 420, from: CUE.approve, to: CUE.mcp - 0.1, cls: "serif t-question" },
  { text: "你做决定。", x: 1240, y: 520, from: CUE.approve + 0.25, to: CUE.mcp - 0.1, cls: "serif t-question" },
  { text: "逐条对照，接受后才写回", x: 1240, y: 654, from: CUE.approve + 0.6, to: CUE.mcp - 0.1, cls: "t-note" },
  { text: "接入你自己的", x: 132, y: 420, from: CUE.mcp, to: CUE.tutti - 0.1, cls: "serif t-question" },
  { text: "MCP 服务。", x: 132, y: 520, from: CUE.mcp + 0.25, to: CUE.tutti - 0.1, cls: "serif t-question" },
  { text: "用自己的账号登录，工具逐个授权", x: 132, y: 654, from: CUE.mcp + 0.6, to: CUE.tutti - 0.1, cls: "t-note" },

  centred("所有公司，同一张总谱。", 74, CUE.score + 0.5, CUE.release - 0.05, "serif t-question"),

  centred("KANON", 632, 80.4, 88.6, "t-mark"),
  centred("在噪音里，谱出自己的确定性", 792, 82.2, 88.6, "serif t-tag"),
  centred("kanon.hk", 888, 84.0, 88.6, "t-url"),
  centred("界面为演示数据，不代表当前行情，不构成投资建议", 1012, 84.6, 88.6, "t-fine"),
];
