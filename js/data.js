/* ARISE — game data. Everything tunable lives here. */
window.ARISE = window.ARISE || {};
(function (A) {
  'use strict';

  /* ---------- Stats ---------- */
  A.STATS = ['STR', 'AGI', 'END', 'VIT', 'MND'];
  // Stat colours: the validated categorical order (dark steps), checked on the
  // app surface for colour-blind separation. STR, AGI, END and MND sit side by side in
  // the "training mix" bar; VIT only appears in labelled rows.
  A.STAT_INFO = {
    STR: { name: 'Strength',  color: '#338ced', from: 'Weights, calisthenics, climbing',       effect: 'Rift damage' },
    AGI: { name: 'Agility',   color: '#e76624', from: 'Sports, martial arts, dance, sprints',   effect: 'Critical-hit chance' },
    END: { name: 'Endurance', color: '#00a888', from: 'Running, cycling, swimming, walking',    effect: 'Bonus coins' },
    VIT: { name: 'Vitality',  color: '#e24d8b', from: 'Healthy meals, water, sleep, no junk',    effect: 'Junk-penalty resistance' },
    MND: { name: 'Mind',      color: '#d28e05', from: 'Yoga, stretching, meditation, pilates', effect: 'Bonus XP' },
  };

  /* ---------- Activities ----------
     met: Metabolic Equivalent (Compendium of Physical Activities, rounded).
     stats: how the effort is split into stat growth (weights sum to 1). */
  A.CATEGORIES = [
    { id: 'strength', name: 'Strength', icon: '🏋️' },
    { id: 'cardio',   name: 'Cardio',   icon: '🏃' },
    { id: 'sports',   name: 'Sports & Play', icon: '⚽' },
    { id: 'mind',     name: 'Mind & Body', icon: '🧘' },
    { id: 'life',     name: 'Outdoor & Life', icon: '🥾' },
  ];

  A.ACTIVITIES = [
    // Strength
    { id: 'weights',     cat: 'strength', name: 'Weight Training',   icon: '🏋️', met: 5.0, stats: { STR: .8, END: .2 } },
    { id: 'calisthenics',cat: 'strength', name: 'Calisthenics',      icon: '🤸', met: 5.5, stats: { STR: .6, AGI: .2, END: .2 }, note: 'Push-ups, pull-ups, squats' },
    { id: 'hiit',        cat: 'strength', name: 'HIIT / Circuit',    icon: '⚡', met: 8.0, stats: { STR: .4, END: .4, AGI: .2 } },
    { id: 'climbing',    cat: 'strength', name: 'Climbing',          icon: '🧗', met: 7.5, stats: { STR: .6, AGI: .3, MND: .1 } },
    // Cardio
    { id: 'running',     cat: 'cardio', name: 'Running',             icon: '🏃', met: 9.0, stats: { END: .7, AGI: .3 } },
    { id: 'jogging',     cat: 'cardio', name: 'Jogging',             icon: '👟', met: 7.0, stats: { END: .8, AGI: .2 } },
    { id: 'walking',     cat: 'cardio', name: 'Brisk Walk',          icon: '🚶', met: 3.5, stats: { END: 1 } },
    { id: 'steps',       cat: 'cardio', name: 'Steps (pedometer)',   icon: '👣', met: 3.5, stats: { END: 1 }, kind: 'steps', note: '1,000 steps ≈ 10 min walk' },
    { id: 'cycling',     cat: 'cardio', name: 'Cycling',             icon: '🚴', met: 7.5, stats: { END: .8, STR: .2 } },
    { id: 'swimming',    cat: 'cardio', name: 'Swimming',            icon: '🏊', met: 8.0, stats: { END: .6, STR: .3, AGI: .1 } },
    { id: 'jumprope',    cat: 'cardio', name: 'Jump Rope',           icon: '🪢', met: 11.0, stats: { AGI: .5, END: .5 } },
    { id: 'rowing',      cat: 'cardio', name: 'Rowing',              icon: '🚣', met: 7.0, stats: { END: .5, STR: .5 } },
    { id: 'stairs',      cat: 'cardio', name: 'Stair Climbing',      icon: '🪜', met: 8.0, stats: { END: .6, STR: .4 } },
    // Sports & play
    { id: 'football',    cat: 'sports', name: 'Football',            icon: '⚽', met: 7.0, stats: { AGI: .5, END: .5 } },
    { id: 'cricket',     cat: 'sports', name: 'Cricket',             icon: '🏏', met: 4.8, stats: { AGI: .6, STR: .2, END: .2 } },
    { id: 'basketball',  cat: 'sports', name: 'Basketball',          icon: '🏀', met: 6.5, stats: { AGI: .6, END: .3, STR: .1 } },
    { id: 'badminton',   cat: 'sports', name: 'Badminton',           icon: '🏸', met: 5.5, stats: { AGI: .7, END: .3 } },
    { id: 'tennis',      cat: 'sports', name: 'Tennis',              icon: '🎾', met: 7.3, stats: { AGI: .6, END: .3, STR: .1 } },
    { id: 'tabletennis', cat: 'sports', name: 'Table Tennis',        icon: '🏓', met: 4.0, stats: { AGI: .8, MND: .2 } },
    { id: 'volleyball',  cat: 'sports', name: 'Volleyball',          icon: '🏐', met: 4.0, stats: { AGI: .6, STR: .2, END: .2 } },
    { id: 'kabaddi',     cat: 'sports', name: 'Kabaddi / Wrestling', icon: '🤼', met: 6.5, stats: { STR: .4, AGI: .4, END: .2 } },
    { id: 'martial',     cat: 'sports', name: 'Martial Arts / Boxing', icon: '🥊', met: 9.0, stats: { STR: .4, AGI: .5, MND: .1 } },
    { id: 'dance',       cat: 'sports', name: 'Dance',               icon: '💃', met: 6.0, stats: { AGI: .6, END: .3, MND: .1 } },
    { id: 'activeplay',  cat: 'sports', name: 'Active Play / Games', icon: '🤾', met: 5.0, stats: { AGI: .6, END: .4 }, note: 'Tag, frisbee, playing outside' },
    { id: 'skating',     cat: 'sports', name: 'Skating',             icon: '🛼', met: 7.0, stats: { AGI: .6, END: .4 } },
    // Mind & body
    { id: 'yoga',        cat: 'mind', name: 'Yoga',                  icon: '🧘', met: 3.0, stats: { MND: .7, STR: .15, AGI: .15 } },
    { id: 'stretching',  cat: 'mind', name: 'Stretching / Mobility', icon: '🙆', met: 2.5, stats: { MND: .6, AGI: .4 } },
    { id: 'pilates',     cat: 'mind', name: 'Pilates',               icon: '🤸‍♀️', met: 3.5, stats: { MND: .4, STR: .4, AGI: .2 } },
    { id: 'taichi',      cat: 'mind', name: 'Tai Chi',               icon: '☯️', met: 3.0, stats: { MND: .7, AGI: .3 } },
    { id: 'meditation',  cat: 'mind', name: 'Meditation / Breathwork', icon: '🧠', met: 1.5, stats: { MND: 1 } },
    // Outdoor & life
    { id: 'hiking',      cat: 'life', name: 'Hiking / Trekking',     icon: '🥾', met: 6.5, stats: { END: .7, STR: .3 } },
    { id: 'chores',      cat: 'life', name: 'Heavy Chores / Gardening', icon: '🧹', met: 4.0, stats: { STR: .5, END: .5 } },
    { id: 'custom',      cat: 'life', name: 'Custom Activity',       icon: '✨', met: 5.0, stats: { STR: 1 }, kind: 'custom', note: 'Anything else that makes you sweat' },
  ];
  A.ACT_BY_ID = Object.fromEntries(A.ACTIVITIES.map(a => [a.id, a]));

  /* ---------- Titles ----------
     Nobody picks a title: the engine chooses it from the last 30 days (what you train most, when, streaks,
     junk, body progress) and adds a second part from the best gear you have bought (E.titleInfo). */
  A.ACT_TITLES = {
    weights: 'Iron Lifter', calisthenics: 'Bodyweight Adept', hiit: 'Circuit Fiend', climbing: 'Cliffwalker',
    running: 'Road Runner', jogging: 'Steady Strider', walking: 'Wayfarer', cycling: 'Road Knight', swimming: 'Tide Swimmer',
    jumprope: 'Rope Dancer', rowing: 'Oar Master', stairs: 'Tower Climber',
    football: 'Pitch Warrior', cricket: 'Crease Guardian', basketball: 'Court Phantom', badminton: 'Shuttle Striker',
    tennis: 'Court Ace', tabletennis: 'Paddle Flash', volleyball: 'Net Guardian', kabaddi: 'The Raider', martial: 'Dojo Fighter',
    dance: 'Rhythm Blade', activeplay: 'Playmaker', skating: 'The Glider',
    yoga: 'Serene One', stretching: 'The Limber', pilates: 'Core Keeper', taichi: 'Flowing Hand', meditation: 'Still Mind',
    hiking: 'Trailblazer', chores: 'Homestead Hero',
  };
  A.CAT_TITLES = { strength: 'Ironborn', cardio: 'Endless Runner', sports: 'Arena Champion', mind: 'Calm Spirit', life: 'Wanderer' };

  A.INTENSITY = [
    { id: 'light',    name: 'Light',    mult: 0.7, hint: 'Easy pace. You could chat comfortably.' },
    { id: 'moderate', name: 'Moderate', mult: 1.0, hint: 'Breathing harder but you can still talk.' },
    { id: 'hard',     name: 'Hard',     mult: 1.3, hint: 'Only short sentences possible.' },
    { id: 'max',      name: 'Max',      mult: 1.6, hint: 'All-out. You can’t talk at all.' },
  ];
  A.INTENSITY_BY_ID = Object.fromEntries(A.INTENSITY.map(i => [i.id, i]));

  /* ---------- Food ----------
     kcal: standard portion. u: unhealthiness 1–10 (sugar, trans fat, refinement, salt). */
  A.JUNK = [
    { id: 'soda',      name: 'Soda / Cola',          icon: '🥤', kcal: 140, u: 8, note: '330 ml can' },
    { id: 'energy',    name: 'Energy Drink',         icon: '⚡', kcal: 115, u: 8, note: '250 ml' },
    { id: 'juice',     name: 'Packaged Juice',       icon: '🧃', kcal: 120, u: 6, note: '250 ml' },
    { id: 'chips',     name: 'Chips / Crisps',       icon: '🥔', kcal: 160, u: 7, note: 'small pack' },
    { id: 'fries',     name: 'French Fries',         icon: '🍟', kcal: 365, u: 7, note: 'medium' },
    { id: 'burger',    name: 'Burger',               icon: '🍔', kcal: 540, u: 7, note: 'single' },
    { id: 'pizza',     name: 'Pizza',                icon: '🍕', kcal: 570, u: 6, note: '2 slices' },
    { id: 'friedchk',  name: 'Fried Chicken',        icon: '🍗', kcal: 650, u: 8, note: '3 pieces' },
    { id: 'hotdog',    name: 'Hot Dog',              icon: '🌭', kcal: 300, u: 8, note: '1 piece' },
    { id: 'noodles',   name: 'Instant Noodles',      icon: '🍜', kcal: 380, u: 7, note: '1 pack' },
    { id: 'samosa',    name: 'Samosa / Pakora',      icon: '🥟', kcal: 400, u: 7, note: '2 pieces' },
    { id: 'chaat',     name: 'Street Chaat',         icon: '🥙', kcal: 330, u: 5, note: '1 plate' },
    { id: 'shawarma',  name: 'Shawarma / Roll',      icon: '🌯', kcal: 520, u: 5, note: '1 roll' },
    { id: 'donut',     name: 'Doughnut',             icon: '🍩', kcal: 300, u: 9, note: '1 piece' },
    { id: 'candy',     name: 'Chocolate / Candy',    icon: '🍫', kcal: 250, u: 8, note: '1 bar' },
    { id: 'sweets',    name: 'Sweets / Mithai',      icon: '🍬', kcal: 300, u: 8, note: '2 pieces' },
    { id: 'cake',      name: 'Cake / Pastry',        icon: '🍰', kcal: 350, u: 8, note: '1 slice' },
    { id: 'cookies',   name: 'Cookies / Biscuits',   icon: '🍪', kcal: 200, u: 7, note: '4 pieces' },
    { id: 'icecream',  name: 'Ice Cream',            icon: '🍨', kcal: 270, u: 7, note: '2 scoops' },
    { id: 'shake',     name: 'Milkshake',            icon: '🧋', kcal: 450, u: 7, note: '400 ml' },
    { id: 'beer',      name: 'Beer',                 icon: '🍺', kcal: 210, u: 8, note: '1 pint' },
    { id: 'cocktail',  name: 'Cocktail / Spirits',   icon: '🍸', kcal: 250, u: 8, note: '1 drink' },
  ];
  A.JUNK_BY_ID = Object.fromEntries(A.JUNK.map(f => [f.id, f]));

  A.PORTIONS = [
    { id: 'small',   name: 'Small',   mult: 0.6 },
    { id: 'regular', name: 'Regular', mult: 1.0 },
    { id: 'large',   name: 'Large',   mult: 1.6 },
    { id: 'huge',    name: 'Feast',   mult: 2.2 },
  ];
  A.PORTION_BY_ID = Object.fromEntries(A.PORTIONS.map(p => [p.id, p]));

  // The day's three meals count as healthy by default. Logging junk for a meal replaces it.
  // end: the hour the meal is over, after which today's meal counts towards the Clean Fuel quest.
  A.MEALS = [
    { id: 'breakfast', name: 'Breakfast', icon: '🍳', end: 11 },
    { id: 'lunch',     name: 'Lunch',     icon: '🍛', end: 16 },
    { id: 'dinner',    name: 'Dinner',    icon: '🍲', end: 22 },
  ];
  A.MEAL_BY_ID = Object.fromEntries(A.MEALS.map(m => [m.id, m]));
  A.MEAL_REWARD = { coins: 4, xp: 5, vit: 2 }; // per healthy meal, paid when the day closes

  /* ---------- Ranks ---------- */
  A.RANKS = [
    { id: 'E',  level: 1,  color: '#9aa4b2', slots: 1 },
    { id: 'D',  level: 10, color: '#4ade80', slots: 2, reward: 300,   trial: { streak: 5,   week: 150, rifts: 0,  clean: 3 } },
    { id: 'C',  level: 20, color: '#38bdf8', slots: 2, reward: 600,   trial: { streak: 10,  week: 200, rifts: 2,  clean: 4 } },
    { id: 'B',  level: 35, color: '#a78bfa', slots: 3, reward: 1200,  trial: { streak: 21,  week: 250, rifts: 5,  clean: 5 } },
    { id: 'A',  level: 50, color: '#fbbf24', slots: 3, reward: 2500,  trial: { streak: 30,  week: 300, rifts: 10, clean: 5 } },
    { id: 'S',  level: 70, color: '#f43f5e', slots: 4, reward: 5000,  trial: { streak: 60,  week: 360, rifts: 20, clean: 6 } },
    { id: 'SS', level: 90, color: '#f5f7ff', slots: 4, reward: 10000, trial: { streak: 100, week: 420, rifts: 35, clean: 6 } },
  ];

  /* ---------- Classes (decided from your training mix) ---------- */
  A.CLASSES = {
    novice:    { names: ['Awakened', 'Awakened', 'Awakened'], icon: '✦', stats: [], desc: 'The System is still reading you. Log a few more sessions to reveal your class.' },
    STR:       { names: ['Warrior', 'Berserker', 'Warlord'], icon: '⚔️', stats: ['STR'], desc: 'You grow through iron and resistance. Raw power is your language.' },
    AGI:       { names: ['Rogue', 'Assassin', 'Phantom'], icon: '🗡️', stats: ['AGI'], desc: 'Speed, reflexes and play. You strike before they can blink.' },
    END:       { names: ['Ranger', 'Pathfinder', 'Stormrunner'], icon: '🏹', stats: ['END'], desc: 'You outlast everything. Distance is your weapon.' },
    MND:       { names: ['Monk', 'Mystic', 'Sage'], icon: '☯️', stats: ['MND'], desc: 'Breath, balance and control. Your body follows your will.' },
    'STR+AGI': { names: ['Duelist', 'Blademaster', 'Sword Saint'], icon: '🤺', stats: ['STR', 'AGI'], desc: 'Power with precision. Every move is a finishing move.' },
    'STR+END': { names: ['Vanguard', 'Paladin', 'Titan'], icon: '🛡️', stats: ['STR', 'END'], desc: 'Strong and tireless. You hold the line when others fall.' },
    'STR+MND': { names: ['Spellblade', 'Runeknight', 'Arcblade'], icon: '🔮', stats: ['STR', 'MND'], desc: 'Iron body, calm mind. Controlled destruction.' },
    'AGI+END': { names: ['Scout', 'Windrunner', 'Tempest'], icon: '🌪️', stats: ['AGI', 'END'], desc: 'Fast and relentless. The wind never gets tired.' },
    'AGI+MND': { names: ['Acrobat', 'Shadowdancer', 'Eclipse Dancer'], icon: '🌀', stats: ['AGI', 'MND'], desc: 'Fluid, graceful, unreadable.' },
    'END+MND': { names: ['Wanderer', 'Druid', 'Archdruid'], icon: '🌿', stats: ['END', 'MND'], desc: 'Long roads and quiet focus. Nature fuels you.' },
    balanced:  { names: ['Adventurer', 'Champion', 'Ascendant'], icon: '✴️', stats: ['STR', 'AGI', 'END', 'MND'], desc: 'Master of none? No: master of all. Balanced in every discipline.' },
  };
  A.CLASS_TIER_LEVELS = [1, 20, 50]; // class evolves at these levels

  /* ---------- Rift bosses (weekly) — the monsters are your bad habits ---------- */
  A.BOSSES = [
    { id: 'couch',    name: 'Couch Behemoth',       icon: '🛋️', lore: 'A mountain of cushions and inertia. It grows heavier every day you skip.' },
    { id: 'sugar',    name: 'Sugar Wraith',         icon: '🧁', lore: 'It feeds on every soda you drink. Junk food heals it.' },
    { id: 'scroll',   name: 'Doomscroll Lich',      icon: '📱', lore: 'Its glowing gaze freezes hunters in place for hours.' },
    { id: 'snooze',   name: 'Snooze Hydra',         icon: '⏰', lore: 'Cut one head and two more alarms appear.' },
    { id: 'gluttony', name: 'Gluttony Ogre',        icon: '🍖', lore: 'Never full. Never satisfied. Never moving.' },
    { id: 'procrast', name: 'Procrastination Golem', icon: '🗿', lore: 'It will attack you… tomorrow. Probably.' },
    { id: 'fatigue',  name: 'Fatigue Specter',      icon: '👻', lore: 'It whispers that you are too tired to begin.' },
    { id: 'excuse',   name: 'Excuse Serpent',       icon: '🐍', lore: 'Its venom sounds exactly like “just skip today”.' },
  ];
  A.BOSS_BY_ID = Object.fromEntries(A.BOSSES.map(b => [b.id, b]));

  /* ---------- Shop ---------- */
  A.RARITY = {
    common:    { name: 'Common',    color: '#9aa4b2' },
    uncommon:  { name: 'Uncommon',  color: '#4ade80' },
    rare:      { name: 'Rare',      color: '#38bdf8' },
    epic:      { name: 'Epic',      color: '#a78bfa' },
    legendary: { name: 'Legendary', color: '#fbbf24' },
    mythic:    { name: 'Mythic',    color: '#f43f5e' },
  };

  // perks: coin/xp/crit/rift/junk are fractions; coinCat/xpCat per activity category;
  // stats adds flat stat points while equipped; shield = weekly streak save; streakCap raises the streak bonus cap.
  A.WEAPONS = [
    { id: 'w_training',  name: 'Training Blade',       icon: '🗡️', rarity: 'common',    rank: 0, price: 60,    atk: 5,   perks: {},                                   lore: 'Dull, chipped and honest. Every legend starts somewhere.' },
    { id: 'w_staff',     name: 'Oak Quarterstaff',     icon: '🪵', rarity: 'common',    rank: 0, price: 90,    atk: 6,   perks: { xpCat: { mind: .08 } },             lore: 'Favoured by wandering monks. Hums when you breathe slowly.' },
    { id: 'w_knuckles',  name: 'Iron Knuckles',        icon: '🥊', rarity: 'common',    rank: 0, price: 140,   atk: 8,   perks: { coinCat: { strength: .06 } },       lore: 'Heavy. Simple. Effective.' },
    { id: 'w_short',     name: 'Steel Shortsword',     icon: '⚔️', rarity: 'uncommon',  rank: 1, price: 350,   atk: 14,  perks: { coin: .03 },                        lore: 'Standard issue for hunters who survived their first month.' },
    { id: 'w_longbow',   name: 'Hunter’s Longbow',     icon: '🏹', rarity: 'uncommon',  rank: 1, price: 400,   atk: 12,  perks: { coinCat: { cardio: .08 } },         lore: 'Strung with the sinew of a thousand morning runs.' },
    { id: 'w_fangs',     name: 'Twin Fang Daggers',    icon: '🔪', rarity: 'uncommon',  rank: 1, price: 450,   atk: 12,  perks: { crit: .05 },                        lore: 'Two blades, twice the chances.' },
    { id: 'w_ember',     name: 'Ember Edge',           icon: '🔥', rarity: 'rare',      rank: 2, price: 1000,  atk: 24,  perks: { xp: .05 },                          lore: 'The blade stays warm as long as you keep moving.' },
    { id: 'w_trident',   name: 'Tidebreaker Trident',  icon: '🔱', rarity: 'rare',      rank: 2, price: 1100,  atk: 26,  perks: { coinCat: { sports: .10 } },         lore: 'Forged for those who live for the game.' },
    { id: 'w_maul',      name: 'Gravemaul',            icon: '🔨', rarity: 'rare',      rank: 2, price: 1300,  atk: 30,  perks: { coinCat: { strength: .10 } },       lore: 'It weighs as much as your last personal record.' },
    { id: 'w_storm',     name: 'Stormcaller Spear',    icon: '⚡', rarity: 'epic',      rank: 3, price: 2600,  atk: 45,  perks: { coinCat: { cardio: .12 }, crit: .03 }, lore: 'Lightning answers to those who never stop running.' },
    { id: 'w_frost',     name: 'Frostveil Katana',     icon: '❄️', rarity: 'epic',      rank: 3, price: 3000,  atk: 50,  perks: { crit: .08, xp: .05 },               lore: 'Cold, silent, exact.' },
    { id: 'w_scythe',    name: 'Bloodmoon Scythe',     icon: '🌙', rarity: 'epic',      rank: 3, price: 3400,  atk: 55,  perks: { rift: .15 },                        lore: 'Harvests Rift bosses like wheat.' },
    { id: 'w_sun',       name: 'Sunforged Greatsword', icon: '☀️', rarity: 'legendary', rank: 4, price: 7000,  atk: 80,  perks: { xp: .10, coin: .10 },               lore: 'Tempered at dawn, every dawn, for a year.' },
    { id: 'w_void',      name: 'Voidpiercer',          icon: '🌌', rarity: 'legendary', rank: 4, price: 8000,  atk: 85,  perks: { crit: .12, rift: .10 },             lore: 'It pierces the space between excuses.' },
    { id: 'w_world',     name: 'Worldsplitter',        icon: '🪓', rarity: 'mythic',    rank: 5, price: 15000, atk: 130, perks: { xp: .15, coin: .15, rift: .15 },    lore: 'Only those who never quit can lift it.' },
    { id: 'w_eclipse',   name: 'Eclipse Fangs',        icon: '🌑', rarity: 'mythic',    rank: 5, price: 16000, atk: 120, perks: { crit: .20, xp: .10, coin: .10 },    lore: 'When they are drawn, the sun hides.' },
  ];

  A.ARTIFACTS = [
    { id: 'a_grit',      name: 'Copper Ring of Grit',     icon: '💍', rarity: 'common',    rank: 0, price: 120,   perks: { coin: .05 },                lore: 'Cheap metal, stubborn wearer.' },
    { id: 'a_anklet',    name: 'Sprinter’s Anklet',       icon: '🦶', rarity: 'common',    rank: 0, price: 150,   perks: { coinCat: { cardio: .08 } }, lore: 'Your feet feel lighter already.' },
    { id: 'a_irongut',   name: 'Iron Gut Talisman',       icon: '🧿', rarity: 'uncommon',  rank: 0, price: 300,   perks: { junk: .10 },                lore: 'Softens the bite of a weak moment.' },
    { id: 'a_monocle',   name: 'Owl-Eye Monocle',         icon: '🦉', rarity: 'uncommon',  rank: 1, price: 380,   perks: { xp: .05 },                  lore: 'See every lesson in every rep.' },
    { id: 'a_vigor',     name: 'Amulet of Vigor',         icon: '📿', rarity: 'uncommon',  rank: 1, price: 420,   perks: { stats: { VIT: 12 } },       lore: 'Pulses gently with your heartbeat.' },
    { id: 'a_hourglass', name: 'Hourglass of Discipline', icon: '⏳', rarity: 'rare',      rank: 1, price: 900,   perks: { shield: true },             lore: 'Once per week it turns back a missed day and saves your streak.' },
    { id: 'a_titan',     name: 'Bracers of the Titan',    icon: '🦾', rarity: 'rare',      rank: 2, price: 950,   perks: { stats: { STR: 15 } },       lore: 'The weight of mountains, made wearable.' },
    { id: 'a_wind',      name: 'Windstep Boots',          icon: '👢', rarity: 'rare',      rank: 2, price: 950,   perks: { stats: { AGI: 15 } },       lore: 'Leave no footprints.' },
    { id: 'a_mountain',  name: 'Heart of the Mountain',   icon: '⛰️', rarity: 'rare',      rank: 2, price: 950,   perks: { stats: { END: 15 } },       lore: 'Slow, steady, unstoppable.' },
    { id: 'a_lotus',     name: 'Lotus Pendant',           icon: '🪷', rarity: 'rare',      rank: 2, price: 950,   perks: { stats: { MND: 15 } },       lore: 'Calm water reflects everything.' },
    { id: 'a_ward',      name: 'Gluttony Ward',           icon: '🛡️', rarity: 'epic',      rank: 3, price: 2400,  perks: { junk: .25 },                lore: 'Sealed with the bones of the Gluttony Ogre.' },
    { id: 'a_sigil',     name: 'Sigil of Momentum',       icon: '🌀', rarity: 'epic',      rank: 3, price: 2800,  perks: { streakCap: .20 },           lore: 'The longer you go, the harder you hit.' },
    { id: 'a_phoenix',   name: 'Phoenix Feather',         icon: '🪶', rarity: 'legendary', rank: 4, price: 7500,  perks: { stats: { STR: 10, AGI: 10, END: 10, VIT: 10, MND: 10 }, noPenalty: true }, lore: 'Missed-day penalties burn away before they touch you.' },
    { id: 'a_crown',     name: 'Crown of Ascension',      icon: '👑', rarity: 'legendary', rank: 4, price: 9000,  perks: { xp: .15, coin: .15 },       lore: 'Heavy is the head. Heavier are the lifts.' },
    { id: 'a_abyss',     name: 'Eye of the Abyss',        icon: '👁️', rarity: 'mythic',    rank: 5, price: 14000, perks: { rift: .25, crit: .10 },     lore: 'It sees every weakness a boss has.' },
  ];

  A.CONSUMABLES = [
    { id: 'c_elixir', name: 'Elixir of Insight',  icon: '🧪', price: 120, usable: true,  desc: 'Activate it, and your next activity grants double XP.' },
    { id: 'c_freeze', name: 'Streak Freeze',      icon: '🧊', price: 200, usable: false, desc: 'Passive. Saves your streak automatically on one missed day.' },
    { id: 'c_cheat',  name: 'Cheat Meal Scroll',  icon: '📜', price: 40,  usable: true,  desc: 'Activate it before a planned treat to halve that junk item’s penalty.' },
    { id: 'c_bomb',   name: 'Rift Bomb',          icon: '💣', price: 250, usable: true,  desc: 'Deals 15% of the Rift boss’s max HP instantly.' },
  ];

  A.AURAS = [
    { id: 'azure',    name: 'Azure',          price: 0,    rank: 0, c1: '#3ec5ff', c2: '#2563eb', chart: '#22a6e8' },
    { id: 'violet',   name: 'Violet Abyss',   price: 500,  rank: 0, c1: '#b794ff', c2: '#6d28d9', chart: '#9b7bf0' },
    { id: 'emerald',  name: 'Emerald Pulse',  price: 800,  rank: 1, c1: '#3df5a8', c2: '#047857', chart: '#10b47a' },
    { id: 'crimson',  name: 'Crimson Fury',   price: 800,  rank: 1, c1: '#ff5d78', c2: '#b91c1c', chart: '#ec4b62' },
    { id: 'obsidian', name: 'Obsidian',       price: 1500, rank: 2, c1: '#e8ecf4', c2: '#4b5563', chart: '#338ced' },
    { id: 'gold',     name: 'Sovereign Gold', price: 2000, rank: 3, c1: '#ffd166', c2: '#b45309', chart: '#d28e05' },
  ];

  A.ITEMS = {};
  A.WEAPONS.forEach(i => (A.ITEMS[i.id] = Object.assign({ type: 'weapon' }, i)));
  A.ARTIFACTS.forEach(i => (A.ITEMS[i.id] = Object.assign({ type: 'artifact' }, i)));
  A.CONSUMABLES.forEach(i => (A.ITEMS[i.id] = Object.assign({ type: 'consumable', rarity: 'common', rank: 0 }, i)));

  /* ---------- Achievements ---------- */
  A.ACHIEVEMENTS = [
    { id: 'first',    name: 'First Step',          desc: 'Log your first activity',              reward: 20,   check: c => c.acts >= 1 },
    { id: 'act25',    name: 'Regular',             desc: 'Log 25 activities',                    reward: 50,   check: c => c.acts >= 25 },
    { id: 'act100',   name: 'Devoted',             desc: 'Log 100 activities',                   reward: 150,  check: c => c.acts >= 100 },
    { id: 'act500',   name: 'Relentless',          desc: 'Log 500 activities',                   reward: 500, check: c => c.acts >= 500 },
    { id: 'min1k',    name: 'Thousand Minutes',    desc: '1,000 total active minutes',           reward: 100,  check: c => c.minutes >= 1000 },
    { id: 'min10k',   name: 'Ten Thousand',        desc: '10,000 total active minutes',          reward: 600,  check: c => c.minutes >= 10000 },
    { id: 's3',       name: 'Spark',               desc: 'Reach a 3-day streak',                 reward: 30,   check: c => c.best >= 3 },
    { id: 's7',       name: 'Iron Will',           desc: 'Reach a 7-day streak',                 reward: 80,   check: c => c.best >= 7 },
    { id: 's30',      name: 'Unbreakable',         desc: 'Reach a 30-day streak',                reward: 300,  check: c => c.best >= 30 },
    { id: 's100',     name: 'Eternal Flame',       desc: 'Reach a 100-day streak',               reward: 1000, check: c => c.best >= 100 },
    { id: 'rift1',    name: 'Rift Breaker',        desc: 'Clear your first Rift',                reward: 60,   check: c => c.rifts >= 1 },
    { id: 'rift10',   name: 'Rift Hunter',         desc: 'Clear 10 Rifts',                       reward: 400,  check: c => c.rifts >= 10 },
    { id: 'lv10',     name: 'Double Digits',       desc: 'Reach level 10',                       reward: 100,  check: c => c.level >= 10 },
    { id: 'lv25',     name: 'Veteran',             desc: 'Reach level 25',                       reward: 250,  check: c => c.level >= 25 },
    { id: 'lv50',     name: 'Elite',               desc: 'Reach level 50',                       reward: 600,  check: c => c.level >= 50 },
    { id: 'lv100',    name: 'Pinnacle',            desc: 'Reach level 100',                      reward: 2000, check: c => c.level >= 100 },
    { id: 'clean7',   name: 'Sugar Slayer',        desc: '7 junk-free days in a row',            reward: 120,  check: c => c.cleanRun >= 7 },
    { id: 'clean30',  name: 'Untempted',           desc: '30 junk-free days in a row',           reward: 500,  check: c => c.cleanRun >= 30 },
    { id: 'hydro7',   name: 'Tidecaller',          desc: 'Drink 8 glasses on 7 different days',  reward: 60,   check: c => c.hydroDays >= 7 },
    { id: 'marathon', name: 'Marathoner',          desc: 'A single session of 120+ minutes',     reward: 100,  check: c => c.longest >= 120 },
    { id: 'early',    name: 'Dawn Hunter',         desc: 'Train before 7 AM',                    reward: 40,   check: c => c.early },
    { id: 'night',    name: 'Night Stalker',       desc: 'Train after 10 PM',                    reward: 40,   check: c => c.night },
    { id: 'allcats',  name: 'Jack of All Trades',  desc: 'Train in all 5 categories',            reward: 80,   check: c => c.cats >= 5 },
    { id: 'bighit',   name: 'Devastator',          desc: 'Deal 250+ damage in a single hit',     reward: 100,  check: c => c.maxHit >= 250 },
    { id: 'armed',    name: 'Armed',               desc: 'Buy your first weapon',                reward: 20,   check: c => c.weapons >= 1 },
    { id: 'legend',   name: 'Legend in the Making', desc: 'Own a Legendary item',                reward: 300,  check: c => c.rarities.legendary },
    { id: 'mythic',   name: 'Myth',                desc: 'Own a Mythic item',                    reward: 800,  check: c => c.rarities.mythic },
    { id: 'rich',     name: 'Hoarder',             desc: 'Hold 5,000 coins at once',             reward: 0,    check: c => c.coins >= 5000 },
    { id: 'debt',     name: 'Rock Bottom',         desc: 'Fall into coin debt',                  reward: 0,    check: c => c.coins < 0 },
    // Body milestones. Progress is measured from your first reading, or from where you set the goal.
    { id: 'body1',    cat: 'body', name: 'Self-Aware',      desc: 'Log your first body measurement',              reward: 20,  check: c => c.body.logs >= 1 },
    { id: 'body10',   cat: 'body', name: 'Scale Watcher',   desc: 'Log body metrics on 10 different days',        reward: 60,  check: c => c.body.logs >= 10 },
    { id: 'w2',       cat: 'body', name: 'First Shift',     desc: 'Move 2 kg toward your weight goal',            reward: 80,  check: c => c.body.wMoved >= 2 },
    { id: 'whalf',    cat: 'body', name: 'Halfway There',   desc: 'Reach 50% of your weight goal',                reward: 150, check: c => c.body.wProgress >= 0.5 },
    { id: 'w5',       cat: 'body', name: 'Reforged',        desc: 'Move 5 kg toward your weight goal',            reward: 250, check: c => c.body.wMoved >= 5 },
    { id: 'w10',      cat: 'body', name: 'Reborn',          desc: 'Move 10 kg toward your weight goal',           reward: 600, check: c => c.body.wMoved >= 10 },
    { id: 'goal1',    cat: 'body', name: 'Goal Crusher',    desc: 'Reach any body goal',                          reward: 300, check: c => c.body.goalsDone >= 1 },
    { id: 'waist3',   cat: 'body', name: 'Belt Tightener',  desc: 'Waist 3 cm smaller than your first measurement', reward: 120, check: c => c.body.waistDrop >= 3 },
    { id: 'waist8',   cat: 'body', name: 'Sculpted',        desc: 'Waist 8 cm smaller than your first measurement', reward: 400, check: c => c.body.waistDrop >= 8 },
    { id: 'rhr3',     cat: 'body', name: 'Steady Heart',    desc: 'Resting HR 3 bpm lower than your first reading', reward: 100, check: c => c.body.rhrDrop >= 3 },
    { id: 'rhr8',     cat: 'body', name: 'Iron Heart',      desc: 'Resting HR 8 bpm lower than your first reading', reward: 350, check: c => c.body.rhrDrop >= 8 },
    { id: 'rhr60',    cat: 'body', name: 'Athlete’s Pulse', desc: 'Resting HR of 60 or lower (after 3+ readings)', reward: 150, check: c => c.body.rhrLow },
  ];

  /* ---------- Body metrics ---------- */
  // lower: true when a smaller number is the healthy direction by default (a goal can override for weight).
  A.METRICS = {
    weight: { name: 'Weight',       unit: 'kg',  min: 25, max: 300, step: 0.1, lower: null, goalReward: 300, color: 'var(--chart)',
      tip: 'Same time each day: in the morning, after the bathroom, before eating or drinking.' },
    waist:  { name: 'Waist',        unit: 'cm',  min: 40, max: 200, step: 0.5, lower: true, goalReward: 200, color: 'var(--chart)',
      tip: 'Measure at the belly button, standing relaxed, after breathing out.' },
    rhr:    { name: 'Resting HR',   unit: 'bpm', min: 30, max: 130, step: 1,   lower: true, goalReward: 200, color: 'var(--chart)',
      tip: 'Right after waking, before getting up: count your pulse for 60 seconds or use a watch reading.' },
  };
  A.BODY_WEEKLY_REWARD = 10;

  /* ---------- Reminders ---------- */
  // water / move: repeating reminders every waterEvery / moveEvery minutes, only between fromHour and toHour.
  A.REMINDER_DEFAULTS = { enabled: false, streak: true, streakHour: 22, quest: true, questHour: 18,
    water: false, waterEvery: 60, move: false, moveEvery: 60, fromHour: 8, toHour: 22, waterSince: 0, moveSince: 0 };
  A.REMINDER_EVERY = [30, 45, 60, 90, 120, 180]; // interval choices in minutes
  A.WATER_GOAL = 8; // glasses a day: the Hydration quest, and when water reminders stop
})(window.ARISE);
