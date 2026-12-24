import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

export const interactive = () => Boolean(process.stdin.isTTY && process.stdout.isTTY);

async function question(text, output) {
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  rl.on("SIGINT", () => {
    process.stdout.write("\n");
    process.exit(130);
  });
  try {
    return (await rl.question(text)).trim();
  } finally {
    rl.close();
  }
}

export async function ask(text, fallback = "") {
  return (await question(`${text}${fallback ? ` [${fallback}]` : ""}: `, process.stdout)) || fallback;
}

/** Same, but what is typed or pasted never appears on screen. */
export async function askSecret(text) {
  process.stdout.write(`${text} (hidden): `);
  const answer = await question("", new Writable({ write: (_chunk, _encoding, done) => done() }));
  process.stdout.write("\n");
  return answer;
}

/** Numbered choice. Returns the value of the option picked; Enter takes the first one. */
export async function choose(text, options) {
  console.log(`\n${text}`);
  options.forEach(([, label], i) => console.log(`  ${i + 1}. ${label}`));
  for (;;) {
    const picked = options[Number(await ask("Number", "1")) - 1];
    if (picked) return picked[0];
    console.log(`Type a number from 1 to ${options.length}.`);
  }
}

export async function confirm(text) {
  return /^(y|yes|s|sim)$/i.test(await ask(`${text} (y/n)`, "y"));
}
