/**
 * Runs a small neural network from an .onnx file, without anything to install. It knows only the eight operations of
 * the face finder in scripts/clips/faces.mjs: a full runtime would be 150 MB or more for a model of 0.2 MB.
 */

/** The fields of a protocol buffer message: [number, value]. Numbers come as numbers, everything else as bytes. */
function* fields(bytes) {
  let at = 0;
  const number = () => {
    let [value, scale] = [0, 1];
    for (;;) {
      const byte = bytes[at++];
      value += (byte & 127) * scale;
      if (byte < 128) return value;
      scale *= 128;
    }
  };
  while (at < bytes.length) {
    const key = number();
    const [field, kind] = [Math.floor(key / 8), key % 8];
    if (kind === 0) yield [field, number()];
    else {
      const length = kind === 2 ? number() : kind === 5 ? 4 : 8;
      yield [field, bytes.subarray(at, at + length)];
      at += length;
    }
  }
}
const text = (bytes) => new TextDecoder().decode(bytes);
const all = (message, field) => message.filter(([number]) => number === field).map(([, value]) => value);
const first = (message, field) => all(message, field)[0];
/** A list of numbers, written one by one or packed together */
const numbers = (message, field) => all(message, field).flatMap((value) => (typeof value === "number" ? value : [...packed(value)]));
function* packed(bytes) {
  let [value, scale] = [0n, 1n];
  for (const byte of bytes) {
    value += BigInt(byte & 127) * scale;
    scale *= 128n;
    if (byte < 128) {
      yield Number(BigInt.asIntN(64, value));
      [value, scale] = [0n, 1n];
    }
  }
}

function tensor(bytes) {
  const message = [...fields(bytes)];
  const [dims, type, raw] = [numbers(message, 1), first(message, 2), first(message, 9)];
  const view = raw && new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let data;
  if (type === 1) data = view ? Float32Array.from({ length: raw.length / 4 }, (_, i) => view.getFloat32(4 * i, true)) : new Float32Array(all(message, 4).flatMap((part) => Array.from({ length: part.length / 4 }, (_, i) => new DataView(part.buffer, part.byteOffset).getFloat32(4 * i, true))));
  else if (type === 7) data = view ? Array.from({ length: raw.length / 8 }, (_, i) => Number(view.getBigInt64(8 * i, true))) : numbers(message, 7);
  else throw new Error(`This model has numbers of type ${type}, which are not supported.`);
  return { name: text(first(message, 8) ?? new Uint8Array()), dims, data };
}

/** The steps of a model in their order, and the numbers it learned */
export function readModel(bytes) {
  const graph = [...fields(first([...fields(bytes)], 7))];
  const steps = all(graph, 1).map((node) => {
    const message = [...fields(node)];
    const options = {};
    for (const attribute of all(message, 5)) {
      const parts = [...fields(attribute)];
      options[text(first(parts, 1))] = numbers(parts, 8).length ? numbers(parts, 8) : (first(parts, 3) ?? first(parts, 4));
    }
    return { run: text(first(message, 4)), from: all(message, 1).map(text), to: all(message, 2).map(text)[0], options };
  });
  return { steps, learned: Object.fromEntries(all(graph, 5).map(tensor).map((t) => [t.name, t])), outputs: all(graph, 12).map((bytes) => text(first([...fields(bytes)], 1))) };
}

const size = (dims) => dims.reduce((product, n) => product * n, 1);

function conv(x, weight, bias, { strides = [1, 1], pads = [0, 0, 0, 0], group = 1, dilations = [1, 1] }) {
  if (dilations.some((n) => n !== 1)) throw new Error("Conv with dilation is not supported.");
  const [, inputs, H, W] = x.dims;
  const [outputs, perGroup, kh, kw] = weight.dims;
  const [sh, sw] = strides;
  const [top, left, bottom, right] = pads;
  const [h, w] = [Math.floor((H + top + bottom - kh) / sh) + 1, Math.floor((W + left + right - kw) / sw) + 1];
  const y = new Float32Array(outputs * h * w);
  const [from, k] = [x.data, weight.data];
  const outPerGroup = outputs / group;
  for (let o = 0; o < outputs; o++) {
    const start = o * h * w;
    if (bias) y.fill(bias.data[o], start, start + h * w);
    const firstInput = Math.floor(o / outPerGroup) * (inputs / group);
    for (let i = 0; i < perGroup; i++) {
      const plane = (firstInput + i) * H * W;
      for (let a = 0; a < kh; a++) {
        for (let b = 0; b < kw; b++) {
          const factor = k[((o * perGroup + i) * kh + a) * kw + b];
          // Only where the kernel is on the picture. Outside of it there is nothing to add.
          const r0 = Math.max(0, Math.ceil((top - a) / sh));
          const r1 = Math.min(h - 1, Math.floor((H - 1 + top - a) / sh));
          const c0 = Math.max(0, Math.ceil((left - b) / sw));
          const c1 = Math.min(w - 1, Math.floor((W - 1 + left - b) / sw));
          for (let r = r0; r <= r1; r++) {
            let source = plane + (r * sh + a - top) * W + c0 * sw + b - left;
            for (let at = start + r * w + c0; at <= start + r * w + c1; at++, source += sw) y[at] += factor * from[source];
          }
        }
      }
    }
  }
  return { dims: [1, outputs, h, w], data: y };
}

function maxPool(x, { kernel_shape: [kh, kw], strides: [sh, sw], pads = [0, 0, 0, 0] }) {
  if (pads.some(Boolean)) throw new Error("MaxPool with padding is not supported.");
  const [, C, H, W] = x.dims;
  const [h, w] = [Math.floor((H - kh) / sh) + 1, Math.floor((W - kw) / sw) + 1];
  const y = new Float32Array(C * h * w);
  let at = 0;
  for (let c = 0; c < C; c++)
    for (let r = 0; r < h; r++)
      for (let q = 0; q < w; q++) {
        let most = Number.NEGATIVE_INFINITY;
        for (let a = 0; a < kh; a++) for (let b = 0; b < kw; b++) most = Math.max(most, x.data[(c * H + r * sh + a) * W + q * sw + b]);
        y[at++] = most;
      }
  return { dims: [1, C, h, w], data: y };
}

/** Each pixel becomes a block of pixels */
function enlarge(x, _, { data: scales }) {
  const [, C, H, W] = x.dims;
  const [sh, sw] = scales.slice(2);
  const [h, w] = [H * sh, W * sw];
  const y = new Float32Array(C * h * w);
  for (let c = 0, at = 0; c < C; c++) for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) y[at++] = x.data[(c * H + Math.floor(r / sh)) * W + Math.floor(q / sw)];
  return { dims: [1, C, h, w], data: y };
}

function transpose(x, { perm }) {
  const dims = perm.map((from) => x.dims[from]);
  const step = x.dims.map((_, i) => size(x.dims.slice(i + 1)));
  const y = new Float32Array(x.data.length);
  const at = dims.map(() => 0);
  for (let i = 0; i < y.length; i++) {
    y[i] = x.data[at.reduce((sum, n, d) => sum + n * step[perm[d]], 0)];
    for (let d = dims.length - 1; d >= 0 && ++at[d] === dims[d]; d--) at[d] = 0;
  }
  return { dims, data: y };
}

function reshape(x, { data: shape }) {
  const dims = shape.map((n, i) => (n === 0 ? x.dims[i] : n));
  const rest = dims.indexOf(-1);
  if (rest !== -1) dims[rest] = x.data.length / -size(dims);
  return { dims, data: x.data };
}

const OPERATIONS = {
  Conv: ([x, weight, bias], options) => conv(x, weight, bias, options),
  Relu: ([x]) => ({ dims: x.dims, data: x.data.map((n) => (n > 0 ? n : 0)) }),
  Sigmoid: ([x]) => ({ dims: x.dims, data: x.data.map((n) => 1 / (1 + Math.exp(-n))) }),
  Add: ([a, b]) => ({ dims: a.dims, data: a.data.map((n, i) => n + b.data[i]) }),
  MaxPool: ([x], options) => maxPool(x, options),
  Resize: ([x, region, scales]) => enlarge(x, region, scales),
  Transpose: ([x], options) => transpose(x, options),
  Reshape: ([x, shape]) => reshape(x, shape),
};

/** What the model makes of its inputs: `{ input: { dims, data } }` */
export function runModel({ steps, learned, outputs }, inputs) {
  const known = { ...learned, ...inputs };
  for (const { run, from, to, options } of steps) {
    if (!OPERATIONS[run]) throw new Error(`This model needs ${run}, which is not supported.`);
    known[to] = OPERATIONS[run](from.map((name) => known[name]), options);
  }
  return Object.fromEntries(outputs.map((name) => [name, known[name]]));
}
