#!/usr/bin/env node
/**
 * The accounts the studio uses. Keys are typed by the person, hidden, and kept in .env.
 *
 * Usage:
 *   pnpm launch accounts [--online]        list them (--online also tests each key)
 *   pnpm launch accounts add <name>        runway, higgsfield or elevenlabs
 *   pnpm launch accounts remove <name>
 * Without a terminal, `add <name> --stdin` reads the key from standard input, one value per line.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { accountStatus, getAccount } from "../lib/accounts.mjs";
import { StudioError, loadStudioEnv, parseArgs, runMain, writeEnv } from "../lib/studio.mjs";
import { askSecret, interactive } from "./ask.mjs";

export async function printAccounts({ online = false } = {}) {
  const accounts = await accountStatus({ check: online });
  for (const { id, name, makes, connected, works, detail } of accounts) {
    const state = !connected ? `no key (add one: pnpm launch accounts add ${id})` : works === undefined ? "key saved" : `${works ? "ok" : "PROBLEM"}: ${detail}`;
    console.log(`  ${name.padEnd(11)} ${makes.padEnd(36)} ${state}`);
  }
  return accounts;
}

/** Tries the key before saving it, so a typo never reaches .env. */
export async function connectAccount(id, readValues) {
  loadStudioEnv();
  const account = getAccount(id);
  const values = await readValues(account);
  const changes = Object.fromEntries(account.keys.map(({ env }, i) => [env, values[i]]));
  const bad = account.keys.find((_, i) => !values[i] || /[\s"'#]/.test(values[i]));
  if (bad) throw new StudioError(`The ${bad.label} is empty or has a space in it. Nothing was saved.`);

  Object.assign(process.env, changes);
  try {
    const detail = await account.check();
    writeEnv(changes);
    return `${account.name} connected: ${detail}`;
  } catch (error) {
    if (error.status === 401 || error.status === 403) throw new StudioError(`${account.name} refused this key, so it was not saved. ${error.message}`);
    writeEnv(changes);
    return `${account.name} key saved, but it could not be tested: ${error.message}`;
  }
}

export async function askForKeys(account) {
  console.log(`Create a key at ${account.getKey}`);
  const values = [];
  for (const { label } of account.keys) values.push(await askSecret(`${account.name} ${label}`));
  return values;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runMain(async () => {
    const { positional, flags } = parseArgs(process.argv.slice(2));
    const [action, id] = positional;
    if (!action) {
      await printAccounts({ online: Boolean(flags.online) });
    } else if (action === "add" && id) {
      if (!flags.stdin && !interactive()) {
        throw new StudioError(`Keys are typed by the account's owner. In a terminal, run: pnpm launch accounts add ${getAccount(id).id}`);
      }
      const fromStdin = () => fs.readFileSync(0, "utf8").split(/\r?\n/).map((line) => line.trim());
      console.log(await connectAccount(id, flags.stdin ? fromStdin : askForKeys));
    } else if (action === "remove" && id) {
      const account = getAccount(id);
      writeEnv(Object.fromEntries(account.keys.map(({ env }) => [env, null])));
      console.log(`${account.name} key removed from .env. To cancel the key itself, use ${account.getKey}`);
    } else {
      throw new StudioError("Usage: pnpm launch accounts [--online] | accounts add <name> | accounts remove <name>");
    }
  });
}
