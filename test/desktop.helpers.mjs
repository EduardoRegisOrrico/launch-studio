import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";

export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNkSPzPwMDAxMDAwMDAAAANIgEDVBkF5gAAAABJRU5ErkJggg==", "base64");

/** A person's own folder that is thrown away, with an invented project in it. */
export function makeHome() {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "launch-desktop-test-")));
  const write = (file, body) => {
    fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
    fs.writeFileSync(path.join(home, file), body);
  };
  for (const [file, body] of Object.entries({
    "README.md": "# Basket\nShared shopping lists.",
    "package.json": '{"name":"basket"}',
    "app/globals.css": ":root { --primary: #17724a; }",
    "app/lists/page.tsx": "export default function Lists() { return <h1>Weekend</h1>; }",
    "public/logo.png": PNG,
    ".env": "SECRET=never-show-this",
    "config/server.key": "never-show-this",
    "node_modules/x/index.js": "nothing",
  })) write(`code/basket/${file}`, body);
  return { home, write, at: (...parts) => path.join(home, ...parts), remove: () => fs.rmSync(home, { recursive: true, force: true, maxRetries: 10 }) };
}

/** Calls the tools the way a chat app does. */
export async function chatWith(transport) {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(transport);
  return {
    client,
    async use(name, args = {}) {
      const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 120_000 });
      return { ...result, text: result.content.filter(({ type }) => type === "text").map(({ text }) => text).join("\n"), images: result.content.filter(({ type }) => type === "image") };
    },
  };
}
