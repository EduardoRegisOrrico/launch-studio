/**
 * The kinds of video `pnpm new:video --mode` can start. Each one is a finished film in src/projects/_example/, and
 * a new video is a copy of it with its own brand, words and files. The first one, `screen`, is written in new-video.mjs.
 */
import fs from "node:fs";
import path from "node:path";

export const MODES = {
  screen: { about: "a recording of the product in a window, with a camera that follows" },
  flat: {
    about: "flat 2D: one line types, wipes and opens the product's window",
    folder: "flat",
    name: "FlatStarter",
    constant: "FLAT_STARTER",
    words: {
      en: { hook: ["First line", "of two."], steps: ["Thing one.", "Thing two.", "Thing three."], screen: "What the viewer sees here.", claim: ["Four", "words", "on", "beats."] },
      "pt-BR": { hook: ["Primeira", "de duas."], steps: ["Coisa um.", "Coisa dois.", "Coisa três."], screen: "O que aparece na tela.", claim: ["Quatro", "palavras", "no", "ritmo."] },
    },
  },
  "3d": {
    about: "3D: solid letters, the logo as an object, the product on a laptop or a phone",
    folder: "solid",
    name: "SolidStarter",
    constant: "SOLID_STARTER",
    words: {
      en: { hook: ["Two short", "lines."], screen: "What the viewer sees here.", steps: ["Thing one", "Thing two", "Thing three"] },
      "pt-BR": { hook: ["Duas linhas", "curtas."], screen: "O que aparece na tela.", steps: ["Coisa um", "Coisa dois", "Coisa três"] },
    },
  },
  footage: {
    about: "live clips, from an AI or filmed by the person, with one colored shape on top",
    folder: "footage",
    name: "FootageStarter",
    constant: "FOOTAGE_STARTER",
    words: {
      en: { hook: "The problem.", label: "Who has it.", screen: "What solves it.", live: "Live", end: "How it is now." },
      "pt-BR": { hook: "O problema.", label: "Quem tem.", screen: "O que resolve.", live: "Ao vivo", end: "Como ficou." },
    },
  },
};

const once = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`The starter has "${from}" ${text.split(from).length - 1} times instead of once. Fix scripts/lib/modes.mjs.`);
  return text.replace(from, () => to);
};

/** The files of a new video: { "words.ts": "...", "<Component>.tsx": "...", ... } */
export function filesFor(mode, { root, project, slug, language, brandImport, component, constant }) {
  const { folder, name, constant: theirs, words } = MODES[mode];
  const dir = path.join(root, "src/projects/_example", folder);
  const files = Object.fromEntries(fs.readdirSync(dir).map((file) => [file, fs.readFileSync(path.join(dir, file), "utf8")]));

  const film = files[`${name}.tsx`].replaceAll(name, component).replaceAll(theirs, constant);
  delete files[`${name}.tsx`];

  let own = files["words.ts"];
  own = once(own, 'import { launchStudioBrand } from "../../../brands/launch-studio";', brandImport);
  own = once(own, 'import { studioScreen } from "../studioScreen";\n', "");
  own = once(own, "/** What this film is about. Everything else is in the file next to it. */\nexport const brand = launchStudioBrand;", "/** What this film is about. Everything else is in the file next to it. */\nexport { brand };");
  for (const [key, value] of Object.entries(words[language] ?? words.en)) {
    own = own.replace(new RegExp(`^  ${key}: .*,$`, "m"), () => `  ${key}: ${Array.isArray(value) ? `[${value.map((each) => JSON.stringify(each)).join(", ")}]` : JSON.stringify(value)},`);
  }
  own = own.replace(/^  close: .*,$/m, () => '  close: brand.url ?? "",');
  own = own.replaceAll("projects/example/footage", `projects/${project}/${slug}`).replaceAll("<project>/<slug>", `${project}/${slug}`);
  // The product: a slate says which file is missing, until it is there.
  own = own.replace(/^(  (wide|tall): |export const SCREEN: Screen = )\{ width: (\d+), height: (\d+), draw: studioScreen \}/gm, (_, before, which, width, height) => `${before}{ src: "projects/${project}/${slug}/${which ? `screen-${which}` : "screen"}.mp4", width: ${width}, height: ${height}, what: "The product, recorded" }`);
  return { ...files, "words.ts": own, [`${component}.tsx`]: film };
}
