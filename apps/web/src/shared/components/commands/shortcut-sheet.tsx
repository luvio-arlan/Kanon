"use client";
import { Button, Kbd, Sheet } from "@kanon/ui";
import { IconKeyboard } from "@tabler/icons-react";
import { useState } from "react";
import { clearRecents, readRecents } from "../../lib/account/recent-commands";

const globalKeys = [
  ["快捷检索", "⌘ K"],
  ["键盘快捷键", "?"],
  ["关闭当前面板", "Esc"],
] as const;
const homeKeys = [
  ["筛选公司或代码", "/"],
  ["下一行 / 上一行", "J", "K"],
  ["进入选中档案", "Enter"],
  ["总览与矩阵切换", "V"],
  ["新建研究标的", "N"],
  ["切换深浅色", "T"],
] as const;
const canvasKeys = [
  ["切换研究步骤", "1 – 5"],
  ["上一份 / 下一份档案", "[", "]"],
  ["保存当前草稿", "⌘ S"],
  ["切换专注阅读", "F"],
  ["打开或关闭投研 Agent", "⌘ J"],
  ["发送问题 / 换行", "Enter", "Shift ↵"],
  ["命令 / 引用档案", "/", "@"],
] as const;

function ShortcutList(p: { title: string; items: ReadonlyArray<readonly [string, ...string[]]> }) {
  return (
    <section>
      <h3 className="text-sm font-semibold text-ink-primary">{p.title}</h3>
      <dl className="mt-2 divide-y divide-hairline border-y border-hairline">
        {p.items.map(([name, ...keys]) => (
          <div key={name} className="flex min-h-11 items-center justify-between gap-3 py-2">
            <dt className="text-sm text-ink-secondary">{name}</dt>
            <dd className="inline-flex shrink-0 gap-1.5">
              {keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ShortcutSheet(p: {
  owner?: string;
  canvas: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [cleared, setCleared] = useState(false);
  if (!p.open && cleared) setCleared(false);
  const clear = () => {
    clearRecents();
    setCleared(true);
  };
  return (
    <Sheet
      open={p.open}
      onOpenChange={p.onOpenChange}
      title="键盘快捷键"
      icon={<IconKeyboard size={18} stroke={1.5} />}
      size="md"
    >
      <div className="space-y-6">
        <p className="text-sm leading-relaxed text-ink-secondary">
          Windows 和 Linux 请将 ⌘ 换成 Ctrl。在输入框中打字时，单键导航会暂停。
        </p>
        <ShortcutList
          title={p.canvas ? "研究画布" : "研究总览"}
          items={p.canvas ? canvasKeys : homeKeys}
        />
        <ShortcutList title="通用" items={globalKeys} />
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted">
          <p>最近使用仅保留在当前标签页，退出账号时清除。</p>
          <Button
            size="xs"
            variant="outline"
            onClick={clear}
            disabled={!cleared && !readRecents(p.owner).length}
          >
            <span aria-live="polite">{cleared ? "已清空" : "清空最近使用"}</span>
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
