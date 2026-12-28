import { blend } from "../../kit/colors";
import { FONTS } from "../../kit/fonts";
import { arrive, mix, ramp, settle } from "../../kit/moves";
import { launchStudioBrand as brand } from "../../brands/launch-studio";

const { primary, primaryAccent, textPrimary: ink, surfaceSubtle: paper } = brand.colors;
const night = "#1f1b19";

/** A tiny film: what the example's screen is working on */
const film = (c: CanvasRenderingContext2D, t: number, w: number, h: number) => {
  const beat = Math.floor(t * 2) % 8;
  const after = (t * 2) % 1;
  const unit = Math.min(w, h * 1.3) / 100;
  const swap = beat >= 4;
  c.fillStyle = swap ? primary : paper;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h * 0.44);
  const size = 1 + settle(after / 2, 0.16, 18, 8);
  c.rotate((beat % 4) * 0.02);
  c.scale(size, size);
  c.fillStyle = swap ? "#ffffff" : primary;
  c.lineJoin = "round";
  c.strokeStyle = c.fillStyle;
  c.lineWidth = 5 * unit;
  const r = mix(13, 17, (beat % 4) / 3) * unit;
  c.beginPath();
  c.moveTo(0, -r);
  c.lineTo(r, r * 0.8);
  c.lineTo(-r, r * 0.8);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
  c.fillStyle = swap ? "#ffffff" : ink;
  c.font = `700 ${11 * unit}px ${FONTS.spaceGrotesk}`;
  c.textAlign = "center";
  c.fillText(["Write.", "Cut.", "Play.", "Launch."][beat % 4] as string, w / 2, h * 0.86);
  c.textAlign = "left";
};

/** The example's product screen: a preview above a timeline. Your film shows a recording of your product instead. */
export const studioScreen = (c: CanvasRenderingContext2D, t: number, w: number, h: number) => {
  const tall = h > w;
  const unit = (tall ? w : h * 1.2) / 100;
  c.fillStyle = night;
  c.fillRect(0, 0, w, h);
  const top = tall ? 12 * unit : 8 * unit;
  c.fillStyle = "#b8aea7";
  c.font = `600 ${(tall ? 4.6 : 3) * unit}px ${FONTS.inter}`;
  c.fillText("Launch Studio", 4 * unit, top - 2.6 * unit);
  c.textAlign = "right";
  c.fillText("Export", w - 5.4 * unit, top - 2.6 * unit);
  c.textAlign = "left";

  const down = h * (tall ? 0.6 : 0.62);
  const room = { x: 3 * unit, y: top, w: w - 6 * unit, h: down - top - 2 * unit };
  const ratio = tall ? 4 / 5 : 16 / 9;
  const [fw, fh] = room.w / room.h > ratio ? [room.h * ratio, room.h] : [room.w, room.w / ratio];
  c.save();
  c.beginPath();
  c.roundRect(w / 2 - fw / 2, room.y + (room.h - fh) / 2, fw, fh, 1.4 * unit);
  c.clip();
  c.translate(w / 2 - fw / 2, room.y + (room.h - fh) / 2);
  film(c, t, fw, fh);
  c.restore();

  const rows = 4;
  const gap = 1.4 * unit;
  const left = 4 * unit;
  const wide = w - 2 * left;
  const row = (h - down - 6 * unit - gap * rows) / rows;
  const colors = [primary, primaryAccent, "#8d827b", blend(primary, night, 0.55)];
  const parts = [[0, 0.26, 0.5, 0.74, 1], [0.04, 0.3, 0.62, 0.96], [0, 0.5, 1], [0, 1]];
  parts.forEach((cuts, i) => {
    const y = down + 4 * unit + i * (row + gap);
    cuts.slice(0, -1).forEach((from, n) => {
      const grown = arrive(ramp(t, -0.4 + n * 0.05, 0.1 + n * 0.05), 5);
      const width = ((cuts[n + 1] as number) - from) * wide - gap / 2;
      c.fillStyle = colors[i] as string;
      c.beginPath();
      c.roundRect(left + from * wide, y, width * grown, row, 0.9 * unit);
      c.fill();
      if (i !== 2) return;
      c.fillStyle = night;
      for (let x = 0; x < width - unit; x += 0.9 * unit) {
        const loud = 0.2 + 0.7 * Math.abs(Math.sin(x * 0.31 + n) * Math.cos(x * 0.113));
        c.fillRect(left + from * wide + x + 0.3 * unit, y + (row * (1 - loud)) / 2, 0.36 * unit, row * loud);
      }
    });
  });
  const x = left + wide * ((t / 4) % 1);
  c.fillStyle = "#ffffff";
  c.fillRect(x - 0.25 * unit, down + 1.4 * unit, 0.5 * unit, h);
  c.beginPath();
  c.arc(x, down + 1.6 * unit, 1.1 * unit, 0, 7);
  c.fill();
};
