/** A film without its background, in the three files that together play everywhere. */
import { execFileSync } from "node:child_process";
import { ROOT, localBin } from "./studio.mjs";
import { readGrid } from "./frames.mjs";

const WIDTH = 64;
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });

/** The least and the most that is covered in any frame of a film, from 0 (see-through) to 1 */
export function covered(file) {
  const alpha = readGrid(file, { width: WIDTH, height: 36, before: "alphaextract," });
  const [least, most] = alpha.reduce(([low, high], x) => [Math.min(low, x), Math.max(high, x)], [255, 0]);
  return { least: least / 255, most: most / 255 };
}

export function exportTransparent(id, base) {
  const [master, web, safari] = [`${base}.mov`, `${base}.webm`, `${base}-safari.mov`];
  console.log(`\nRendering without a background -> ${master}`);
  execFileSync(
    localBin("remotion"),
    ["render", "src/index.ts", id, master, "--codec=prores", "--prores-profile=4444", "--pixel-format=yuva444p10le", "--image-format=png", "--color-space=bt709"],
    { cwd: ROOT, stdio: "inherit", env: { ...process.env, REMOTION_TRANSPARENT: "1" } },
  );
  const files = [{ file: master, use: "for a video editor (ProRes 4444, with its sound)" }];

  console.log(`\nFor web pages -> ${web}`);
  const color = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
  ffmpeg("-i", master, "-an", "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-crf", "24", "-b:v", "0", "-row-mt", "1", "-cpu-used", "2", "-auto-alt-ref", "0", ...color, web);
  files.push({ file: web, use: "for a web page in Chrome, Edge and Firefox (silent)" });
  if (process.platform === "darwin") {
    // Safari expects colors that are already mixed with their transparency. Without that, soft edges get a bright rim.
    ffmpeg("-i", master, "-an", "-vf", "format=yuva444p16le,premultiply=inplace=1,format=yuva420p", "-c:v", "hevc_videotoolbox", "-allow_sw", "1", "-alpha_quality", "0.9", "-q:v", "65", "-tag:v", "hvc1", ...color, safari);
    files.push({ file: safari, use: "for the same page in Safari: put it first in the <video>, as type='video/mp4; codecs=\"hvc1\"'" });
  }

  const { least, most } = covered(master);
  const problem =
    least > 0.98 ? "Nothing is see-through: the film paints a background of its own. Use <Stage>, or leave the color out when `seeThrough` from the kit is true."
    : most < 0.02 ? "There is nothing in the picture. Look at the film in the studio."
    : undefined;
  return { files, problem };
}
