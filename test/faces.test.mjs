import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { FACE_MODEL, facesIn, findFaces, focusOf, steady } from "../scripts/clips/faces.mjs";
import { fetchOnce } from "../scripts/lib/fetched.mjs";
import { readModel, runModel } from "../scripts/lib/onnx.mjs";
import { captionLines, captionSides, facesAt, hidden, onScreen } from "../src/kit/framing.ts";
import { fakeService } from "./helpers.mjs";

/** Writes the parts of a protocol buffer: numbers, text, bytes and messages in messages */
const varint = (n) => (n < 128 ? [n] : [(n % 128) + 128, ...varint(Math.floor(n / 128))]);
const field = (number, value) => {
  if (typeof value === "number") return Buffer.from([...varint(number * 8), ...varint(value)]);
  const bytes = Buffer.from(value);
  return Buffer.concat([Buffer.from([...varint(number * 8 + 2), ...varint(bytes.length)]), bytes]);
};
const message = (...parts) => Buffer.concat(parts);
const learned = (name, dims, data) => field(5, message(...dims.map((n) => field(1, n)), field(2, Array.isArray(data) ? 1 : 7), field(8, name), field(9, Buffer.from(Array.isArray(data) ? Float32Array.from(data).buffer : BigInt64Array.from(data.whole.map(BigInt)).buffer))));
const list = (name, ...numbers) => field(5, message(field(1, name), ...numbers.map((n) => field(8, n))));
const step = (run, from, to, ...options) => field(1, message(...from.map((name) => field(1, name)), field(2, to), field(4, run), ...options));

test("a small network from an .onnx file gives what it should", () => {
  const model = readModel(
    field(7, message(
      // The sum of the 3x3 around each point, and one less. Then nothing below zero, the most of each four, back to size, and a list.
      step("Conv", ["input", "nine", "less"], "a", list("pads", 1, 1, 1, 1), list("strides", 1, 1), list("kernel_shape", 3, 3)),
      step("Relu", ["a"], "b"),
      step("MaxPool", ["b"], "c", list("kernel_shape", 2, 2), list("strides", 2, 2)),
      step("Resize", ["c", "", "double"], "d"),
      step("Add", ["d", "input"], "e"),
      step("Transpose", ["e"], "f", list("perm", 0, 2, 3, 1)),
      step("Reshape", ["f", "shape"], "output"),
      learned("nine", [1, 1, 3, 3], Array(9).fill(1)),
      learned("less", [1], [-1]),
      learned("double", [4], [1, 1, 2, 2]),
      learned("shape", [2], { whole: [1, 16] }),
      field(12, field(1, "output")),
    )),
  );
  const data = Float32Array.from([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5]);
  const { output } = runModel(model, { input: { dims: [1, 1, 4, 4], data } });
  assert.deepEqual(output.dims, [1, 16]);
  assert.deepEqual([...output.data], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 0, 0, 4, 9]);
  assert.throws(() => runModel(readModel(field(7, step("Softmax", ["input"], "x"))), {}), /needs Softmax/);
});

test("one face gives one box, whatever the network says around it", () => {
  const size = { width: 64, height: 32 };
  const empty = (s) => (size.width / s) * (size.height / s);
  const said = Object.fromEntries([8, 16, 32].flatMap((s) => [["cls", 1], ["obj", 1], ["bbox", 4]].map(([name, n]) => [`${name}_${s}`, { data: new Float32Array(empty(s) * n) }])));
  const put = (s, column, row, score, box) => {
    const i = (row * size.width) / s + column;
    said[`cls_${s}`].data[i] = said[`obj_${s}`].data[i] = score;
    said[`bbox_${s}`].data.set(box, 4 * i);
  };
  put(8, 2, 1, 0.95, [0, 0.5, Math.log(2), Math.log(2)]); // 16 pixels wide around 16, 12
  put(8, 3, 1, 0.8, [-0.9, 0.5, Math.log(2), Math.log(2)]); // the same face, less sure
  put(16, 3, 1, 0.9, [0, 0, 0, 0]); // another one, around 48, 16
  put(32, 0, 0, 0.5, [0, 0, 0, 0]); // not sure enough
  assert.deepEqual(facesIn(said, size), [[0.125, 0.125, 0.25, 0.5, 0.95], [0.625, 0.25, 0.25, 0.5, 0.9]]);
});

const file = path.resolve(import.meta.dirname, "../.launch-studio/faces", path.basename(FACE_MODEL.url));
const skip = !fs.existsSync(file) && !process.env.LAUNCH_STUDIO_TEST_VOICE && "the model is not on this computer";

test("the real model runs, and sees no face where there is none", { skip, timeout: 120_000 }, async () => {
  const model = readModel(fs.readFileSync(await fetchOnce(FACE_MODEL.url, file, FACE_MODEL.sha256)));
  const size = { width: 128, height: 96 };
  assert.deepEqual(findFaces(model, Buffer.from({ length: 128 * 96 * 3 }, (_, i) => (i * 7) % 256), size), []);
});

test("something that looks like a face for a moment is not one", () => {
  const [face, maybe, elsewhere] = [[0.4, 0.2, 0.1, 0.2, 0.92], [0.41, 0.2, 0.1, 0.2, 0.75], [0.1, 0.5, 0.1, 0.2, 0.8]];
  assert.deepEqual(steady([[face], [maybe, elsewhere], [face], [elsewhere]]).map((faces) => faces.map(([x]) => x)), [[0.4], [0.41], [0.4], []]);
});

test("the focus is the middle of the largest face, and one wrong look doesn't move it", () => {
  assert.deepEqual(focusOf([[[0.6, 0.2, 0.1, 0.2], [0, 0, 0.02, 0.04]], [[0.6, 0.2, 0.1, 0.2]], [[0, 0.8, 0.1, 0.2]], []]), { x: 0.65, y: 0.3 });
  assert.equal(focusOf([[], []]), undefined);
});

test("a downloaded model has to be the right one", async () => {
  const service = await fakeService({ "GET /good.bin": () => [200, Buffer.from("model")] });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-fetch-"));
  try {
    const sha256 = crypto.createHash("sha256").update("model").digest("hex");
    const file = path.join(dir, "deep/good.bin");
    await assert.rejects(fetchOnce(`${service.url}/good.bin`, file, "0".repeat(64)), /not the file it should be/);
    assert.deepEqual(fs.readdirSync(path.dirname(file)), []);
    assert.equal(fs.readFileSync(await fetchOnce(`${service.url}/good.bin`, file, sha256), "utf8"), "model");
    await fetchOnce(`${service.url}/good.bin`, file, sha256);
    assert.equal(service.count("GET", "/good.bin"), 2);
    await assert.rejects(fetchOnce(`${service.url}/gone.bin`, path.join(dir, "gone.bin"), sha256), /HTTP 404/);
  } finally {
    service.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const take = { src: "me.mp4", what: "", from: 2, to: 6, in: 1, zoom: 1 };
const wide = { width: 1920, height: 1080 };
const tall = { width: 1080, height: 1920 };

test("a point of a clip is found on the screen in both formats", () => {
  assert.deepEqual(onScreen(take, { x: 0.25, y: 0.5 }, 3, wide), { x: 480, y: 540, scale: 1920 });
  // The focus stays where it is, however close the picture comes.
  for (const zoom of [1, 1.4, [1, 2]]) {
    const { x, y } = onScreen({ ...take, zoom, focus: { x: 0.8, y: 0.3 } }, { x: 0.8, y: 0.3 }, 4, tall);
    assert.ok(Math.abs(x - 864) < 1e-6 && Math.abs(y - 576) < 1e-6);
  }
  const [near, far] = [2, 6].map((second) => onScreen({ ...take, zoom: [1, 2] }, { x: 0, y: 0.5 }, second, wide).x);
  assert.deepEqual([near, far], [0, -960]);
});

test("faces come from the clip that is on top, at its own second and speed", () => {
  const box = (x) => [[x, 0, 0.1, 0.1]];
  const faces = { "me.mp4": { every: 1, ratio: 16 / 9, at: [box(0), box(0.1), box(0.2), box(0.3), box(0.4), box(0.5)] } };
  const left = (second, takes = [take]) => facesAt(second, takes, faces, wide).map((face) => Math.round(face.left));
  assert.deepEqual(left(2), [192]);
  assert.deepEqual(left(3.5), [384, 576]);
  assert.deepEqual(left(3, [{ ...take, speed: 2 }]), [576]);
  assert.deepEqual(left(3, [take, { ...take, src: "team.mp4" }]), []);
  assert.deepEqual(left(7), []);
});

test("a caption leaves the side with a face, stays there, and comes back with the next clip", () => {
  const [face, chin, clear] = [{ top: 0, bottom: 1 }, { top: 0, bottom: 0.05 }, { top: 0, bottom: 0 }];
  const sides = (...groups) => captionSides(groups.map(([clip, covers]) => ({ clip, covers })), "bottom", "top");
  assert.deepEqual(sides(["a", clear], ["a", chin], ["a", face], ["a", clear], ["b", clear]), ["bottom", "bottom", "top", "top", "bottom"]);
  // Faces everywhere: moving would not help.
  assert.deepEqual(sides(["a", { top: 0.9, bottom: 1 }]), ["bottom"]);
  assert.equal(hidden({ left: 0, right: 100, top: 0, bottom: 50 }, [{ left: 50, right: 150, top: 0, bottom: 100 }]), 0.25);
});

test("captions break at a sentence, and never leave a word out", () => {
  const words = "One two three. Four five six seven eight nine ten eleven. Yes. No.".split(" ").map((word, i) => ({ word, startMs: i, endMs: i + 1 }));
  const lines = captionLines(words);
  assert.deepEqual(lines.map((line) => line.length), [3, 7, 3]);
  assert.deepEqual(lines.flat(), words);
  assert.deepEqual(captionLines([]), []);
});
