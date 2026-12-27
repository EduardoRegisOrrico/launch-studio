/** Moved to scripts/chat/chat.mjs. Messages that people saved or shared still start it here. */
import { fileURLToPath } from "node:url";

process.argv[1] = fileURLToPath(new URL("../chat/chat.mjs", import.meta.url));
await import("../chat/chat.mjs");
