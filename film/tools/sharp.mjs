// The repository already has sharp through Next.js; borrow it instead of adding a dependency.
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const store = join(dirname(fileURLToPath(import.meta.url)), "../../node_modules/.pnpm");
const pkg = readdirSync(store).filter((name) => name.startsWith("sharp@")).sort().at(-1);
export const sharp = createRequire(join(store, pkg, "node_modules/sharp/package.json"))("sharp");
