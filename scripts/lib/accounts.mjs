import { higgsfield } from "../providers/higgsfield.mjs";
import { requestJson } from "../providers/http.mjs";
import { runway } from "../providers/runway.mjs";
import { StudioError, loadStudioEnv, readConfig } from "./studio.mjs";

const elevenlabs = {
  id: "elevenlabs",
  name: "ElevenLabs",
  async check() {
    const base = process.env.ELEVENLABS_API_BASE ?? "https://api.elevenlabs.io";
    try {
      const plan = await requestJson("ElevenLabs", `${base}/v1/user/subscription`, { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY } });
      return `${plan.tier} plan, ${(plan.character_limit - plan.character_count).toLocaleString("en-US")} credits left`;
    } catch (error) {
      // A key limited to speech and sound cannot read the plan, and that is fine.
      if (/missing.permission/i.test(error.message)) return "key works (it cannot read the plan)";
      throw error;
    }
  },
};

/**
 * The services a person can connect. Each one works in two ways:
 *  - `keys`: an API key in .env, used by the studio's own commands. Billed by the API.
 *  - `connector`: an address that the person adds to their own agent, where they sign in. Uses their plan.
 */
export const ACCOUNTS = {
  elevenlabs: {
    ...elevenlabs,
    makes: "narration, music and sound effects",
    keys: [{ env: "ELEVENLABS_API_KEY", label: "API key" }],
    getKey: "https://elevenlabs.io/app/settings/api-keys",
    connector: "https://api.elevenlabs.io/v1/mcp",
  },
  runway: {
    ...runway,
    makes: "video clips",
    keys: [{ env: "RUNWAYML_API_SECRET", label: "API key" }],
    getKey: "https://dev.runwayml.com (API credits are bought there, apart from a Runway app plan)",
    connector: "https://mcp.runwayml.com/mcp",
  },
  higgsfield: {
    ...higgsfield,
    makes: "video clips",
    keys: [
      { env: "HF_API_KEY_ID", label: "API key ID" },
      { env: "HF_API_KEY_SECRET", label: "API key secret" },
    ],
    getKey: "https://console.higgsfield.ai",
    connector: "https://mcp.higgsfield.ai/mcp",
  },
};

export function getAccount(id) {
  const account = ACCOUNTS[id];
  if (!account) throw new StudioError(`Unknown account "${id}". Choose from: ${Object.keys(ACCOUNTS).join(", ")}.`);
  return account;
}

/** How a person lets their agent use the plan they already have there. They do it, so no agent's settings change by surprise. */
export const connectorHelp = ({ id, name, connector }) => `To use ${name} with your plan there, add it to your agent once and sign in:
  Claude Code  claude mcp add --scope user --transport http ${id} ${connector}   then type /mcp and sign in
  Codex        codex mcp add ${id} --url ${connector}   then run: codex mcp login ${id}
  Others       add this address where your agent keeps its connectors or MCP servers: ${connector}`;

export const hasKeys = (account) => account.keys.every(({ env }) => Boolean(process.env[env]));

export const CLIP_PROVIDERS = [runway.id, higgsfield.id];

/** Picks the clip provider: the one asked for, the configured default, or the only one with a key. */
export function resolveClipProvider(asked) {
  loadStudioEnv();
  const connected = CLIP_PROVIDERS.filter((id) => hasKeys(ACCOUNTS[id]));
  const id = asked ?? readConfig().clips.provider ?? (connected.length === 1 ? connected[0] : undefined);
  if (!id) {
    throw new StudioError(
      connected.length
        ? `Both ${connected.join(" and ")} are connected. Say which with --provider, or set clips.provider in studio.config.json.`
        : "No video account is connected. The owner can run: pnpm launch accounts add runway (or higgsfield).",
    );
  }
  if (!CLIP_PROVIDERS.includes(id)) throw new StudioError(`"${id}" cannot generate clips here. Choose from: ${CLIP_PROVIDERS.join(", ")}.`);
  const account = ACCOUNTS[id];
  if (!hasKeys(account)) throw new StudioError(`${account.name} is not connected. The owner can run: pnpm launch accounts add ${id}`);
  return account;
}

/** State of every account, never the keys. `check` also asks each service whether the key works. */
export async function accountStatus({ check = false } = {}) {
  loadStudioEnv();
  return Promise.all(
    Object.values(ACCOUNTS).map(async (account) => {
      const status = { id: account.id, name: account.name, makes: account.makes, connected: hasKeys(account) };
      if (!check || !status.connected) return status;
      try {
        return { ...status, works: true, detail: await account.check() };
      } catch (error) {
        return { ...status, works: false, detail: error.message };
      }
    }),
  );
}
