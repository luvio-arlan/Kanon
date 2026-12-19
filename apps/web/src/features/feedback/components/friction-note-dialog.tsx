"use client";

import { FEEDBACK_BODY_MAX_BYTES, FeedbackNoteCreatedSchema, feedbackBodyBytes } from "@kanon/core";
import { Button, DialogModal, Textarea } from "@kanon/ui";
import { type KeyboardEvent, useState } from "react";
import { toast } from "sonner";
import { kanonFetch } from "@/shared/lib/kanon-fetch";
import { captureFrictionContext } from "../lib/friction-note-trigger";

function useFrictionNoteDraft(onSaved: () => void) {
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const tooLong = feedbackBodyBytes(body) > FEEDBACK_BODY_MAX_BYTES;
  const canSave = body.trim().length > 0 && !tooLong && !saving;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    const res = await kanonFetch("/api/feedback", FeedbackNoteCreatedSchema, {
      method: "POST",
      body: { body, ...captureFrictionContext() },
      timeoutMs: 15_000,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setBody("");
    onSaved();
    toast.success("已记下");
  }

  return { body, setBody, saving, tooLong, canSave, save };
}

export function FrictionNoteDialog(p: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const draft = useFrictionNoteDraft(() => p.onOpenChange(false));

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.repeat) return;
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void draft.save();
    }
  }

  return (
    <DialogModal
      open={p.open}
      onOpenChange={p.onOpenChange}
      title="记一笔"
      footer={
        <Button
          variant="titanium"
          size="md"
          loading={draft.saving}
          disabled={!draft.canSave}
          onClick={() => void draft.save()}
        >
          保存
        </Button>
      }
    >
      <Textarea
        autoFocus
        aria-label="记一笔"
        aria-invalid={draft.tooLong}
        rows={5}
        value={draft.body}
        onChange={(event) => draft.setBody(event.target.value)}
        onKeyDown={onKeyDown}
      />
    </DialogModal>
  );
}
