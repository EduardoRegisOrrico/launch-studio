/**
 * The sound library: what each sound is for, and the exact file every take was made from.
 *
 * Mice, keys, switches, paper and other physical things are recordings. Sounds that exist only on a screen
 * (risers, logo stings, count-ups) are designed, and come from kits that were chosen by ear.
 * Everything is CC0. Each source is pinned to a commit, so the library can be built again.
 */
const github = (repo, commit, folder) => ({ repo, commit, folder });
const FREE = "Robj1925/free-sfx-library";
const FREE_AT = "813cc8a0956de622a273504a2d173e1462894e3b";

export const SOURCES = {
  soundkit: { ...github(FREE, FREE_AT, "sounds/soundkit/sfx"), credit: "SoundKit by Soundza" },
  burnes: { ...github(FREE, FREE_AT, "sounds/lavender-cc0-sounds"), credit: "Ben Burnes" },
  rubberduck: { ...github(FREE, FREE_AT, "sounds/lavender-cc0-sounds"), credit: "rubberduck" },
  kenney: { ...github(FREE, FREE_AT, "sounds/lavender-cc0-sounds"), credit: "Kenney" },
  redeclipse: { ...github(FREE, FREE_AT, "sounds/redeclipse-ambience"), credit: "garsipal" },
  freesound: { ...github(FREE, FREE_AT, "sounds/barty-motion-graphics"), credit: "Freesound recordists, chosen by Barty-Bart" },
  patter: { ...github("SupernovaIa/patter", "62dc1457a4d37d6020ef7e6cca45b1ff15f586ca", "Resources/Packs"), credit: "Freesound recordists, cut by Patter" },
  wyzowl: { ...github("wyzowl/sfx-kit", "92780e7ab0cdfb557497a988089c47f46e8c7412", "sounds"), credit: "SFX Kit by Wyzowl", designed: true },
};

/** `play`: "rotate" takes the next take, "climb" goes up and back down, "pick" always plays the same one. */
export const GROUPS = {
  mouse: { about: "Mouse, buttons and taps: something small is pressed", play: "pick", target: -24 },
  switches: { about: "Switches, latches, locks and mechanisms", play: "pick", target: -23 },
  keyboard: { about: "Single keys of seven keyboards, and people typing", play: "rotate", target: -29 },
  pops: { about: "Something appears or disappears", play: "pick", target: -22 },
  answers: { about: "The interface replies: arrived, sent, saved, refused, paid", play: "pick", target: -25 },
  moves: { about: "Something travels: whooshes, swishes, swipes, zooms", play: "rotate", target: -24 },
  hits: { about: "Something lands: a card, a title, a logo", play: "rotate", target: -20 },
  builds: { about: "Tension before a cut, and release after it", play: "pick", target: -23 },
  objects: { about: "Paper, pens, cards, coins, cloth, glass and water", play: "rotate", target: -25 },
  screen: { about: "Data, glitches, scans, counters and shimmer", play: "pick", target: -25 },
  endings: { about: "Logo stings and applause: the last thing heard", play: "pick", target: -21 },
  places: { about: "Backgrounds, played under a scene with <AudioBed>", play: "pick", target: -34 },
};

const from = (source) => (...files) => files.map((file) => ({ source, file }));
const kit = (...names) => from("soundkit")(...names.map((name) => `${name}.wav`));
const wyzowl = (folder, ...names) => from("wyzowl")(...names.map((name) => `${folder}/${name}.wav`));
const freesound = from("freesound");
/** `name 1.wav` to `name <count>.wav` of one of Ben Burnes' packs. */
const burnes = (pack, name, count) => from("burnes")(...Array.from({ length: count }, (_, i) => `${pack}/${name} ${i + 1}.wav`));
const rubberduck = (pack, name, count, start = 1) => from("rubberduck")(...Array.from({ length: count }, (_, i) => `${pack}/${name}_${String(i + start).padStart(2, "0")}.ogg`));
const kenney = (pack, ...names) => from("kenney")(...names.map((name) => `kenney_${pack}/Audio/${name}.ogg`));
const impact = (name) => kenney("impactsounds", ...[0, 1, 2, 3, 4].map((n) => `${name}_00${n}`));
const numbered = (name, count) => Array.from({ length: count }, (_, i) => `${name}${i + 1}`);
/** A key goes down and comes up again: two recordings of the same keyboard. */
const keys = (pack, count) => Array.from({ length: count }, (_, i) => ({ source: "patter", file: `${pack}/down-${String(i + 1).padStart(2, "0")}.wav`, then: `${pack}/up-${String(i + 1).padStart(2, "0")}.wav` }));

const KEYBOARD = "bb - Keyboard Sounds (Mar 2021)";
const MECHANISMS = "bb - Smol Mechanisms (May 2021)";
const TOOLBOX = "bb - Toolbox Rummaging (Sept 2021)";
const BOOKS = "bb - Books Paper Writing (Jan 2021)";
const SHOP = "BB_Retail Therapy Sample Pack";
const PLOPS = "bb - Bottle Plops (Apr 2021)";
const AIR = "Micro Pack - Organic Wooshes";
const FANS = "bb - Fans and Drones (Jul 2021)";

/**
 * `one` keeps only the first event of a recording that holds several, such as three clicks in a row.
 * `click` is for a button recorded slowly: its press and its release are brought together.
 * `most` is the longest a take may be, in seconds, and `around` what is kept before and after its strongest moment.
 * `play` overrides the group's.
 */
const sound = (group, about, takes, more = {}) => ({ group, about, takes, ...more });
const ONE = { one: true };

export const SOUNDS = {
  // ------------------------------------------------ mouse
  "mouse-click": sound("mouse", "Gaming mouse (Glorious Model D), seven clicks", burnes(KEYBOARD, "Model D - Switch", 7), { click: true, play: "rotate" }),
  "mouse-click-other": sound("mouse", "Six other mice, from soft to sharp", kit("mouse-click", "standard-mouse-click", "soft-mouse-click", "mouse-button-click", "mouse-click-crisp", "sharp-mouse-click"), ONE),
  "mouse-release": sound("mouse", "The button comes back up, for a drag that ends", kit("mouse-release"), ONE),
  "button-push": sound("mouse", "A plastic button, pushed", burnes(KEYBOARD, "Button - Push", 5), { one: true, play: "rotate" }),
  "button-click": sound("mouse", "A small click button in the hand", burnes(MECHANISMS, "Click Button", 4), { one: true, play: "rotate" }),
  "ui-click": sound("mouse", "Clean interface clicks", kit("ui-click", "short-ui-click", "ui-submit-click", "soft-ui-button-click", "crisp-block-click", "menu-selection-click", "digital-click", "retro-menu-click"), ONE),
  "ui-tap": sound("mouse", "Softer than a click, for touch screens", kit("soft-ui-tap", "waterdrop-ui-click", "bubble-pop-ui-tap", "select-1"), ONE),
  "ui-hover": sound("mouse", "The pointer passes over something", kit("modern-ui-hover", "bright-ui-hover", "ui-hover-beep", "rollover-2", "tick-1"), ONE),
  "finger-snap": sound("mouse", "Fingers snap", kit("finger-snap", "quick-finger-snap", "roomy-finger-snap"), ONE),

  // ------------------------------------------------ switches
  "light-switch": sound("switches", "A light switch on the wall: on, off, and a soft one", kit("light-switch-click", "light-switch-click-off", "soft-light-switch-click"), ONE),
  "switch-heavy": sound("switches", "Heavy switches with body: a machine is turned on", [...rubberduck("100-CC0-SFX", "switch", 2), ...rubberduck("100-cc0-sfx-2", "sfx100v2_switch", 2)]),
  "switch-flashlight": sound("switches", "The sharp click of a flashlight's button", burnes(TOOLBOX, "Flashlight Clicky", 2), { one: true, play: "rotate" }),
  "switch-small": sound("switches", "Small switches and levers, each one different", kenney("uiaudio", ...numbered("switch", 16)), ONE),
  "toggle-on": sound("switches", "An interface toggle turns on", kit("ui-toggle-switch-on", "toggle-1", "toggle-switch"), ONE),
  "toggle-off": sound("switches", "An interface toggle turns off", kit("ui-toggle-switch-off", "toggle-2", "toggle-3"), ONE),
  latch: sound("switches", "A metal latch or clasp", [...kenney("rpgaudio", "metalLatch", "metalClick"), ...burnes(TOOLBOX, "Click", 2)], ONE),
  "lock-open": sound("switches", "A padlock and two locks open", [...kit("small-padlock-opening"), ...rubberduck("100-CC0-wood-metal-SFX", "lock_open", 1), ...rubberduck("100-cc0-sfx-2", "sfx100v2_lock_open", 1)]),
  "lock-turn": sound("switches", "A key turns in a lock", [...rubberduck("80-CC0-RPG-SFX", "lock", 3), ...rubberduck("100-CC0-SFX", "key_open", 2)]),
  spring: sound("switches", "Spring-loaded blade and plastic, snapping into place", [...burnes(MECHANISMS, "Spring Loaded Blade", 5), ...burnes(MECHANISMS, "Spring Loaded Plastic", 5)], { play: "rotate" }),
  ratchet: sound("switches", "A ratchet turns, muted and harsh", [...burnes(MECHANISMS, "Ratchet Muted", 5), ...burnes(MECHANISMS, "Ratchet Harsh", 3)], { most: 3 }),
  drawer: sound("switches", "A drawer closes", burnes(TOOLBOX, "Close Drawer", 2)),
  door: sound("switches", "Doors close, from light to heavy", [...kenney("rpgaudio", ...numbered("doorClose_", 4)), ...rubberduck("100-CC0-SFX", "door_close", 4)]),

  // ------------------------------------------------ keyboard
  "key-laptop": sound("keyboard", "Low-profile keys (Keychron K7 Pro)", keys("lowprofile", 10)),
  "key-creamy": sound("keyboard", "Deep and soft, a lubed custom keyboard", keys("creamy", 10)),
  "key-smooth": sound("keyboard", "Lubed linear switches (Gateron Yellow)", keys("gateron", 10)),
  "key-classic": sound("keyboard", "Leopold FC660M with brown switches", keys("leopold", 10)),
  "key-clack": sound("keyboard", "Loud, bright linear switches", keys("clack", 10)),
  "key-clicky": sound("keyboard", "Blue switches, with their click", keys("blue", 8)),
  "key-gaming": sound("keyboard", "Cooler Master gaming keyboard", keys("cooler", 10)),
  "key-single": sound("keyboard", "One key alone, in five recordings", kit("mechanical-keyboard-keystroke", "mechanical-keyboard-click", "clicky-keyboard-click", "computer-keyboard-click", "soft-keyboard-click"), { one: true, play: "pick" }),
  "key-space": sound("keyboard", "Space bar", kit("space-bar-keystroke", "spacebar-keystroke"), ONE),
  "key-combo": sound("keyboard", "Two or three keys together, as in a shortcut", burnes(KEYBOARD, "Keyboard - Key Combo", 5)),
  typing: sound("keyboard", "A person typing: two at normal speed, one slower, three other keyboards", [...burnes(KEYBOARD, "Keyboard - Typing", 2), ...from("burnes")(`${KEYBOARD}/Keyboard - Typing Slower.wav`), ...freesound("typing/fs-447909-keyboard-typing.ogg", "typing/fs-323432-typing.ogg", "typing/fs-79388-keyboard-typing-wav.ogg")], { play: "pick", most: 6 }),
  "typewriter-bell": sound("keyboard", "The bell at the end of a typewriter's line", kit("typewriter-ding"), { play: "pick" }),

  // ------------------------------------------------ pops
  "pop-mouth": sound("pops", "Pops made with the mouth: round and natural", kit("clean-mouth-pop", "crisp-mouth-pop", "lip-pop", "pop-lip-cork", "mouth-bubble-pop-2", "vocal-bubble-pop"), ONE),
  "pop-short": sound("pops", "Short, neutral pops", [...kit("short-pop", "low-bubble-pop", "cartoon-pop", "plop-2"), ...freesound("pop/fs-824189-pop-in-sfx.ogg", "pop/fs-447910-plop.ogg")], ONE),
  "pop-in": sound("pops", "Appears: small, medium, large", wyzowl("pops", "pop-small-in", "pop-medium-in", "pop-large-in")),
  "pop-out": sound("pops", "Disappears: small, medium, large", wyzowl("pops", "pop-small-out", "pop-medium-out", "pop-large-out")),
  "pop-bubble": sound("pops", "Bubbles", [...kit("bubble-1", "bubble-1-2"), ...wyzowl("pops", "pop-small-bubble", "pop-medium-bubble", "pop-large-bubble")]),
  "pop-bottle": sound("pops", "Air leaves a bottle", burnes(PLOPS, "Plop - Airy", 4), { most: 0.5, play: "rotate" }),
  cork: sound("pops", "A cork comes out", kit("champagne-cork-pop", "magic-potion-cork-pop"), ONE),
  balloon: sound("pops", "A balloon bursts", kit("cartoon-balloon-pop"), ONE),
  party: sound("pops", "A party popper, and confetti", [...kit("party-popper-pop-with-air-rush"), ...wyzowl("celebration", "celebration-popper", "celebration-confetti")]),
  poof: sound("pops", "Vanishes in a puff, bursts, dissolves, forms", [...kit("magical-appearance-poof"), ...wyzowl("appear-and-vanish", "appear-poof", "appear-burst", "appear-dissolve", "appear-materialise")]),
  open: sound("pops", "A window or menu opens", kit("open-1", "open-2", "maximize-1", "cute-pop-up-zip")),
  close: sound("pops", "A window or menu closes", kit("close-1", "close-2", "minimize-1", "back-1")),

  // ------------------------------------------------ answers
  notify: sound("answers", "Something new arrived", kit("bright-notification-chime", "chime-notification", "high-chime-notification", "pop-up-notification-chime", "phone-notification-chime", "bright-bell-synth-notification", "ui-chime", "two-tone-hint-chime")),
  "message-in": sound("answers", "A message arrives", wyzowl("notifications", "notification-message-in-clear", "notification-message-in-soft")),
  "message-out": sound("answers", "A message is sent", wyzowl("notifications", "notification-message-out-clear", "notification-message-out-soft")),
  confirm: sound("answers", "Saved, done, checked", kit("confirm-ui-chime", "confirm-ui-beep", "confirmation-1", "affirmative-decision-chime", "cute-ui-confirm", "success-beep", "power-up-apply-chime")),
  success: sound("answers", "It worked: bigger than a confirmation", [...kit("glockenspiel-success-chime", "sci-fi-success-chime", "achievement-sparkle"), ...wyzowl("notifications", "notification-success-chime", "notification-success-warm", "notification-success-soft", "notification-success-pluck", "notification-success-sparkle")]),
  error: sound("answers", "Not possible", kit("error-notification-tone", "error-1", "error-5", "clean-digital-error", "minimalist-sci-fi-ui-error", "error-wrong-action", "computer-error-beep")),
  buzzer: sound("answers", "Wrong answer, as in a game show", kit("incorrect-buzzer", "quick-wrong-buzzer", "wrong-answer-buzzer", "game-show-buzzer")),
  alert: sound("answers", "Look at this", wyzowl("notifications", "notification-alert-clear", "notification-alert-soft", "notification-attention-clear", "notification-attention-soft")),
  bell: sound("answers", "One bell", kit("bright-bell-chime", "glass-ding", "glockenspiel-chime", "synthetic-bell-tone", "bell-chime-synth", "warm-piano-bell")),
  step: sound("answers", "Five notes that rise, one for each item of a list", wyzowl("tones", "tone-step-1", "tone-step-2", "tone-step-3", "tone-step-4", "tone-step-5"), { play: "climb" }),
  register: sound("answers", "A till: it rings and its drawer closes", [...kit("cash-register-closing"), ...wyzowl("money", "money-register")]),
  "camera-shutter": sound("answers", "A camera takes a picture", kit("camera-shutter-snap", "camera-shutter-click"), { one: true }),
  "camera-full": sound("answers", "The whole camera: it focuses, shoots and winds; a flash; a burst of shots", kit("olympus-camera-shutter-click", "camera-shutter-flash", "dslr-camera-shots"), { most: 2.6 }),
  timer: sound("answers", "Clock, stopwatch, countdown, time's up", wyzowl("time", "time-clock", "time-stopwatch", "time-countdown", "time-timer")),

  // ------------------------------------------------ moves
  "whoosh-fast": sound("moves", "Cloth and air, fast: cards, panels, cuts", kit("fast-cloth-whoosh", "quick-air-whoosh", "bright-cloth-swish", "fast-cloth-swish", "light-rope-whoosh", "plastic-swipe-whoosh")),
  "whoosh-air": sound("moves", "Air, a little longer: the scene changes", kit("air-whoosh", "breath-whoosh", "compressed-air-whoosh", "bamboo-swoosh-3", "bamboo-swing-transition", "big-whoosh-swipe")),
  "whoosh-big": sound("moves", "Wide and heavy, for the main change", kit("sliding-trailer-whoosh", "explosive-impact-whoosh", "whoosh-for-whip-zoom", "space-swoosh", "high-whoosh-transition")),
  "whoosh-metal": sound("moves", "With metal in it", kit("fast-metal-whoosh", "metal-skimmer-whoosh", "high-cello-bow-swoosh", "plastic-ruler-swoosh")),
  "whoosh-clean": sound("moves", "Designed, from fast to slow", wyzowl("whooshes", "whoosh-fast-soft", "whoosh-fast-medium", "whoosh-fast-hard", "whoosh-medium-soft", "whoosh-medium-medium", "whoosh-medium-hard", "whoosh-slow-soft", "whoosh-slow-medium", "whoosh-slow-hard"), { play: "pick" }),
  swish: sound("moves", "A stick through the air", [...burnes(AIR, "Swish", 6), ...burnes(AIR, "Classic Swish", 3), ...from("burnes")(`${AIR}/Gentle Swish.wav`)]),
  twirl: sound("moves", "Something spins in the air", [...burnes(AIR, "Twirl Smol", 6), ...burnes(AIR, "Twirl", 4)], { most: 3 }),
  swipe: sound("moves", "A finger swipes across a screen", [...kit("swipe-ui-transition"), ...wyzowl("swipes", "swipe-fast-soft", "swipe-fast-firm", "swipe-medium-soft", "swipe-medium-firm", "swipe-slow-soft", "swipe-slow-firm")], { play: "pick" }),
  zip: sound("moves", "Zips in (takes 1 to 3) and out (4 to 6)", wyzowl("swishes-and-zips", "zip-in-soft", "zip-in-medium", "zip-in-hard", "zip-out-soft", "zip-out-medium", "zip-out-hard"), { play: "pick" }),
  "zoom-in": sound("moves", "The camera goes closer", wyzowl("bounce-spin-zoom", "move-zoom-in")),
  "zoom-out": sound("moves", "The camera pulls back", wyzowl("bounce-spin-zoom", "move-zoom-out")),
  bounce: sound("moves", "A rubber ball, and a designed bounce", [...burnes(SHOP, "Bouncy Ball", 3), ...wyzowl("bounce-spin-zoom", "move-bounce")], { most: 3 }),
  boing: sound("moves", "A real spring, wobbling", [...burnes(SHOP, "Boyioioing", 4), ...wyzowl("bounce-spin-zoom", "move-spring")], { most: 3 }),
  shape: sound("moves", "Grows, shrinks, stretches, morphs, fills, empties", wyzowl("shape-changes", "transform-grow", "transform-shrink", "transform-stretch", "transform-morph", "transform-fill", "transform-empty", "transform-inflate", "transform-deflate"), { play: "pick" }),
  rewind: sound("moves", "A record and a tape run back", kit("vinyl-rewind", "record-rewind-whoosh", "vinyl-scratch"), { play: "pick" }),

  // ------------------------------------------------ hits
  "hit-soft": sound("hits", "Soft and heavy, no ring", impact("impactSoft_heavy")),
  "hit-medium": sound("hits", "Soft, lighter: cards that land", impact("impactSoft_medium")),
  "hit-punch": sound("hits", "A punch: short and full", impact("impactPunch_heavy")),
  "hit-wood": sound("hits", "Wood on wood", impact("impactWood_heavy")),
  "hit-plank": sound("hits", "A plank falls flat", impact("impactPlank_medium")),
  "hit-metal": sound("hits", "Metal, heavy", impact("impactMetal_heavy")),
  "hit-plate": sound("hits", "A metal plate", impact("impactPlate_heavy")),
  "hit-glass": sound("hits", "Glass that does not break", impact("impactGlass_medium")),
  "hit-bell": sound("hits", "A big bell is struck", impact("impactBell_heavy")),
  thunk: sound("hits", "Dull, satisfying thunks", [...burnes(SHOP, "Good Thunk", 3), ...burnes(SHOP, "Beefy Thud", 2), ...from("burnes")(`${TOOLBOX}/Good Thunk.wav`)], ONE),
  "hit-deep": sound("hits", "Designed: deep, on soft, firm and hard ground", wyzowl("impacts", "impact-deep-soft", "impact-deep-firm", "impact-deep-hard"), { play: "pick" }),
  "hit-cinema": sound("hits", "For a title: drum, metal, slam", wyzowl("cinematic-hits", "cinematic-drum-big", "cinematic-metal-big", "cinematic-slam-big", "cinematic-drum-massive", "cinematic-slam-massive"), { play: "pick" }),
  boom: sound("hits", "Low booms", [...kit("distant-bass-boom", "deep-bass-thump"), ...wyzowl("booms-and-bass", "boom-hit-soft", "boom-hit-medium", "boom-hit-strong")], { play: "pick" }),
  "sub-drop": sound("hits", "The floor falls away", [...kit("deep-sub-drop", "muffled-sub-drop", "cinematic-sub-drop"), ...wyzowl("booms-and-bass", "bass-sub-drop-short", "bass-sub-drop-medium")], { play: "pick" }),
  braam: sound("hits", "The brass blast of a film trailer", kit("cinematic-braam", "aggressive-braam"), { play: "pick" }),
  cymbal: sound("hits", "Crash cymbals: short, warm, long", kit("short-crash-cymbal", "warm-crash-cymbal", "long-crash-cymbal"), { play: "pick" }),

  // ------------------------------------------------ builds
  "riser-1s": sound("builds", "One second, soft and strong", wyzowl("risers-and-fallers", "riser-1s-soft", "riser-1s-strong")),
  "riser-2s": sound("builds", "Two seconds, soft and strong", wyzowl("risers-and-fallers", "riser-2s-soft", "riser-2s-strong")),
  "riser-4s": sound("builds", "Four seconds, soft and strong", wyzowl("risers-and-fallers", "riser-4s-soft", "riser-4s-strong")),
  "riser-air": sound("builds", "Noise and air that grow", kit("fast-ascend-riser", "airy-shimmer-riser", "organic-noise-riser", "noise-riser-sound-fx")),
  "riser-cinema": sound("builds", "Film tension", kit("cinematic-tension-riser", "cinematic-dramatic-film-riser", "orchestral-tension-riser", "abstract-movement-riser", "accelerating-cinematic-riser")),
  "reverse-cymbal": sound("builds", "A cymbal played backwards into the cut", kit("reverse-cymbal-crash", "low-reversed-crash", "cymbal-reverse-riser", "strong-cymbal-riser")),
  "reverse-whoosh": sound("builds", "Air pulled in to a sudden stop", [...kit("reverse-whoosh", "reverse-reverbed-breath-whoosh"), ...wyzowl("reverse-whooshes", "reverse-whoosh-short-soft", "reverse-whoosh-medium-soft", "reverse-whoosh-long-soft")]),
  drumroll: sound("builds", "A snare roll before the answer", kit("tight-snare-drumroll", "snare-drumroll")),
  faller: sound("builds", "Tension let go: one, two and four seconds", wyzowl("risers-and-fallers", "faller-1s-soft", "faller-2s-soft", "faller-4s-soft")),
  "power-down": sound("builds", "Everything switches off", [...kit("power-down-sweep"), ...wyzowl("digital", "digital-power-down")]),

  // ------------------------------------------------ objects
  "page-turn": sound("objects", "A book's page turns", [...burnes(BOOKS, "Page Turn", 3), ...from("burnes")(`${BOOKS}/Page Turn Fast.wav`), ...kit("book-page-flip")], { around: [0.55, 0.6] }),
  "pages-flip": sound("objects", "Many pages at once", [...burnes(BOOKS, "Riffle Pages", 3), ...kenney("rpgaudio", ...numbered("bookFlip", 3))], { most: 3 }),
  "book-close": sound("objects", "A book closes, and is put down", kenney("rpgaudio", "bookClose", ...numbered("bookPlace", 3))),
  "paper-crumple": sound("objects", "Paper is crumpled", kit("paper-crumple"), { most: 3 }),
  "paper-tear": sound("objects", "Paper tears", kit("paper-rip", "paper-tear-8", "cover-paper-tear-1")),
  "pen-write": sound("objects", "A pen writes", burnes(BOOKS, "Pen Writing", 4), { most: 4 }),
  "pencil-write": sound("objects", "A mechanical pencil writes", burnes(BOOKS, "Mech Pencil Writing", 2), { most: 4 }),
  "marker-write": sound("objects", "A thick marker writes", burnes(BOOKS, "Thicc Tip Writing", 2), { most: 4 }),
  "pen-click": sound("objects", "A pencil or a pen cap clicks", [...burnes(BOOKS, "Mech Pencil Click", 2), ...burnes(BOOKS, "Pen Cap Clicks", 2)], { most: 2 }),
  scissors: sound("objects", "Scissors cut", burnes(MECHANISMS, "Jagged Scissors", 3), { most: 2 }),
  tape: sound("objects", "Tape comes off the roll", burnes(TOOLBOX, "Pull Tape", 3), { most: 3 }),
  "card-slide": sound("objects", "A playing card slides", kenney("casinoaudio", ...numbered("cardSlide", 8))),
  "card-place": sound("objects", "A playing card is put down", kenney("casinoaudio", ...numbered("cardPlace", 4))),
  "card-shuffle": sound("objects", "A deck is shuffled and fanned", kenney("casinoaudio", "cardShuffle", "cardFan1", "cardFan2")),
  chips: sound("objects", "Casino chips stack", kenney("casinoaudio", ...numbered("chipsStack", 6))),
  coins: sound("objects", "Coins in the hand and in a bag", [...rubberduck("80-CC0-RPG-SFX", "item_coins", 4), ...kenney("rpgaudio", "handleCoins", "handleCoins2"), ...kit("money-bag-jingle")], { most: 3 }),
  dice: sound("objects", "Dice are thrown", kenney("casinoaudio", ...numbered("dieThrow", 3), ...numbered("diceThrow", 4))),
  cloth: sound("objects", "Cloth moves", kenney("rpgaudio", ...numbered("cloth", 4))),
  "glass-tap": sound("objects", "Light taps on glass", impact("impactGlass_light")),
  "metal-tap": sound("objects", "Light taps on metal", impact("impactMetal_light")),
  cutlery: sound("objects", "Silverware rings once", burnes(SHOP, "Silverware Ting", 4), { most: 3 }),
  "bowl-ring": sound("objects", "A ceramic bowl is touched", burnes(SHOP, "Ceramic Bowl", 7), { most: 3 }),
  splash: sound("objects", "Something falls in water", rubberduck("40-cc0-water-splash-slime-sfx", "splash", 8), { most: 3 }),
  footstep: sound("objects", "Steps on a wooden floor", impact("footstep_wood")),

  // ------------------------------------------------ screen
  glitch: sound("screen", "The picture breaks for a moment", [...kit("digital-glitch-transition", "glitch-transition-fx", "digital-glitch-hit", "sci-fi-glitch-blip", "stuttering-digital-glitch", "stuttering-glitch", "vhs-glitch"), ...wyzowl("digital", "digital-glitch-clear", "digital-glitch-subtle")]),
  static: sound("screen", "A bad signal", [...kit("glitchy-beepy-digital-static", "grimy-radio-static-texture"), ...wyzowl("digital", "digital-static", "digital-interference", "digital-radio")], { most: 3 }),
  zap: sound("screen", "A short burst of energy", kit("digital-zap")),
  scan: sound("screen", "A light passes over and reads", wyzowl("digital", "digital-scan-clear", "digital-scan-subtle")),
  process: sound("screen", "The machine is working", wyzowl("digital", "digital-process-clear", "digital-process-subtle", "digital-hacker", "digital-decrypt", "digital-scramble")),
  "count-up": sound("screen", "A number runs up: 0.6, 1.2 and 2.2 seconds", wyzowl("data", "data-countup-short", "data-countup-medium", "data-countup-long")),
  "count-down": sound("screen", "A number runs down: 0.6, 1.2 and 2.2 seconds", wyzowl("data", "data-decrease-short", "data-decrease-medium", "data-decrease-long")),
  "count-tick": sound("screen", "One tick of a counter", wyzowl("data", "data-tick")),
  "number-land": sound("screen", "The final number stops", wyzowl("data", "data-number-land")),
  progress: sound("screen", "A bar fills: one and two seconds", wyzowl("data", "data-progress-short", "data-progress-long")),
  chart: sound("screen", "A bar grows, a chart is revealed", wyzowl("data", "data-bar-grow", "data-chart-reveal")),
  "power-up": sound("screen", "It switches on", wyzowl("digital", "digital-power-up")),
  shimmer: sound("screen", "A soft glow passes", [...kit("crystal-shimmer", "glassy-shimmer", "teleport-shimmer"), ...wyzowl("shimmers", "shimmer-short-soft", "shimmer-medium-soft", "shimmer-long-soft")]),
  sparkle: sound("screen", "Points of light", [...kit("sparkle-1", "sparkling-star-shimmer", "distant-star-sparkle", "cartoon-wink-sparkle"), ...wyzowl("shimmers", "shimmer-short-sparkle", "shimmer-medium-sparkle")]),

  // ------------------------------------------------ endings
  "sting-warm": sound("endings", "Logo, warm: short and long", wyzowl("logo-stings", "sting-warm-short", "sting-warm-long")),
  "sting-minimal": sound("endings", "Logo, almost nothing", wyzowl("logo-stings", "sting-minimal-short", "sting-minimal-long")),
  "sting-bright": sound("endings", "Logo, bright", wyzowl("logo-stings", "sting-bright-short", "sting-bright-long")),
  "sting-bold": sound("endings", "Logo, bold", wyzowl("logo-stings", "sting-bold-short", "sting-bold-long")),
  "sting-airy": sound("endings", "Logo, airy", wyzowl("logo-stings", "sting-airy-short", "sting-airy-long")),
  "sting-playful": sound("endings", "Logo, playful", wyzowl("logo-stings", "sting-playful-short", "sting-playful-long")),
  "sting-tech": sound("endings", "Logo, digital", wyzowl("logo-stings", "sting-tech-short", "sting-tech-long")),
  "sting-played": sound("endings", "Played on instruments: vibraphone, steel drum, strings, harp", kit("vibraphone-sting", "steel-drum-jingle-12", "pizzicato-jingle-6", "shimmering-harp-arpeggio")),
  fanfare: sound("endings", "Brass and victory", kit("success-fanfare", "victory-fanfare-sting", "brass-fanfare-stinger"), { most: 6 }),
  applause: sound("endings", "A crowd claps: a room, a stadium", kit("crowd-clapping", "stadium-crowd-applause"), { most: 8 }),

  // ------------------------------------------------ places
  "bed-room": sound("places", "Three quiet rooms", freesound("ambience/fs-426767-apartment-room-tone-wav.ogg", "ambience/fs-329569-roomtone-bedroom-yew.ogg", "ambience/fs-329533-room-tone-in-an-apartment-livi.ogg"), { most: 20 }),
  "bed-outside": sound("places", "Outdoors, near a house", from("burnes")(`${FANS}/Outside.wav`), { most: 20 }),
  "bed-computer": sound("places", "A computer's fan", from("burnes")(`${FANS}/Computer Fan.wav`), { most: 20 }),
  "bed-air": sound("places", "An office air vent", from("burnes")(`${FANS}/Air Vent.wav`), { most: 20 }),
  "bed-city": sound("places", "A city, from a distance", from("redeclipse")("city_15.ogg", "city_16.ogg"), { most: 20 }),
  "bed-street": sound("places", "Cars on a road", from("rubberduck")("100-cc0-sfx-2/sfx100v2_loop_highway.ogg"), { most: 20 }),
  "bed-rain": sound("places", "Rain", from("rubberduck")("40-cc0-water-splash-slime-sfx/loop_rain.ogg"), { most: 20 }),
  "bed-water": sound("places", "Water flows", from("rubberduck")("40-cc0-water-splash-slime-sfx/loop_water_02.ogg"), { most: 20 }),
};

/** Where a take comes from, as an address. */
export const addressOf = ({ source }, file) => {
  const { repo, commit, folder } = SOURCES[source];
  return `https://raw.githubusercontent.com/${repo}/${commit}/${`${folder}/${file}`.split("/").map(encodeURIComponent).join("/")}`;
};
