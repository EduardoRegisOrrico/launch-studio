import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";
import timing from "../../../../public/projects/example/starter-song.timing.json";
import { AudioBed, cue, fitMusic, land, SfxTrack, useFormat } from "../../../kit";
import { blend, readable } from "../../../kit/colors";
import { arrive, bump, clamp, leave, mix, ramp, settle, smooth, travel } from "../../../kit/moves";
import { aim, device, distanceFor, type Face, glossy, Headline, type Kit, shake, type Shot, solidLogo, studioSet, ThreeFilm } from "../../../kit/three";
import { brand, SCREENS, WORDS } from "./words";

/**
 * 3D. The logo is the actor: it hops, kicks the product open, climbs three steps and lands next to its name.
 *
 *   0 to 2    the first words, and the logo
 *   2 to 6    a laptop or a phone with the product's screen, then close to it
 *   6 to 10   three steps, one thing on each
 *   10 to 16  the name, letter by letter, and the logo on the last hit of the song
 *
 * 120 BPM: a beat is half a second, a bar is two. Every position comes from the time alone.
 */
export const SOLID_STARTER_FPS = 60;
const FPS = SOLID_STARTER_FPS;
const LENGTH = 16;
export const SOLID_STARTER_DURATION = LENGTH * FPS;
/** The last hit of the song */
const HIT = 13;

const FACE: Face = { family: brand.fonts.display, weight: 700, tight: -0.03 };
const FONTS = [`700 40px ${brand.fonts.display}`, `600 40px ${brand.fonts.body}`, `600 40px ${brand.fonts.mono}`];

const { colors } = brand;
const dark = brand.mode === "dark";
/** The floor is a little away from the background: pure white and pure black have no shadows. */
const FLOOR = dark ? blend(colors.background, "#ffffff", 0.16) : blend(blend(colors.background, "#ffffff", 0.2), colors.primary, 0.045);
const INK = readable(FLOOR, colors.textPrimary, dark ? "#ffffff" : "#1c1917");
const STEPS = [dark ? blend(colors.surface, "#ffffff", 0.22) : "#ffffff", INK, colors.primary].map((color) => ({ color, text: readable(color, "#ffffff", dark ? colors.background : INK) }));

const type = (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.16 });
/** The largest size at which every line fits */
const fit = (lines: string[], width: number, largest: number) => {
  const widest = new Headline(FACE, lines, 1, type("#000000")).width;
  return Math.min(largest, width / widest);
};

/** How the logo gets from place to place: it ducks, flies, and gives way when it lands. */
const hop = (t: number, start: number, end: number, from: THREE.Vector3, to: THREE.Vector3, high: number) => {
  const k = ramp(t, start, end);
  const at = from.clone().lerp(to, k);
  // Up and down like anything that is thrown, whatever the height of the two places
  at.y = mix(from.y, to.y, k) + 4 * high * k * (1 - k);
  const duck = 0.2 * bump(t - (start - 0.14), 0.14) + Math.max(0, settle(t - end, 0.24, 17, 9));
  const flying = 0.12 * bump(t - start, end - start);
  return { at, squash: duck - flying };
};

/** Small jumps on the spot, on top of what the logo does anyway. They add up, so nothing snaps where one ends and the next begins. */
const hopping = (t: number, now: ReturnType<typeof hop>, lands: number[], long: number, high: number) =>
  lands.reduce((sum, end) => {
    const one = hop(t, end - long, end, sum.at, sum.at, high);
    return { at: one.at, squash: sum.squash + one.squash };
  }, now);

const build = async (kit: Kit): Promise<Shot[]> => {
  const { vertical } = kit;
  const pick = <T,>(wide: T, tall: T) => (vertical ? tall : wide);
  const logo = () => {
    if (brand.logoPath) return solidLogo(staticFile(brand.logoPath), { height: 1, color: colors.primary });
    const letter = new Headline(FACE, brand.name.slice(0, 1), 1.4, glossy(colors.primary), { depth: 0.24 });
    letter.place(1, () => 0);
    return Promise.resolve({ group: letter.group, width: letter.width, height: 1, depth: 0.24, materials: [] });
  };
  const pose = (group: THREE.Group, at: THREE.Vector3, size: number, squash: number, turn: number) => {
    group.position.copy(at);
    group.scale.set(size * (1 + squash * 0.6), size * (1 - squash), size * (1 + squash * 0.6));
    group.rotation.y = turn;
  };

  // ───────────── 0 to 2: the first words ─────────────
  const opening = async (): Promise<Shot> => {
    const set = studioSet(kit, FLOOR);
    const mark = await logo();
    const tall = pick(3.1, 2.1);
    const size = fit(WORDS.hook, pick(6.2, 3.5), pick(2.1, 1.5));
    const words = new Headline(FACE, WORDS.hook, size, type(INK));
    const wide = words.width + pick(0.9 + mark.width * tall, 0);
    const box = new THREE.Mesh(new RoundedBoxGeometry(mark.width * tall + 0.5, words.height + 0.5, 1.6, 5, 0.07), new THREE.MeshStandardMaterial({ color: FLOOR, roughness: 1, envMapIntensity: 0 }));
    box.castShadow = box.receiveShadow = true;
    box.position.set(0, (words.height + 0.5) / 2, -1.3);
    box.visible = vertical;
    words.group.position.set(pick(words.width / 2 - wide / 2, 0), 0, 0.3);
    const home = vertical ? new THREE.Vector3(0, words.height + 0.5, -1.3) : new THREE.Vector3(wide / 2 - (mark.width * tall) / 2, 0, 0);
    set.scene.add(mark.group, words.group, box);
    const height = vertical ? words.height + 0.5 + tall : Math.max(tall, words.height);
    const far = distanceFor(set.camera, wide * pick(1.22, 1.12), height * pick(1.75, 1.5));
    return {
      from: 0,
      to: 2,
      look: (t) => ({ vignette: 0.18, exposure: 1 }),
      draw: (t, pass) => {
        words.place(t, () => -0.03);
        const now = hopping(t, { at: home.clone(), squash: 0 }, [0.5, 1, 1.5], 0.3, 0.5);
        const out = leave(ramp(t, 1.74, 2), 2);
        now.at.y += out * 9;
        const duck = 0.22 * bump(t - 1.58, 0.18);
        pose(mark.group, now.at, tall, now.squash + settle(t, 0.1, 17, 7) + duck - out * 0.25, -0.35 + [0.2, 0.7, 1.2].reduce((sum, at) => sum + travel(ramp(t, at, at + 0.3)) * ((2 * Math.PI) / 3), 0));
        set.light(pass, new THREE.Vector3(0, 1.2, 0));
        const hit = shake(t, [[0, 0.1], [0.5, 0.03], [1, 0.03], [1.5, 0.05]]);
        const eye = new THREE.Vector3(mix(-0.5, 0.3, t / 2), height * 0.62, far - t * 0.32).add(hit);
        aim(set.camera, eye, new THREE.Vector3(0, height * pick(0.47, 0.52), 0).add(hit), pass, { size: 0.09, focus: far - 0.3 });
        return set;
      },
    };
  };

  // ───────────── 2 to 6: the product ─────────────
  const product = async (): Promise<Shot[]> => {
    const set = studioSet(kit, INK === colors.textPrimary && !dark ? blend(INK, "#ffffff", 0.14) : FLOOR);
    const mark = await logo();
    const thing = device(pick("laptop", "phone"), kit.screen(pick("wide", "tall")), { height: pick(3, 5), color: dark ? "#8a8a90" : "#d9d9dc" });
    set.scene.add(thing.group, mark.group);
    const kick = 2;
    const small = pick(1.15, 0.95);
    const side = new THREE.Vector3(pick(2.35, 1.1), 0, pick(1.2, 1.3));
    const place = (t: number) => {
      if (vertical) {
        // A phone has no lid: it stands up when the logo hits the floor.
        const up = arrive(ramp(t, kick, kick + 0.34), 6);
        thing.group.rotation.set(mix(-Math.PI / 2 + 0.02, 0, up) + settle(t - kick - 0.2, 0.05, 15, 6), 0.18 - 0.05 * (t - 2), 0);
        thing.group.position.set(0, 0.12 * (1 - up), 0.3 - 0.8 * (1 - up));
      } else {
        thing.open(arrive(ramp(t, kick, kick + 0.4), 6) + settle(t - kick - 0.22, 0.05, 15, 6));
        thing.group.rotation.y = -0.2 + 0.05 * (t - 2);
        thing.group.position.set(-0.7, 0.1 * bump(t - kick, 0.2), -1.2);
      }
      thing.screen.material.uniforms.light!.value = smooth(ramp(t, kick + 0.1, kick + 0.4));
    };
    const show = (t: number) => {
      const flight = hop(t, kick - 0.5, kick, new THREE.Vector3(side.x + 1.5, 6, side.z), side, 0);
      const now = hopping(t, flight, [3, 3.5], 0.28, 0.34);
      pose(mark.group, now.at, small, now.squash, 0.3 + travel(ramp(t, 2.72, 3)) * -2 * Math.PI);
    };
    const wide = distanceFor(set.camera, pick(thing.width * 1.95, 3.9), pick(4.6, 7));
    const center = thing.height * pick(0.42, 0.5);
    const first: Shot = {
      from: 2,
      to: 4,
      look: () => ({ vignette: 0.5 }),
      draw: (t, pass) => {
        place(t);
        show(t);
        set.light(pass, new THREE.Vector3(0, 1.4, 0));
        const hit = shake(t, [[kick, 0.14]]);
        const near = smooth(ramp(t, 2, 4));
        const eye = new THREE.Vector3(mix(1.2, -0.2, near), mix(2.6, 2.1, near), wide * (1 - 0.07 * near) + 0.8 * Math.exp(-7 * (t - 2))).add(hit);
        aim(set.camera, eye, new THREE.Vector3(pick(-0.12, 0), center, 0).add(hit), pass, { size: 0.09, focus: wide - 0.2 });
        return set;
      },
    };
    const second: Shot = {
      from: 4,
      to: 6,
      look: () => ({ vignette: 0.45 }),
      draw: (t, pass) => {
        place(t);
        mark.group.position.set(0, -20, 0);
        // Along the screen, close enough to read it
        const k = (t - 4) / 2;
        const screen = thing.screen.getWorldPosition(new THREE.Vector3());
        const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(thing.screen.getWorldQuaternion(new THREE.Quaternion()));
        const seen = distanceFor(set.camera, pick(4.1, 2.3), pick(2.2, 4));
        const target = screen.clone().add(new THREE.Vector3(mix(-0.32, 0.12, k), mix(pick(0.28, 0.75), pick(-0.12, 0.1), k), 0));
        const eye = target.clone().addScaledVector(ahead, seen * mix(1, 0.94, k)).add(new THREE.Vector3(mix(-1.5, 0.9, smooth(k)) * pick(1, 0.7), mix(-0.5, 0.25, k), 0));
        set.light(pass, new THREE.Vector3(0, 1.4, 0));
        aim(set.camera, eye, target, pass, { size: 0.07, focus: eye.distanceTo(target) }, [mix(-0.05, 0.02, k), 1, 0]);
        return set;
      },
    };
    return [first, second];
  };

  // ───────────── 6 to 10: three steps ─────────────
  const steps = async (): Promise<Shot> => {
    const set = studioSet(kit, FLOOR, { reach: 13 });
    const mark = await logo();
    const block = { w: pick(4.7, 3.1), d: 2.4 };
    const size = fit(WORDS.steps, block.w * 0.84, 0.95);
    const tall = pick(1.5, 1.25);
    const tops = WORDS.steps.map((text, i) => {
      const { color, text: ink } = STEPS[i % STEPS.length] as (typeof STEPS)[number];
      const high = pick(1.5 + i * 1.25, 1.5 + i * 2.05);
      const x = pick((i - 1) * (block.w + 0.12), (i - 1) * 0.5);
      const z = pick(-i * 0.35, -i * 1.5);
      const body = new THREE.Mesh(new RoundedBoxGeometry(block.w, high, block.d, 5, 0.07), new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.3, specularIntensity: 0.4 }));
      body.castShadow = body.receiveShadow = true;
      const words = new Headline(FACE, text, size, type(ink), { depth: 0.12 });
      set.scene.add(body, words.group);
      return { body, words, high, x, z, front: z + block.d / 2, at: 6 + i };
    });
    set.scene.add(mark.group);
    const top = (i: number) => new THREE.Vector3(tops[i]!.x, tops[i]!.high, tops[i]!.z);
    const last = tops.length - 1;
    const all = pick(distanceFor(set.camera, block.w * 3.5, 7), distanceFor(set.camera, 4.6, 9.4));
    const close = distanceFor(set.camera, block.w * pick(1.6, 1.25), pick(3.9, 4.6));
    return {
      from: 6,
      to: 10,
      look: (t) => ({ vignette: 0.18, exposure: 1 + 0.4 * leave(ramp(t, 9.88, 10), 2) }),
      draw: (t, pass) => {
        let now = hop(t, 5.6, 6, top(0).add(new THREE.Vector3(-2, 5, 0)), top(0), 0);
        for (let i = 1; i <= last; i++) if (t > 6 + i - 0.44) now = hop(t, 6 + i - 0.3, 6 + i, top(i - 1), top(i), 0.9);
        now = hopping(t, now, [6.5, 7.5, 8.5, 9], 0.24, 0.22);
        const out = leave(ramp(t, 9.68, 10), 2);
        now.at.y += out * 8;
        pose(mark.group, now.at, tall, now.squash + 0.24 * bump(t - 9.5, 0.2) - 0.25 * out, 0.12 - travel(ramp(t, 6.7, 7)) * 2 * Math.PI + travel(ramp(t, 7.7, 8)) * 2 * Math.PI);
        tops.forEach(({ body, words, high, x, z, front, at }) => {
          // The step gives way under the logo, and that throws the words out of it.
          const sink = Math.max(0, settle(t - at, 0.14, 16, 8));
          body.scale.y = (high - sink) / high;
          body.position.set(x, (high - sink) / 2, z);
          words.group.position.set(x, high - sink - size * 0.72 - 0.34, front);
          words.place(t, () => at + 0.06, 0.5, 0.09);
          words.letters.forEach(({ mesh }) => {
            mesh.position.z = 0.05 - 0.2 * (1 - ramp(t, at, at + 0.06)) + Math.max(0, settle(t - at - 0.04, 0.22, 15, 8));
            mesh.visible = t > at;
          });
        });
        const back = smooth(ramp(t, 8.62, 9.4));
        const climb = tops.slice(1).reduce((sum, { at }) => sum + travel(ramp(t, at - 0.42, at + 0.1)), 0);
        const [a, b] = [tops[Math.floor(climb)]!, tops[Math.min(last, Math.floor(climb) + 1)]!];
        const k = climb % 1;
        const target = new THREE.Vector3(mix(a.x, b.x, k), mix(a.high, b.high, k) + pick(0.1, 0.05), mix(a.front, b.front, k));
        const whole = new THREE.Vector3(0, pick(2.55, 3.9), 0);
        const eye = target.clone().add(new THREE.Vector3(mix(1.1, 0.4, ramp(t, 6, 9)), 0.55, close - 0.18 * (t - 6)));
        eye.lerp(new THREE.Vector3(pick(-0.6, 0.2), pick(3.1, 4.6), all - 0.25 * (t - 9)), back);
        target.lerp(whole, back);
        const hit = shake(t, tops.map(({ at }): [number, number] => [at, 0.07]));
        set.light(pass, new THREE.Vector3(target.x * 0.7, 1.6 + target.y * 0.3, 0));
        aim(set.camera, eye.add(hit), target.add(hit), pass, { size: 0.09, focus: eye.distanceTo(target) - 0.2 });
        return set;
      },
    };
  };

  // ───────────── 10 to 16: the name ─────────────
  const ending = async (): Promise<Shot> => {
    const set = studioSet(kit, FLOOR);
    const mark = await logo();
    const lines = vertical ? brand.name.split(" ") : [brand.name];
    const size = fit(lines, pick(7.2, 3.3), pick(1.6, 1.25));
    const name = new Headline(FACE, lines, size, type(INK));
    const tall = pick(size * 1.5, 1.9);
    const gap = size * 0.34;
    const wide = pick(name.width + gap + mark.width * tall, name.width);
    name.group.position.set(pick(wide / 2 - name.width / 2, 0), 0, 0);
    const home = vertical ? new THREE.Vector3(0, name.height, 0) : new THREE.Vector3(-wide / 2 + (mark.width * tall) / 2, 0, 0);
    set.scene.add(mark.group, name.group);
    const count = name.letters.length;
    const lands = (i: number) => 10.06 + (Math.floor((i * 16) / count) / 16) * 2;
    const height = pick(tall, name.height + tall);
    const far = distanceFor(set.camera, wide * pick(1.22, 1.24), height * pick(2.4, 1.9));
    return {
      from: 10,
      to: LENGTH,
      look: () => ({ vignette: 0.18 }),
      draw: (t, pass) => {
        const shock = t - HIT;
        name.letters.forEach(({ mesh, home: own }, i) => {
          // The lowest line comes first, so nothing stands on air.
          const at = lands(vertical ? (i + [...(lines[0] ?? "")].length * (lines.length - 1)) % count : i);
          const drop = 1 - ramp(t, at - 0.26, at) ** 2;
          mesh.visible = t > at - 0.26;
          const near = Math.abs(own.x + name.group.position.x - home.x);
          const jump = vertical ? -Math.max(0, settle(shock, 0.12, 17, 9)) * (own.y / name.height) : 0.5 * bump(shock - near * 0.025, 0.3) * Math.exp(-near * 0.22);
          mesh.position.set(own.x, own.y + drop * 5 + Math.max(0, settle(t - at, 0.12, 15, 11)) + jump, 0);
          mesh.rotation.set(0, 0, drop * 0.3 * (i % 2 ? 1 : -1) + (shock > 0 ? settle(shock - near * 0.025, 0.05, 14, 7) * (i % 2 ? 1 : -1) : 0));
        });
        const fall = hop(t, HIT - 0.42, HIT, home.clone().setY(home.y + 9), home, 0);
        fall.at.y = home.y + 9 * (1 - ramp(t, HIT - 0.42, HIT) ** 2);
        mark.group.visible = t > HIT - 0.42;
        pose(mark.group, fall.at, tall, fall.squash, -0.5 * (1 - ramp(t, HIT - 0.42, HIT)) - 0.22 + 0.05 * clamp(shock, 0, 3));
        set.light(pass, new THREE.Vector3(0, 1.2, 0));
        const hit = shake(t, [[HIT, 0.2]]);
        const push = smooth(ramp(t, 10, 13)) * 0.5 + arrive(ramp(t, 13, 16), 2) * 0.35;
        const eye = new THREE.Vector3(mix(0.9, 0, smooth(ramp(t, 10, 14))), height * 0.8, far - push).add(hit);
        aim(set.camera, eye, new THREE.Vector3(0, height * pick(0.36, 0.44), 0).add(hit), pass, { size: 0.1, focus: far - push });
        return set;
      },
    };
  };

  const shots = await Promise.all([opening(), product(), steps(), ending()]);
  return shots.flat();
};

/** Type that is read, not looked at: on top of the picture, sharp */
const Say: React.FC<{ text: string; from: number; to: number; mono?: boolean; color: string; shade?: boolean }> = ({ text, from, to, mono, color, shade }) => {
  const t = useCurrentFrame() / FPS;
  const { pick, safe } = useFormat();
  if (t < from || t >= to) return null;
  return (
    <div
      style={{
        position: "absolute",
        inset: "auto 0 0",
        padding: `${pick(260, 420)}px ${safe.x}px ${pick(76, safe.bottom + 90)}px`,
        // Words over a screen need quiet ground, whatever the screen shows.
        background: shade ? "linear-gradient(transparent, rgba(8, 8, 9, 0.86) 58%)" : undefined,
        textAlign: "center",
        fontFamily: mono ? brand.fonts.mono : brand.fonts.display,
        fontWeight: mono ? 600 : 700,
        fontSize: mono ? pick(40, 40) : pick(76, 76),
        letterSpacing: mono ? 0 : "-0.025em",
        lineHeight: 1.12,
        color,
      }}
    >
      {text.split(" ").map((part, i) => {
        const k = arrive(ramp(t, from + 0.06 + i * 0.05, from + 0.44 + i * 0.05), 7);
        return (
          <span key={i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "bottom", padding: "0 0.12em 0.12em" }}>
            <span style={{ display: "inline-block", transform: `translateY(${(1 - k) * 115}%)` }}>{part}</span>
          </span>
        );
      })}
    </div>
  );
};

const music = fitMusic(timing, { endingSec: 37, landAt: HIT * FPS, fps: FPS });
const VOLUME = 0.34;
const at = (seconds: number) => Math.round(seconds * FPS);
const SOUNDS = [
  ...[0.5, 1, 1.5].map((t) => cue("hit-soft", 0.5)(at(t))),
  land("whoosh-fast", 0.6)(at(1.96)),
  cue("hit-wood", 0.9)(at(2)),
  cue("latch", 0.6)(at(2.05)),
  ...[3, 3.5].map((t) => cue("hit-soft", 0.4)(at(t))),
  land("whoosh-clean", 0.5)(at(4)),
  ...[6, 7, 8].map((t) => cue("hit-wood", 0.9)(at(t))),
  ...[6.06, 7.06, 8.06].map((t) => cue("pop", 0.6)(at(t))),
  land("whoosh-fast", 0.6)(at(9.94)),
  ...Array.from({ length: 8 }, (_, i) => cue("hit-soft", 0.36)(at(10.06 + i / 4))),
  land("reverse-whoosh", 0.5)(at(HIT)),
  cue("hit-deep", 0.7)(at(HIT)),
  cue("chime")(at(HIT) + 6),
];

export const SolidStarter: React.FC<{ quality?: number }> = ({ quality }) => (
  <AbsoluteFill style={{ backgroundColor: FLOOR }}>
    <ThreeFilm build={build} fonts={FONTS} screens={SCREENS} quality={quality} />
    <Say text={WORDS.screen} from={4} to={6} color="#ffffff" shade />
    <Say text={WORDS.close} from={13.5} to={LENGTH} mono color={INK} />
    <AudioBed src="projects/example/starter-song.mp3" volume={VOLUME} fadeInFrames={4} fadeOutFrames={50} fit={music} />
    <SfxTrack cues={SOUNDS} musicDb={(frame) => music.levelDb(frame) + 20 * Math.log10(VOLUME)} />
  </AbsoluteFill>
);
