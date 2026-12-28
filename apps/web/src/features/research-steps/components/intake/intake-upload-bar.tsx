"use client";

import type { IntakeSourceKind } from "@kanon/core";
import { Button, ButtonGroup, ButtonGroupItem, DisciplineSwitch, Input, Textarea } from "@kanon/ui";
import { IconFileUpload, IconSparkles } from "@tabler/icons-react";
import { type ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { INTAKE_SOURCE_OPTIONS } from "./intake-formatters";

export interface IntakeExtractPayload {
  title: string;
  sourceKind: IntakeSourceKind;
  docVersion: string;
  authorized: boolean;
  allowOutboundLlm: boolean;
  text?: string;
  pdfBase64?: string;
}

interface IntakeUploadBarProps {
  busy: boolean;
  onExtract: (payload: IntakeExtractPayload) => Promise<boolean>;
  onCancel: () => void;
}

interface UploadDraft {
  title: string;
  docVersion: string;
  sourceKind: IntakeSourceKind;
  text: string;
  pdfBase64: string | null;
  fileName: string | null;
  authorized: boolean;
  allowOutboundLlm: boolean;
}

const EMPTY_DRAFT: UploadDraft = {
  title: "",
  docVersion: "v1",
  sourceKind: "hkex_pdf",
  text: "",
  pdfBase64: null,
  fileName: null,
  authorized: false,
  allowOutboundLlm: false,
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("读取 PDF 文件失败"));
    reader.readAsDataURL(file);
  });
}

class IntakeFileError extends Error {}

async function parseSelectedFile(file: File, currentTitle: string): Promise<Partial<UploadDraft>> {
  const nextTitle = currentTitle.trim()
    ? currentTitle
    : file.name.replace(/\.(pdf|txt)$/i, "").slice(0, 120);
  if (file.name.toLowerCase().endsWith(".pdf")) {
    if (file.size > 2_800_000) throw new IntakeFileError("PDF 文件需小于 2.8MB");
    const pdfBase64 = await readFileAsBase64(file);
    return { title: nextTitle, pdfBase64, fileName: file.name, sourceKind: "hkex_pdf" };
  }
  const text = (await file.text()).slice(0, 120_000);
  return { title: nextTitle, pdfBase64: null, text, fileName: file.name };
}

function buildExtractPayload(draft: UploadDraft): IntakeExtractPayload | null {
  const title = draft.title.trim();
  if (!title) {
    toast.error("请填写文档标题");
    return null;
  }
  if (!draft.pdfBase64 && !draft.text.trim()) {
    toast.error("请选择 PDF / TXT 文件或粘贴正文");
    return null;
  }
  return {
    title,
    sourceKind: draft.sourceKind,
    docVersion: draft.docVersion.trim() || "v1",
    authorized: draft.authorized,
    allowOutboundLlm: draft.authorized && draft.allowOutboundLlm,
    ...(draft.pdfBase64 ? { pdfBase64: draft.pdfBase64 } : { text: draft.text }),
  };
}

function UploadHeaderFields(p: {
  draft: UploadDraft;
  onPatch: (patch: Partial<UploadDraft>) => void;
  onTriggerFile: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Input
        aria-label="文档标题"
        value={p.draft.title}
        onChange={(e) => p.onPatch({ title: e.target.value })}
        placeholder="文档标题（如：2025 年报 / Q1 业绩会）"
        className="h-9 min-w-[220px] flex-1"
      />
      <Input
        aria-label="文档版本"
        value={p.draft.docVersion}
        onChange={(e) => p.onPatch({ docVersion: e.target.value })}
        placeholder="版本"
        className="h-9 w-24 font-mono"
      />
      <ButtonGroup ariaLabel="文档来源类型">
        {INTAKE_SOURCE_OPTIONS.map((opt) => (
          <ButtonGroupItem
            key={opt.id}
            size="sm"
            selected={p.draft.sourceKind === opt.id}
            onClick={() => p.onPatch({ sourceKind: opt.id })}
          >
            {opt.label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
      <Button variant="outline" size="sm" onClick={p.onTriggerFile}>
        <IconFileUpload size={14} stroke={1.5} />
        <span>{p.draft.fileName ? `已选：${p.draft.fileName}` : "选择 PDF / TXT"}</span>
      </Button>
    </div>
  );
}

function UploadFooterControls(p: {
  draft: UploadDraft;
  busy: boolean;
  onPatch: (patch: Partial<UploadDraft>) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <DisciplineSwitch
          compact
          label="已获授权"
          isSelected={p.draft.authorized}
          onChange={(next) =>
            p.onPatch({ authorized: next, allowOutboundLlm: next && p.draft.allowOutboundLlm })
          }
        />
        {p.draft.authorized ? (
          <DisciplineSwitch
            compact
            label="允许模型解析"
            isSelected={p.draft.allowOutboundLlm}
            onChange={(next) => p.onPatch({ allowOutboundLlm: next })}
          />
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" disabled={p.busy} onClick={p.onCancel}>
          取消
        </Button>
        <Button variant="primary" size="sm" loading={p.busy} onClick={p.onSubmit}>
          {!p.busy ? <IconSparkles size={14} stroke={1.5} /> : null}
          <span>解析候选</span>
        </Button>
      </div>
    </div>
  );
}

function useIntakeFileHandler(title: string, patch: (next: Partial<UploadDraft>) => void) {
  return async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      patch(await parseSelectedFile(file, title));
    } catch (err) {
      toast.error(err instanceof IntakeFileError ? err.message : "读取文件失败，请重新选择文件");
    }
  };
}

export function IntakeUploadBar({ busy, onExtract, onCancel }: IntakeUploadBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState<UploadDraft>(EMPTY_DRAFT);
  const patch = (next: Partial<UploadDraft>) => setDraft((prev) => ({ ...prev, ...next }));
  const onFileChange = useIntakeFileHandler(draft.title, patch);

  const onSubmit = async () => {
    const payload = buildExtractPayload(draft);
    if (payload && (await onExtract(payload))) setDraft(EMPTY_DRAFT);
  };

  return (
    <div className="space-y-3 border-b border-hairline bg-canvas/40 px-6 py-4 @md:px-7">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt"
        onChange={(e) => void onFileChange(e)}
        className="hidden"
      />
      <UploadHeaderFields
        draft={draft}
        onPatch={patch}
        onTriggerFile={() => fileInputRef.current?.click()}
      />
      <Textarea
        aria-label="授权文档原文"
        variant="editorial"
        value={draft.text}
        onChange={(e) => patch({ text: e.target.value, pdfBase64: null, fileName: null })}
        placeholder="粘贴授权电话会纪要或公告原文（已选 PDF 时可直接解析）…"
        className="min-h-[84px]"
      />
      <UploadFooterControls
        draft={draft}
        busy={busy}
        onPatch={patch}
        onCancel={onCancel}
        onSubmit={() => void onSubmit()}
      />
    </div>
  );
}
