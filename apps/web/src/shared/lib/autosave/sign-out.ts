type Save = () => Promise<boolean>;
const saves = new Set<Save>();
export function registerDraftSave(save: Save) {
  saves.add(save);
  return () => {
    saves.delete(save);
  };
}
export async function flushBeforeSignOut() {
  const results = await Promise.allSettled([...saves].map((save) => save()));
  return results.every((result) => result.status === "fulfilled" && result.value);
}
