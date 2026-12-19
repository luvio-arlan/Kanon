"use client";

import { ButtonGroup, ButtonGroupItem } from "@kanon/ui";
import {
  KEY_PERSISTENCE_HINT,
  KEY_PERSISTENCE_LABEL,
  type KeyPersistence,
} from "@/shared/lib/client-provider-storage";

const OPTIONS: readonly KeyPersistence[] = ["local", "session"];

export function KeyPersistencePicker(p: {
  value: KeyPersistence;
  onChange: (next: KeyPersistence) => void;
}) {
  return (
    <div className="space-y-1.5">
      <ButtonGroup ariaLabel="密钥存放位置">
        {OPTIONS.map((id) => (
          <ButtonGroupItem
            key={id}
            size="sm"
            selected={p.value === id}
            onClick={() => p.onChange(id)}
          >
            {KEY_PERSISTENCE_LABEL[id]}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
      <p className="text-xs leading-relaxed text-ink-muted">{KEY_PERSISTENCE_HINT[p.value]}</p>
    </div>
  );
}
