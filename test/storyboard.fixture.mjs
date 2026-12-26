/** An invented app with shared shopping lists, written the way a chat writes it. */
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="13" fill="#17724a"/><path d="M11 20h26l-3.200 14.200a3 3 0 0 1-2.900 2.300H17.100a3 3 0 0 1-2.900-2.300z" fill="#fff"/><path d="M18 20l5-9M30 20l-5-9" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';

const item = (id, name, amount, who) =>
  `<li id="${id}" class="flex items-center gap-4 px-6 h-[76px]"><span class="tick size-6 shrink-0 rounded-full border-2 border-ink/20"></span><span class="name flex-1 text-[22px] font-medium">${name}</span><span class="text-lg text-soft">${amount}</span><i class="face ${who}"></i></li>`;

export const EXAMPLE = {
  title: "Shared lists in Basket",
  brand: {
    name: "Basket",
    url: "basket.example",
    mode: "light",
    colors: { primary: "#17724a", background: "#efeee6", surface: "#ffffff", text: "#1b2a22", mutedText: "#66736b", accent: "#f2b440" },
    headingFont: "Bricolage Grotesque",
    bodyFont: "Figtree",
    logoSvg: LOGO,
    foundIn: ["app/globals.css", "app/layout.tsx"],
  },
  css: `@theme { --color-leaf: #17724a; --color-ink: #1b2a22; --color-soft: #66736b; --color-paper: #f8f7f2; --font-sans: Figtree; --font-display: "Bricolage Grotesque"; }
.face { width: 30px; height: 30px; border-radius: 50%; flex: none; }
.leo { background: #f2b440; } .mia { background: #e2795b; }
.done .name { text-decoration: line-through; color: #98a39c; }
.done .tick { background: #17724a; border-color: #17724a; }`,
  screens: [
    {
      id: "list",
      tailwind: true,
      width: 1280,
      height: 720,
      tall: { width: 620, height: 900 },
      address: "basket.example/weekend",
      html: `<div class="flex min-h-screen bg-paper text-ink">
<aside class="hidden md:flex w-64 shrink-0 flex-col gap-1 border-r border-ink/10 p-5 text-lg">
<div class="mb-6 flex items-center gap-3 font-display text-2xl font-bold"><span class="size-9">${LOGO}</span>Basket</div>
<span class="rounded-xl bg-leaf/10 px-4 py-2.5 font-semibold text-leaf">Weekend</span><span class="px-4 py-2.5 text-soft">Pharmacy</span><span class="px-4 py-2.5 text-soft">Birthday party</span></aside>
<main class="flex-1 p-8 md:px-10 md:py-8">
<header class="mb-7 flex items-center justify-between"><h1 class="font-display text-4xl font-bold">Weekend</h1>
<div class="flex items-center gap-4"><span id="joined" class="flex items-center gap-2 text-soft"><i class="face mia"></i>Mia joined</span>
<button id="share" class="rounded-xl bg-leaf px-6 py-3 text-lg font-semibold text-white">Share list</button></div></header>
<input id="new" placeholder="Add an item" class="mb-5 h-16 w-full rounded-2xl border border-ink/15 bg-white px-6 text-xl placeholder:text-soft">
<ul class="divide-y divide-ink/8 rounded-2xl border border-ink/10 bg-white">
${item("milk", "Oat milk", "2 cartons", "leo")}${item("tomatoes", "Tomatoes", "6", "leo")}${item("bread", "Sourdough", "1 loaf", "leo")}${item("basil", "Basil", "1 pot", "leo")}${item("coffee", "Coffee beans", "250 g", "mia")}
</ul></main></div>`,
    },
  ],
  scenes: [
    { type: "title", seconds: 2, text: "You both bought milk", highlight: "both" },
    {
      type: "screen",
      seconds: 4.5,
      into: "zoom",
      screen: "list",
      captions: [{ text: "Share a list once" }],
      steps: [
        { at: 0.5, do: "focus", target: "header", zoom: 1.5 },
        { at: 1.5, do: "click", target: "#share" },
        { at: 1.9, do: "show", target: "#joined" },
        { at: 3.1, do: "wide" },
        { at: 0, do: "hide", target: "#coffee" },
      ],
    },
    {
      type: "screen",
      seconds: 6,
      into: "cut",
      screen: "list",
      captions: [{ text: "Everyone adds to the same one" }, { at: 3.5, text: "Bought is bought, for both of you" }],
      steps: [
        { at: 0.4, do: "type", target: "#new", text: "Coffee beans" },
        { at: 1.9, do: "show", target: "#coffee" },
        { at: 2.8, do: "focus", target: "#milk", zoom: 1.4 },
        { at: 3.7, do: "click", target: "#milk .tick" },
        { at: 3.8, do: "class", target: "#milk", add: "done" },
      ],
    },
    { type: "outro", seconds: 3.5, headline: "Two people, one list" },
  ],
  backdrop: "glow",
};
