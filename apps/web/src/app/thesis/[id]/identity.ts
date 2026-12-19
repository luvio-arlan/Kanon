import { getThesisIdentity } from "@kanon/core/db";
import { cache } from "react";
import { withUserDb } from "@/app/api/_lib/db-context";

export const readIdentity = cache((id: string, userId: string) =>
  withUserDb(userId, (tx) => getThesisIdentity(tx, id, userId)),
);
