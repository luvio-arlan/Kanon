"use client";

import { useCallback, useEffect, useState } from "react";
import { apiLoadInbox } from "./inbox-ledger-api";

export function useInboxUnread(initialCount?: number) {
  const [unreadCount, setUnreadCount] = useState(initialCount ?? 0);
  const refreshUnread = useCallback(() => {
    void apiLoadInbox().then((d) => setUnreadCount(d.items.filter((i) => !i.readAt).length));
  }, []);
  useEffect(() => {
    if (initialCount === undefined) refreshUnread();
  }, [initialCount, refreshUnread]);
  return { unreadCount, refreshUnread };
}
