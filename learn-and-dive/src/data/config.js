/* Learn and Dive (code name GULP) central configuration: habitats, food, upgrades, boosts, tasks, economy, achievements.
   Every number that balances the game lives here and nowhere else.
   tools/simulate-economy.js reads this same file to check the pacing targets. */
(function (root) {
  'use strict';

  // The eight official Currents and Critters habitats, in prestige order.
  const HABITATS = [
    { id: 'pier', name: 'Pier', prestige: 0, title: 'Pier Pioneer', art: 'pier', badge: 'badge-pier', built: true,
      mechanic: 'Food drifts between the pilings on a gentle coastal current', bird: 'california-gull',
      music: { root: 60, scale: [0, 2, 4, 7, 9], bpm: 76 } },
    { id: 'tidepool', name: 'Tide Pool', prestige: 1, title: 'Tide Pool Traveler', badge: 'badge-tide-pool', built: false,
      mechanic: 'The tide rises and falls, opening new feeding pools', bird: 'california-gull' },
    { id: 'mangrove', name: 'Mangrove', prestige: 2, title: 'Mangrove Adventurer', badge: 'badge-mangrove', built: false,
      mechanic: 'Weave through the roots to find sheltered nursery food', bird: 'osprey' },
    { id: 'kelp', name: 'Kelp Forest', prestige: 3, title: 'Kelp Forest Explorer', badge: 'badge-kelp', built: false,
      mechanic: 'Ride currents through the swaying kelp', bird: null }, // no Kelp Forest bird chosen yet
    { id: 'reef', name: 'Coral Reef', prestige: 4, title: 'Coral Reef Champion', badge: 'badge-coral-reef', built: false,
      mechanic: 'Explore coral formations for hidden feeding spots', bird: 'magnificent-frigatebird' },
    { id: 'artreef', name: 'Artificial Reef', prestige: 5, title: 'Artificial Reef Guardian', badge: 'badge-artificial-reef', built: false,
      mechanic: 'Hidden passages and treasures in the reef structures', bird: 'great-albatross' },
    { id: 'arctic', name: 'Arctic Ocean', prestige: 6, title: 'Arctic Voyager', badge: 'badge-arctic', built: false,
      mechanic: 'Ice tunnels and cold currents', bird: 'horned-puffin' },
    { id: 'deep', name: 'Deep Ocean', prestige: 7, title: 'Deep Ocean Legend', badge: 'badge-deep', built: false,
      mechanic: 'Light-based exploration, like real deep-sea animals', bird: null }
  ];

  // Food. cap = belly space it takes, value = Critter Coins when sold, grow = how much it helps you grow.
  // An animal eats what its roster diet lists, and also everything the smaller Pier animals eat, which is worth
  // less to a bigger animal (owner, 2026-12-28: "you can eat anything ... it is just worth less because you
  // are bigger now"). See ECONOMY.smallerFood.
  const FOOD = {
    plankton: { name: 'Plankton', cap: 1, value: 1, grow: 1, color: 0xd8ffa0, glow: 0x9dffd0, size: 9 },
    algae: { name: 'Algae', cap: 1, value: 1, color: 0x6fcf7a, glow: 0xb6f5a8, size: 12 },
    detritus: { name: 'Seafloor bits', cap: 1, value: 1, color: 0xc49a6c, glow: 0xf3d6a8, size: 10 },
    copepods: { name: 'Copepods', cap: 1, value: 2, color: 0xffd6a0, glow: 0xffefc8, size: 8 },
    krill: { name: 'Krill', cap: 1, value: 2, color: 0xff9f8a, glow: 0xffd0c4, size: 11 },
    shrimp: { name: 'Shrimp', cap: 2, value: 4, color: 0xff8a7a, glow: 0xffc0b0, size: 14 },
    smallfish: { name: 'Small fish', pier: 'Sardines', cap: 3, value: 6, grow: 3, color: 0x9fd8ee, glow: 0xffffff, size: 22 },
    squid: { name: 'Squid', pier: 'Bobtail squid', cap: 4, value: 8, grow: 4, color: 0xf2a6c8, glow: 0xffd6ea, size: 20 },
    crabs: { name: 'Crabs', cap: 3, value: 6, color: 0xff8f5a, glow: 0xffc69e, size: 16 },
    clams: { name: 'Clams', cap: 3, value: 6, color: 0xe7d6b8, glow: 0xfff3dc, size: 16 },
    snails: { name: 'Snails', cap: 2, value: 4, color: 0xd9b48a, glow: 0xfbe2c2, size: 14 },
    urchins: { name: 'Urchins', cap: 3, value: 6, color: 0x9b6ad6, glow: 0xd2b6ff, size: 16 },
    kelp: { name: 'Kelp', cap: 1, value: 2, color: 0x9a8a2a, glow: 0xdccf6e, size: 14 },
    jellies: { name: 'Jellyfish', cap: 2, value: 4, color: 0xe8c8ff, glow: 0xffffff, size: 18 },
    parasites: { name: 'Cleaning', cap: 2, value: 4, color: 0xfff2a0, glow: 0xffffff, size: 10 },
    bigfish: { name: 'Big fish', cap: 5, value: 12, color: 0x7fa9d6, glow: 0xffffff, size: 30 },
    // the Pier's big baitfish, kept apart so each fish eater has its own meals (the Roosterfish eats mullet only)
    bigmullet: { name: 'Adult mullet', cap: 5, value: 12, grow: 5, color: 0x9c7b5a, glow: 0xffffff, size: 30 },
    bigbunker: { name: 'Adult bunker', cap: 5, value: 14, grow: 5, color: 0x8fb0c8, glow: 0xffffff, size: 30 }
  };

  // The Pier's food chain (owner, 2026-12-28: "always make something bigger that eats you", and the
  // sardines and mullet must not be attacked by everything). Each Pier animal has exactly one hunter, and it is
  // always bigger than you. Sizes are world pixels (the Pier animals are 74 to 165).
  //   prey:   adult baitfish; food for the fish eaters (food = the FOOD id you gulp)
  //   hunter: chases only the animal in `hunts`, inside its own band of water. Now and then it also eats one of
  //           the other fish (`feeds`, FOOD ids from its real diet): an adult baitfish, a sardine from a school,
  //           a squid (owner, 2026-12-29: "have the bigger fish sometimes eat the other fish")
  //   boss:   lives in the Boss Arena (PLACES 'arena'), one at a time. It hunts its own fish there (prey), and
  //           you beat it by hitting its TAIL, from behind, while it is busy attacking one of them, `hp` times
  //           (owner, 2026-12-28: the old boss lost by missing you, so it "killed itself"; 2026-12-29: "you can
  //           only hit its tail"). Each boss fights its own way (style):
  //             ambush: the grouper creeps up, gulps a fish in a short rush, then stays still swallowing it
  //                     (`busy` seconds): a slow, easy tail to hit. A hit makes it BOOM (`boom`), pushing you away
  //             charge: the shark circles, then charges a fish from far off in a long straight rush and glides
  //                     on, slowing: you must chase it down to reach its tail. It also shakes for less time
  //                     (windup) before it lunges at you, and it feels fast movement close by (`sense`).
  // Diets: barracuda eat mullets, herrings and anchovies (Florida Museum), sardines too; Pacific bonito eat
  // sardines, anchovies and squid (California Sea Grant); tarpon eat menhaden (NOAA); goliath groupers live around piers and bridges and eat mostly crabs,
  // and fish too (FWC); bite marks show great white sharks attack bottlenose dolphins, uncommonly. Which of your
  // animals each hunter goes after is the game's choice, not a documented meal (see ANIMAL_ROSTER.md).
  // Two ways of hunting you (owner, 2026-12-29: "make sure that animals like the barracuda are hostile to you at
  // almost any level and they will swim after you for a bit then stop vs the goliath grouper does the charge thing"):
  //   chase (barracuda, bonito, sailfish, tarpon, and the sharks and squid): it swims after you for
  //          ECONOMY.hunterChaseSeconds (or its own chaseFor), darting when close, then gives up and swims away.
  //          The Pier's four go after every animal but the Dolphin, which is bigger than all of them.
  //   ambush (style 'ambush', the goliath grouper): it never chases. It waits by the pilings; when you swim
  //          close (lurk.sense from its mouth) it shakes for lurk.tell seconds, charges in a straight line at
  //          where you are heading, and stops: then it rests lurk.rest seconds. Swim to the side when it shakes.
  const BIGFISH = {
    mullet: { role: 'prey', food: 'bigmullet', size: 100, speed: 150 },
    bunker: { role: 'prey', food: 'bigbunker', size: 104, speed: 160 },
    barracuda: { role: 'hunter', size: 175, speed: 95, chase: 300, hunts: ['mullet', 'sardine', 'bunker', 'roosterfish'], feeds: ['bigmullet', 'smallfish'], escape: 8 },
    bonito: { role: 'hunter', size: 150, speed: 110, chase: 300, hunts: ['mullet', 'sardine', 'bunker', 'roosterfish'], feeds: ['smallfish', 'squid'], escape: 10 },
    tarpon: { role: 'hunter', size: 215, speed: 80, chase: 280, hunts: ['mullet', 'sardine', 'bunker', 'roosterfish'], feeds: ['bigbunker'], escape: 12 },
    // the Pier's own goliath grouper and great white shark (art = the painting they use). The grouper waits by the
    // deep pilings and charges whoever swims close (style 'ambush', lurk: see above); the shark cruises over the
    // sand and chases the two animals that swim down there. The Mullet and the Sardine cannot swim that deep.
    'pier-grouper': { role: 'hunter', style: 'ambush', art: 'goliath-grouper', size: 250, speed: 60, chase: 300, hunts: ['bunker', 'roosterfish', 'bottlenose-dolphin'], feeds: ['bigmullet'], escape: 16,
      lurk: { sense: 340, tell: 0.6, speed: 900, overshoot: 170, time: 0.7, rest: 3.5 } },
    'pier-shark': { role: 'hunter', art: 'great-white-shark', size: 320, speed: 120, chase: 330, hunts: ['roosterfish', 'bottlenose-dolphin'], feeds: ['bigbunker'], escape: 20 },
    // The two bosses live in the Boss Arena (the Artificial Reef), one at a time, and fight only a Bottlenose
    // Dolphin (owner, 2026-12-29: "make the artificial reef area the boss arena and you can only access it if
    // you have reached the bottlenose dolphin or higher"). You hit only the TAIL, from behind, and after each hit
    // the tail needs tailCd seconds before it can be hit again. Each fights its own way, from its fun fact:
    //   grouper (ambush): waits, rushes a passing fish in a short gulp and sits still swallowing (`busy`): its
    //            tail is open then. When it feels threatened (each hit) it BOOMS: real goliath groupers flex
    //            their swim bladders to make a loud low boom that divers can feel. The boom pushes you away.
    //   shark (charge): it senses movement (real great whites have pores on the snout, the ampullae of
    //            Lorenzini, that feel the electric signals of moving prey). Swim fast near it and it feels you
    //            and charges; swim slowly (point close to your animal) and it does not. Its tail is open while
    //            it eats a fish it charged, and after a hit it is on the alert for `sense.alert` seconds.
    'goliath-grouper': { role: 'boss', style: 'ambush', size: 330, speed: 70, lunge: 1150, hunts: ['bottlenose-dolphin'], reward: 300, growth: 0, hp: 3,
      prey: 'mullet', strike: { range: 360, speed: 950, time: 0.42 }, busy: 3.2, huntEvery: [2.2, 4], boom: { r: 430, push: 700, time: 0.45 } },
    'great-white-shark': { role: 'boss', style: 'charge', size: 400, speed: 150, lunge: 1350, hunts: ['bottlenose-dolphin'], reward: 450, growth: 0, hp: 4,
      prey: 'bunker', strike: { range: 700, speed: 1100, time: 0.8 }, busy: 2.6, huntEvery: [1.8, 3.2], windup: 0.8,
      sense: { r: 760, share: 0.45, alertShare: 0.12, alert: 3, notice: 0.35 } },
    // More hunters, and a different set in each place (owner, 2026-12-29: "make more things hostile and more
    // different animals depending on the area ... make it so there are tons of animals that can kill you").
    // Sailfish hunt schooling fish like sardines, slashing through the school with their bills (Domenici and
    // others, Proceedings of the Royal Society B, 2014). Great barracuda live around coral reefs; great white
    // sharks hunt along kelp forests and can dive very deep; giant squid live in the deep, dark ocean and catch
    // fish and other squid with their two long tentacles. Which of your animals each one chases is the game's choice.
    // A deep hunter is quicker to notice you (sense, world pixels), chases for longer (chaseFor, seconds) and
    // darts again sooner (hunt: these numbers in place of ECONOMY.hunt's): the Deep Ocean is the dangerous place.
    sailfish: { role: 'hunter', size: 205, speed: 105, chase: 330, hunts: ['mullet', 'sardine', 'bunker', 'roosterfish'], feeds: ['smallfish'], escape: 10 },
    'reef-barracuda': { role: 'hunter', art: 'barracuda', size: 175, speed: 95, chase: 310, hunts: ['sardine', 'bunker', 'roosterfish'], escape: 10 },
    'kelp-shark': { role: 'hunter', art: 'great-white-shark', size: 330, speed: 115, chase: 340, hunts: ['bunker', 'roosterfish', 'bottlenose-dolphin'], escape: 18 },
    'deep-squid': { role: 'hunter', art: 'giant-squid', size: 300, speed: 95, chase: 360, hunts: ['roosterfish', 'bottlenose-dolphin'], escape: 14,
      sense: 640, chaseFor: 6, hunt: { chaseShare: 0.96, dartRange: 300, dartCd: 0.8 } },
    'deep-shark': { role: 'hunter', art: 'great-white-shark', size: 360, speed: 125, chase: 380, hunts: ['roosterfish', 'bottlenose-dolphin'], escape: 20,
      sense: 720, chaseFor: 6, hunt: { chaseShare: 0.97, dartRange: 320, dartCd: 0.8 } }
  };
  const BOSS_ORDER = ['goliath-grouper', 'great-white-shark'];
  // Who lives where. band = the share of the water, from the surface (0) down to the sand (1); side = which part
  // of the Pier. Each game picks again (owner, 2026-12-28: "make sure the same animals do not spawn in the same
  // place each time"): 'random' is left or right of the big piling, at random; 'other' is the other side from the
  // entry before; 'lair' is a boss's own stretch of water, placed at random; 'all' is anywhere. lair: these prey
  // fish live in that boss's lair, so it always has fish to hunt. The fish you can eat live in their own bands
  // of water, so finding food is part of the game.
  const PIER_FISH = [
    { id: 'mullet', count: 6, band: [0.4, 0.62], side: 'random' },
    { id: 'bunker', count: 6, band: [0.42, 0.66], side: 'other' },
    { id: 'barracuda', count: 3, band: [0.06, 0.34], side: 'all' },
    { id: 'bonito', count: 3, band: [0.16, 0.46], side: 'all' },
    { id: 'sailfish', count: 2, band: [0.2, 0.42], side: 'all' },
    { id: 'tarpon', count: 3, band: [0.38, 0.64], side: 'all' },
    { id: 'pier-grouper', count: 2, band: [0.66, 0.84], side: 'piling' },
    { id: 'pier-shark', count: 2, band: [0.87, 0.99], side: 'all' }
  ];
  // Animals that walk the bottom (owner, 2026-12-29: "make like the crabs at the bottom"). Swim into one and it
  // pinches: you are knocked back and drop some of the food in your belly (ECONOMY.pinch; never coins). Each place
  // has its own: king crabs on the Pier's sand and on the floor of the Deep Ocean, lobsters and sea urchins in the
  // Kelp Garden. speed 0 stays put: a sea urchin's spines prick whatever bumps into it. Real king crabs live in
  // cold northern seas, some kinds far down in the deep; one under this pier is the game's idea.
  const CRAWLERS = {
    pier: [{ id: 'king-crab', count: 5, size: 150, speed: 55 }],
    kelp: [{ id: 'lobster', count: 3, size: 150, speed: 45 }, { id: 'sea-urchin', count: 4, size: 92, speed: 0 }],
    deep: [{ id: 'king-crab', count: 5, size: 170, speed: 62 }]
  };
  const DEEP_FISH = PIER_FISH; // the old name, kept for the tools

  // The water in five zones, top to bottom. `lives` = what the zone is known for (shown when you first arrive).
  // The Pier's zones, top to bottom. Each has something of its own (owner, 2026-12-29: "make each zone have
  // something different"): `special` says what, in a line, on the zone note and the map. Below the Shallows each
  // zone has one passage to a place, on alternating sides (Coral Reef right, Kelp Garden left, Boss Arena right),
  // and the Deep Ocean is down through a little cave in the bottom-left corner (owner, 2026-12-29).
  const ZONES = [
    { id: 'shallows', name: 'Sunny Shallows', from: 0, to: 0.18, lives: `Critter Cove, the leaderboard and the daily chest. Plankton drifts here, gulls drop gifts, and you can leap out of the water.`, special: 'Critter Cove, gifts from the gulls, and leaps', icon: 'hermit-crab' },
    { id: 'shoals', name: 'Sardine Shoals', from: 0.18, to: 0.4, lives: 'Sardine schools swim here: hide in one when a hunter comes. Barracuda, bonito and sailfish hunt here, and the way to the Coral Reef is on the right.', special: 'Sardine schools to hide in, and the way to the Coral Reef (right)', icon: 'sardine' },
    { id: 'blue', name: 'Big Fish Blue', from: 0.4, to: 0.64, lives: 'Adult mullet on one side of the big piling, adult bunker on the other: big meals that help you grow. Tarpon hunt here, and the way to the Kelp Garden is on the left.', special: 'Big meals: adult mullet and bunker, and the way to the Kelp Garden (left)', icon: 'tarpon' },
    { id: 'pilings', name: 'Deep Pilings', from: 0.64, to: 0.84, lives: 'Goliath groupers wait among the deep pilings and charge at whoever swims close. The way to the Boss Arena is on the right.', special: 'Goliath groupers, and the way to the Boss Arena (right)', icon: 'goliath-grouper' },
    { id: 'sand', name: 'Sandy Deep', from: 0.84, to: 1.0001, lives: 'King crabs walk the bottom and pinch, bobtail squid jet over the sand, and great white sharks hunt the Roosterfish and the Bottlenose Dolphin. The little cave in the bottom-left corner leads down to the Deep Ocean.', special: 'King crabs, bobtail squid, and the cave down to the Deep Ocean (bottom left)', icon: 'bobtail-squid' }
  ];

  // Places to explore beside the Pier (owner, 2026-12-28: "make there different places to explore and maybe a
  // mini game"; 2026-12-29: the artificial reef is the Boss Arena, the coral reef has the rings, the deep ocean is
  // at the bottom, the places sit left and right, and "you have to be a certain critter to get into it"). Each is
  // one Currents and Critters painting, scaled up whole. A passage at the Pier's edge (side), at `depth` (a share
  // of the water), leads in; `from` names the smallest animal let in, shown on the passage. side 'corner' is the
  // little cave in the Pier's bottom-left corner (owner, 2026-12-29: "there is a hole to go into the deep ocean at
  // the bottom in the corner make there a little cave"). race: a Ring Race; chests: hidden chests; arena: the
  // bosses live here; deep: its animals change with each Ocean Cycle. hunters: the hunters that live there (id:
  // count, from BIGFISH); visitors: `pick` of these harmless animals swim there each visit (the game picks again
  // every visit). abyss: the Deep Ocean is made this many times deeper (owner, 2026-12-29: "make the deep ocean
  // wayy farther down"): the plain open water at the top of its painting repeats down that many more times, so
  // its sea floor is far below. treasure: the Deep Treasure, a big chest on the sea floor (ECONOMY.deepChest).
  const PLACES = [
    { id: 'reef', name: 'Coral Reef', art: 'coral-reef', side: 'right', depth: 0.28, scale: 3, race: true, from: 'sardine',
      lives: 'Plankton over the coral, reef fish to meet, a Ring Race, and chests hidden in the rocks. Barracuda hunt here. Sardine and bigger.',
      plankton: 220, schools: 1, prey: {}, chests: 4, rings: 9, hunters: { 'reef-barracuda': 2 },
      visitors: { pick: 4, from: ['clownfish', 'blue-tang', 'reef-triggerfish', 'cleaner-wrasse', 'mandarin-goby', 'loggerhead-sea-turtle', 'cuttlefish', 'spinner-dolphin'] } },
    { id: 'kelp', name: 'Kelp Garden', art: 'kelp-garden', side: 'left', depth: 0.52, scale: 3, race: true, from: 'bunker',
      lives: 'Sardine schools and adult mullet among the kelp, and another Ring Race. Great white sharks hunt here, and lobsters and sea urchins wait on the bottom. Bunker and bigger.',
      plankton: 130, schools: 2, prey: { mullet: 5 }, chests: 0, rings: 9, hunters: { 'kelp-shark': 2 } },
    { id: 'arena', name: 'Boss Arena', art: 'artificial-reef', side: 'right', depth: 0.74, scale: 2.3, arena: true, from: 'bottlenose-dolphin',
      lives: 'The Artificial Reef, where the bosses live: the goliath grouper and the great white shark. Bottlenose Dolphin and bigger.',
      plankton: 60, schools: 0, prey: {}, chests: 0, rings: 0 },
    { id: 'deep', name: 'Deep Ocean', art: 'deep-ocean', side: 'corner', depth: 1, scale: 2.3, deep: true, from: 'roosterfish', abyss: 7, treasure: true,
      lives: 'Far, far below the sunlight. Giant squid and great white sharks hunt here, king crabs pinch on the bottom, and the Deep Treasure waits at the very bottom. Different animals visit on every Ocean Cycle. Roosterfish and bigger.',
      plankton: 150, schools: 0, prey: {}, chests: 3, rings: 0, hunters: { 'deep-squid': 9, 'deep-shark': 4 } }
  ];
  // The harmless visitors of the Deep Ocean, for each Ocean Cycle (0 is the first time through; the cycle number
  // picks the row, so a later cycle meets different animals down there), two of each. Every one is a real deep
  // diver: deep-sea corals live in the dark; bigeye tuna, whale sharks, oceanic manta rays, yellowfin tuna and
  // narwhals all dive far below the sunlit water. `still` sits on the bottom. The giant squid were visitors here
  // until 2026-12-29; now they hunt (BIGFISH 'deep-squid'), so they live in the Deep Ocean on every cycle.
  const DEEP_LIFE = [
    { swim: ['big-eye-tuna', 'manta-ray'], still: 'deep-sea-coral' },
    { swim: ['whale-shark', 'big-eye-tuna'], still: 'deep-sea-coral' },
    { swim: ['manta-ray', 'yellowfin-tuna'], still: 'deep-sea-coral' },
    { swim: ['yellowfin-tuna', 'narwhal'], still: 'deep-sea-coral' },
    { swim: ['whale-shark', 'manta-ray'], still: 'deep-sea-coral' },
    { swim: ['big-eye-tuna', 'yellowfin-tuna'], still: 'deep-sea-coral' },
    { swim: ['narwhal', 'whale-shark'], still: 'deep-sea-coral' },
    { swim: ['whale-shark', 'big-eye-tuna', 'manta-ray'], still: 'deep-sea-coral' }
  ];
  // how big each visitor swims, in world pixels (the Coral Reef's and the Deep Ocean's)
  const VISITOR_SIZE = { 'big-eye-tuna': 200, 'whale-shark': 460, 'manta-ray': 300, 'yellowfin-tuna': 200, narwhal: 300, 'deep-sea-coral': 280,
    clownfish: 72, 'blue-tang': 100, 'reef-triggerfish': 110, 'cleaner-wrasse': 70, 'mandarin-goby': 70, 'loggerhead-sea-turtle': 240, cuttlefish: 140, 'spinner-dolphin': 220 };
  const DEEP_SIZE = VISITOR_SIZE; // the old name

  // Boosts: short power-ups from the Market, bought with Critter Coins (a place to spend coins once every
  // upgrade is bought). price x tier, where tier grows with the animal you are: [1, 2, 4, 8, 16].
  // Each picture is a Currents and Critters animal, chosen for a real reason.
  const BOOSTS = [
    { id: 'speed', name: 'Speed Boost', icon: 'yellowfin-tuna', iconWhy: 'tunas are built like torpedoes for fast swimming', say: 'Swim 40 percent faster for 60 seconds.', secs: 60, price: 25 },
    { id: 'shield', name: 'Shield Bubble', icon: 'clownfish', iconWhy: 'clownfish live safely among stinging anemone tentacles', say: 'No hunter can catch you for 60 seconds.', secs: 60, price: 35 },
    { id: 'market', name: 'Busy Market', icon: 'cleaner-wrasse', iconWhy: 'cleaner wrasse run cleaning stations where bigger fish line up like customers', say: 'Twice the Critter Coins for every trade, for 90 seconds.', secs: 90, price: 45 },
    { id: 'dive', name: 'Deep Dive', icon: 'emperor-penguin', iconWhy: 'emperor penguins can dive over 1,500 feet deep', say: 'Swim one zone deeper than your animal can, for 60 seconds.', secs: 60, price: 30 }
  ];

  // Critter Cove tasks: three at a time, from the hermit crab. counts = the game event that moves it on.
  // for = only for these animals; after = only after this many trades; n = how many (picked at random).
  // weight x the reward for your animal (ECONOMY.tasks.reward) = Critter Coins.
  const TASKS = [
    { id: 'plankton', say: 'Gulp {n} plankton', counts: 'ate:plankton', n: [15, 25, 35], for: ['mullet', 'sardine', 'bunker'], weight: 1, icon: 'food' },
    { id: 'trade', say: 'Trade at Critter Cove {n} times', counts: 'sold', n: [2, 3], weight: 1, icon: 'hermit-crab' },
    { id: 'leap', say: 'Leap out of the water {n} times', counts: 'leap', n: [2, 3], weight: 0.8, icon: 'jump' },
    { id: 'escape', say: 'Get away from a hunter', counts: 'escaped', n: [1], for: ['mullet', 'sardine', 'bunker'], after: 1, weight: 1.3, icon: 'hunter' },
    { id: 'hide', say: 'Hide in a sardine school from a hunter', counts: 'escaped:school', n: [1], for: ['mullet', 'sardine', 'bunker'], after: 1, weight: 1.6, icon: 'sardine' },
    { id: 'sardines', say: 'Catch {n} sardines', counts: 'ate:smallfish', n: [4, 6], for: ['roosterfish'], weight: 1, icon: 'sardine' },
    { id: 'mullet', say: 'Catch {n} adult mullet', counts: 'ate:bigmullet', n: [1, 2], for: ['roosterfish', 'bottlenose-dolphin'], weight: 1.2, icon: 'mullet' },
    { id: 'bunker', say: 'Catch {n} adult bunker', counts: 'ate:bigbunker', n: [1, 2], for: ['bottlenose-dolphin'], weight: 1.2, icon: 'bunker' },
    { id: 'squid', say: 'Catch {n} bobtail squid', counts: 'ate:squid', n: [2, 3], for: ['bottlenose-dolphin'], weight: 1.2, icon: 'bobtail-squid' },
    { id: 'dive', say: 'Swim down to the {zone}', counts: 'zone', n: [1], weight: 1, icon: 'zone' },
    { id: 'gift', say: "Catch a bird's gift", counts: 'gift', n: [1], weight: 1, icon: 'california-gull' },
    { id: 'buy', say: 'Buy something at the Market', counts: 'bought', n: [1], after: 1, weight: 0.8, icon: 'shop' },
    { id: 'boss', say: 'Beat the {boss} in the Boss Arena: hit its tail', counts: 'boss', n: [1], for: ['bottlenose-dolphin'], weight: 3, icon: 'boss' },
    { id: 'explore', say: 'Swim to {place}', counts: 'place', n: [1], weight: 1, icon: 'place' },
    { id: 'race', say: 'Finish a Ring Race', counts: 'race', n: [1], weight: 1.5, icon: 'ring' },
    { id: 'hidden', say: 'Find a hidden chest in the Coral Reef or the Deep Ocean', counts: 'hidden', n: [1], weight: 1.2, icon: 'chest' }
  ];

  // Upgrades, bought from the hermit crab at Critter Cove (owner, 2026-12-28: upgrades only there, and "a lot
  // more of each upgrade"). cost(level) = round(base * growth^level). Every level does something you can see:
  // the Market shows what it does now and what the next level does. `live` = works in this build;
  // the shop only ever shows live upgrades, so nothing on screen is a placeholder.
  // `opensAt` = Critter Coins earned in all (s.life.coins: spending never lowers it) before it appears in the
  // Market. Owner, 2026-12-30: "way more upgrades" and "you unlock the other upgrades way to fast": all 12 were
  // open after 8 trades, about 3 minutes for a quick player and 8 for a young child. So there are 19 now, and
  // each opens at about 1.4 times the coins of the one before, so in coins every gap is longer than the last.
  // Coins come in faster as you grow, but not that much faster, so in play time the gaps grow too, apart from a
  // few small dips where coins come in unevenly around an Ocean Cycle (tools/simulate-economy.js
  // --upgrades prints when each opens and is first bought; the last opens after about 70 minutes for a quick player
  // and 85 for a young child). The Market says how many more coins open the next one. Trades were
  // the measure until then, but a bigger belly means fewer trips, and a new Ocean Cycle (a small belly again)
  // means more, so trades gave uneven gaps. The automatic ones (Auto Gulp, the "auto collect", and Auto Sell) open
  // late and cost the most. A picture's `iconWhy` shows when you point at it, so each is a real fact.
  const UPGRADES = [
    { id: 'capacity', name: 'Gulp Capacity', icon: 'peruvian-pelican', iconWhy: "a pelican's throat pouch holds a big gulp", say: 'Hold more food in your belly.', live: true, max: 30, base: 6, growth: 1.3, opensAt: 1,
      effect: l => 8 + l * 5, unit: 'belly space' },
    { id: 'speed', name: 'Speedy Fins', icon: 'sailfish', iconWhy: "sailfish are some of the fastest fish in the sea", say: 'Swim faster.', live: true, max: 20, base: 8, growth: 1.36, opensAt: 15,
      effect: l => 1 + l * 0.06, unit: 'x speed' },
    { id: 'mouth', name: 'Big Mouth', icon: 'whale-shark', iconWhy: "the whale shark has one of the widest mouths of any fish", say: 'Gulp food from farther away.', live: true, max: 20, base: 14, growth: 1.36, opensAt: 40,
      effect: l => 1 + l * 0.07, unit: 'x mouth size' },
    { id: 'golden', name: 'Golden Gulp', icon: 'mahi-mahi', iconWhy: "mahi mahi shine gold and green", say: 'Get more Critter Coins every time you trade.', live: true, max: 25, base: 20, growth: 1.34, opensAt: 90,
      effect: l => 1 + l * 0.15, unit: 'x coins' },
    { id: 'bloom', name: 'Plankton Bloom', icon: 'manta-ray', iconWhy: "manta rays gather where plankton is thick", say: 'More plankton drifts through the Pier.', live: true, max: 15, base: 25, growth: 1.4, opensAt: 160,
      effect: l => 1 + l * 0.15, unit: 'x plankton' },
    { id: 'birdbuddy', name: 'Bird Buddy', icon: 'california-gull', iconWhy: "the gull brings the gifts", say: 'Birds visit more often and bring bigger gifts.', live: true, max: 15, base: 60, growth: 1.4, opensAt: 260,
      effect: l => ({ every: Math.max(25, 70 - l * 3), coins: 12 + l * 10 }), unit: '' },
    { id: 'magnet', name: 'Critter Magnet', icon: 'loggerhead-sea-turtle', iconWhy: "loggerheads find their way using Earth's magnetic field", say: 'Nearby food floats toward your mouth.', live: true, max: 15, base: 80, growth: 1.4, opensAt: 400,
      effect: l => l * 25, unit: 'pull range' },
    { id: 'growth', name: 'Super Growth', icon: 'staghorn-coral', iconWhy: 'staghorn coral is one of the fastest-growing corals', say: 'Every bite helps you grow more, so you grow into the next animal sooner.', live: true, max: 10, base: 130, growth: 1.45, opensAt: 600,
      effect: l => 1 + l * 0.05, unit: 'x growth' },
    { id: 'power', name: 'Gulp Power', icon: 'goliath-grouper', iconWhy: "groupers gulp prey with powerful suction", say: 'Every gulp grabs extra food close by.', live: true, max: 10, base: 160, growth: 1.5, opensAt: 900,
      effect: l => l, unit: 'extra per gulp' },
    // owner, 2026-12-28: "an upgrade that spawns better fish and another one that spawns more fish that is more
    // expensive". Better Fish: some food and fish come out golden (worth ECONOMY.golden times the coins and growth).
    // More Fish: more sardines, adult fish and squid, in the Pier and its places; it costs more than Better Fish.
    { id: 'betterfish', name: 'Better Fish', icon: 'king-salmon', iconWhy: 'king salmon are the biggest of the Pacific salmon', say: 'Some food and fish come out golden: worth three times the coins and twice the growth.', live: true, max: 20, base: 200, growth: 1.42, opensAt: 1350,
      effect: l => l * 0.03, unit: 'golden' },
    { id: 'sneaky', name: 'Sneaky Skin', icon: 'cuttlefish', iconWhy: 'cuttlefish can change the colour of their skin to blend in', say: 'Hunters only notice you when you are closer.', live: true, max: 8, base: 260, growth: 1.45, opensAt: 2000,
      effect: l => 1 - l * 0.05, unit: 'hunter sight' },
    { id: 'treasure', name: 'Treasure Finder', icon: 'common-octopus', iconWhy: 'octopuses search rocks and cracks with their arms to find hidden food', say: 'Chests and treasure give more Critter Coins.', live: true, max: 10, base: 320, growth: 1.45, opensAt: 2900,
      effect: l => 1 + l * 0.1, unit: 'x chest coins' },
    { id: 'shell', name: 'Tough Shell', icon: 'king-crab', iconWhy: 'king crabs are covered in a hard, spiny shell', say: 'When a hunter catches you, you keep some of the food in your belly.', live: true, max: 8, base: 380, growth: 1.5, opensAt: 4100,
      effect: l => l * 0.06, unit: 'of your food kept' },
    { id: 'racer', name: 'Ring Racer', icon: 'flying-fish', iconWhy: 'flying fish glide over the water on their big front fins', say: 'More Critter Coins and growth for every ring in a Ring Race.', live: true, max: 8, base: 450, growth: 1.45, opensAt: 5800,
      effect: l => 1 + l * 0.15, unit: 'x race rewards' },
    { id: 'boostkeep', name: 'Boost Keeper', icon: 'great-albatross', iconWhy: 'albatrosses can glide for hours with barely a flap of their wings', say: 'Boosts last longer.', live: true, max: 10, base: 520, growth: 1.45, opensAt: 8100,
      effect: l => 1 + l * 0.1, unit: 'x boost time' },
    { id: 'ability', name: 'Special Ability', icon: 'mantis-shrimp', iconWhy: 'the mantis shrimp strikes with one of the fastest punches in the animal world', say: "Your animal's special ability is ready again sooner and lasts longer.", live: true, max: 8, base: 600, growth: 1.5, opensAt: 11200,
      effect: l => 1 + l * 0.1, unit: 'x ability' },
    { id: 'autogulp', name: 'Auto Gulp', icon: 'sea-anemone', iconWhy: "an anemone catches food that drifts into its tentacles", say: 'Gulp nearby food all by yourself, now and then.', live: true, max: 10, base: 1500, growth: 1.6, opensAt: 15300,
      effect: l => l ? { every: Math.max(0.6, +(2.6 - l * 0.2).toFixed(1)), range: 110 + l * 20, count: 1 + Math.ceil(l / 2) } : null, unit: '' },
    { id: 'morefish', name: 'More Fish', icon: 'sardine', iconWhy: 'sardines swim in schools of thousands', say: 'More sardines, adult fish and squid swim in the Pier and its places.', live: true, max: 15, base: 800, growth: 1.55, opensAt: 20800,
      effect: l => 1 + l * 0.12, unit: 'x fish' },
    { id: 'autosell', name: 'Auto Sell', icon: 'hermit-crab', iconWhy: "the hermit crab keeps Critter Cove", say: 'When your belly is full, trade from anywhere.', live: true, max: 3, base: 2000, growth: 2, opensAt: 28000,
      effect: l => [0, 0.8, 0.9, 1][l], unit: 'x when full' },
    { id: 'frenzy', name: 'Fish Frenzy', icon: 'bonito', say: 'Short bursts when food is everywhere.', live: false, max: 5, base: 60, growth: 1.9 },
    { id: 'current', name: 'Current Rider', icon: 'king-salmon', say: 'Ride ocean currents to swim farther, faster.', live: false, max: 5, base: 60, growth: 1.9 },
    { id: 'explorer', name: 'Habitat Explorer', icon: 'great-albatross', say: 'Start each new habitat with a head start.', live: false, max: 5, base: 60, growth: 1.9 }
  ];

  const ECONOMY = {
    // Pier discoveries: growth points needed to meet each next animal (since 2026-12-28; it was pieces of food).
    // Each food adds its FOOD.grow (plankton 1, a sardine 3, an adult mullet 5), times what it is worth to you
    // (ECONOMY.smallerFood); Ring Races, hidden chests and boss chests add growth too. The first three steps are
    // the same as before, as those animals eat plankton (1 point each). The Dolphin was 2,000 pieces of food,
    // which held a Roosterfish at one point a sardine; tools/simulate-economy.js puts the last step at about
    // 15 minutes for a quick player and 19 for a young child (2026-12-28).
    discover: { sardine: 50, bunker: 200, roosterfish: 650, 'bottlenose-dolphin': 2200 },
    // food from a smaller animal's menu: worth this much (coins and growth) for each size step you are above it.
    // A Roosterfish eating plankton gets half; a Dolphin a quarter of it, and half of a sardine.
    smallerFood: 0.5,
    // golden food from Better Fish: this many times the coins, and growth x `grow`
    golden: { coins: 3, grow: 2 },
    pierOrder: ['mullet', 'sardine', 'bunker', 'roosterfish', 'bottlenose-dolphin'],
    // bigger animals hold more: added to Gulp Capacity
    animalBelly: { mullet: 0, sardine: 2, bunker: 6, roosterfish: 16, 'bottlenose-dolphin': 30 },
    // sardine schools (food for the Roosterfish) live in the Sardine Shoals; bobtail squid (food for the Dolphin)
    // jet over the sand. band = share of the water, as in PIER_FISH.
    smallfish: { schools: 5, perSchool: 9, respawn: 6, size: 70, band: [0.16, 0.42] }, // More Fish adds fish to each school
    squid: { count: 8, size: 76, band: [0.7, 0.98] },
    sellRadius: 135,
    bigfishRespawn: 9, // seconds before an eaten big baitfish is replaced
    hunterSense: 380,  // how close you can get before a hunter notices you
    huntersAfterSales: 1, // hunters leave a new player alone until their first trade at Critter Cove
    hunterChaseSeconds: 4.5, // a hunter gives up after this long: you got away, and it swims off and rests (hunt.rest)
    // A hunter can really catch you (owner, 2026-12-29: "make sure ... bigger fish can kill you"). It chases at
    // chaseShare of your top speed; once close (dartRange from its mouth) it stops and shakes for `tell` seconds,
    // then darts dartSpeed x your top speed for dartTime seconds at where you will be. Swim the other way when it
    // shakes, hide in a school or by the piling, or Dash, and it misses; keep doing what you were doing and it
    // gets you. Swimming into a hunter that is not after you gets you caught too, even one that has not seen you: it
    // turns round and takes you (owner, 2026-12-30). Caught: your belly empties (never coins) and you start again at Critter Cove.
    // Feeding: every feedEvery seconds a hunter looks for one of its `feeds` within feedRange and darts after it
    // for at most feedTime seconds. It never takes a golden one, one near the hub, or one of the last feedKeep
    // of its kind in the water, so there is always food left for you.
    // Now that most hunters go after most animals (2026-12-29), at most `together` of them are after you at once,
    // and when one gives up the others wait `breather` seconds before one of them starts, so a chase ends and you
    // get a moment before the next. A hunter that gave up rests `rest` seconds, swimming away from you.
    hunt: { chaseShare: 0.92, dartRange: 250, tell: 0.3, dartTime: 0.42, dartSpeed: 2.1, dartCd: 1.2, recover: 0.8, mouthPad: 26,
      feedEvery: [18, 36], feedRange: 900, feedTime: 6, feedKeep: 4, feedBurst: 230, together: 2, breather: 2, rest: 5 },
    shieldSeconds: 4,  // after a hunter catches you, a bubble keeps you safe this long
    // Safety in numbers: inside a sardine school, or beside the pier's piling, a hunter's lunge misses.
    // Real hunters have a hard time picking one fish out of a crowd, and small fish shelter among pier posts.
    // (Bosses are dodged, not hidden from: a roosterfish or dolphin does not fit in a sardine school.)
    shelter: { schoolRadius: 150, schoolFish: 3, postMargin: 70, hold: 0.6, who: ['mullet', 'sardine', 'bunker'] }, // hold: seconds you stay safe after leaving
    escapePayEvery: 15, // seconds before the same hunter pays escape coins again, so hiding cannot be farmed
    escapePayGap: 5, // and seconds between any two paid escapes, now that many hunters go after each animal
    // Boss fights (2026-12-28, in the Boss Arena since 2026-12-29): a boss hunts its own fish. While it attacks one
    // (its strike, and the busy moment after), its tail is open: swim into its tail to hit it (tailPad = how close
    // counts), and then the tail rests tailCd seconds before it can be hit again. BIGFISH.hp
    // hits and it swims off beaten, leaving a treasure chest (coins, and growth for an animal still growing).
    // Now and then (attackEvery seconds) it also comes for you: it stalks, shakes (windup), then lunges. While it
    // shakes, its red ring follows you and aims ahead of you; `lockAt` seconds before it lunges the ring stops
    // and turns solid (owner, 2026-12-29: "make sure the bosses can kill you"; it used to lunge at where you
    // were when it began to shake, so anything still swimming was long gone). Change direction when the ring
    // stops and it misses; swim on the same way, or sit still, and it catches you. Its mouth catches you too,
    // whenever it is not busy or dizzy. Caught: your belly empties and you start again at Critter Cove, as with
    // any hunter. Misses no longer beat it: only hits do. The next boss comes into the arena `next` seconds after
    // one is beaten (the one beaten fewest times), and a rematch pays rematchPay x the chest. The ring stops lockAt seconds before the lunge: a Dolphin starting from a
    // stop needs about that long to clear the bite (at 0.28 s it moved about 70 px, short of the 84 px bite, so the
    // game's own advice could not work; measured 2026-12-29).
    boss: { sense: 560, windup: 1.2, lockAt: 0.5, lunge: 0.58, overshoot: 150, dizzy: 1.1, rematch: 120, rematchPay: 0.5, hitPad: 26, attackEvery: [6, 9],
      tailPad: 30, tailCd: 1.4, hurt: 0.6, knock: 170, next: 15 }, // next: seconds before the next boss swims into the arena
    // How deep each animal can swim, as a share of the water from the surface down to the sand
    // (a game rule: bigger animals dive deeper). Critter Cove is at the top, so every animal reaches it.
    // From the Roosterfish up, every zone is open (owner, 2026-12-29: "make all the zones accessible if you are
    // above a certain animal").
    depth: { mullet: 0.3, sardine: 0.44, bunker: 0.62, roosterfish: 1, 'bottlenose-dolphin': 1 },
    diveBoost: 0.2, // Deep Dive adds this much depth while it lasts
    // The Dolphin's Signature Whistle calls its pod (owner, 2026-12-29: "make the dolphin whistle summon other
    // dolphins that surround nearby fish and bring them towards you"): `count` dolphins swim in and circle you at
    // `r` for `time` seconds, and the fish inside the circle are herded to you; then they swim off.
    pod: { count: 3, r: 430, spin: 1.5, time: 4, speed: 1400, size: 0.8, reach: 900 },
    // The Sardine's Call the School (owner, 2026-12-30: "make the sardines ability to call in the sardines around it
    // and so your sardine can hid in the other ones and you are invincible for a little bit"): `fish` sardines swim
    // in from all around and pack into a ball around you, and the Pier's schools within `reach` swim over too. For
    // `secs` seconds no hunter can catch you (or pinch you), and a hunter after you loses you and gives up; then
    // the ball breaks up. Ready again after `cooldown` seconds. The Special Ability upgrade shortens the wait and
    // makes it last longer. r: how far from you the ball swirls.
    school: { secs: 3, cooldown: 20, fish: 14, reach: 1400, r: [55, 120], spin: 2.2, size: 62 },
    // The hub at the top middle of the Pier, one above the other: Critter Cove, the leaderboard below it and the
    // daily chest below that (owner, 2026-12-28). It is the one safe place, and only it (owner, 2026-12-30: "you
    // should not be safe in the entire pier just the section of the pier that you spawn it at the top to the
    // bottom on the daily chest"). Hunters keep `safe` world pixels away from the line from Critter Cove down to
    // the chest, and never eat a fish that near it, so there is always food by Critter Cove; you are safe within
    // `safe` - 150 of it. Everywhere else on the Pier they come for you.
    hub: { safe: 400 },
    // The daily chest: opens again `hours` after you last opened it, with a timer on it (owner, 2026-12-28:
    // "have 24 hour timer on the chest"). base + perAnimal x animals met, and a free boost (the day's one).
    // No streaks: missing a day loses nothing.
    daily: { base: 40, perAnimal: 30, boostSecs: 60, hours: 24 },
    // the Ring Race, the mini game in each place: swim through each ring before the clock runs out.
    // The clock is the time to swim the course at `pace` of your top speed, plus `spare` seconds. Pays per ring by
    // animal (coins, and growth while you are still growing), and `finish` x more for every ring.
    race: { pace: 0.5, spare: 4, gap: [520, 820], ringR: 95, again: 25, finish: 0.5,
      perRing: { coins: { mullet: 2, sardine: 3, bunker: 5, roosterfish: 10, 'bottlenose-dolphin': 18 }, grow: { mullet: 1, sardine: 2, bunker: 4, roosterfish: 10, 'bottlenose-dolphin': 0 } } },
    // chests hidden in a place's rocks: each comes back `again` seconds of play after you find it
    hidden: { again: 180, coins: { mullet: 15, sardine: 25, bunker: 45, roosterfish: 80, 'bottlenose-dolphin': 140 }, grow: { mullet: 6, sardine: 12, bunker: 30, roosterfish: 80, 'bottlenose-dolphin': 0 } },
    // the Deep Treasure, the big chest on the floor of the Deep Ocean (owner, 2026-12-29: "at the bottom there is a
    // big chest"): it pays by animal (coins, and growth while you are still growing), then fills again `again`
    // seconds of play later. Getting down to it past the Deep Ocean's hunters is the hard part.
    deepChest: { again: 600, coins: { roosterfish: 450, 'bottlenose-dolphin': 900 }, grow: { roosterfish: 300, 'bottlenose-dolphin': 0 } },
    // A crawler's pinch (CRAWLERS): you are knocked back (`push` world pixels a second, with only a little control
    // for `stun` seconds) and drop `lose` of the food in your belly. Then a short bubble (`shield` seconds), and
    // that crawler cannot pinch again for `cd` seconds. `pad`: how close counts as touching.
    pinch: { lose: 0.25, push: 700, stun: 0.45, shield: 1.2, cd: 2.5, pad: 6 },
    // swimming into a place gives a bubble this many seconds long, so no hunter is waiting at the door
    placeShield: 2.5,
    // Today's special at the market: one Pier food pays this much more today (the same for everyone)
    special: { extra: 0.5, foods: ['plankton', 'smallfish', 'squid', 'bigmullet', 'bigbunker'] },
    tasks: { active: 3, reward: { mullet: 12, sardine: 20, bunker: 35, roosterfish: 60, 'bottlenose-dolphin': 100 } },
    boostTier: [1, 2, 4, 8, 16],
    maxCoins: 1e12, // never overflow; coins clamp here
    // the world is 3.0 times the painting across, and its water was made three times deeper on 2026-12-28
    // (the water band of the same painting, stretched down). Plankton lives mostly in the upper water.
    plankton: { base: 220, perSecond: 8 }, // on-screen count and refill rate before Plankton Bloom
    birdFirstAfter: 35, // seconds before the first bird delivery
    giftSinkSeconds: 40 // an uncollected gift rests on the sand this long, then fades
  };

  // Animal size and handling in world pixels; per-animal movement personality.
  const MOVES = {
    darter: { size: 74, speed: 240, accel: 6.5, turn: 0.18, wave: 1.0 },
    cruiser: { size: 88, speed: 260, accel: 4.5, turn: 0.24, wave: 0.7 },
    sprinter: { size: 118, speed: 330, accel: 5.5, turn: 0.22, wave: 0.8 },
    leaper: { size: 165, speed: 320, accel: 4.8, turn: 0.28, wave: 0.55 },
    heavy: { size: 200, speed: 170, accel: 2.4, turn: 0.4, wave: 0.45 }
  };

  const ACHIEVEMENTS = [
    { id: 'first-gulp', name: 'First Gulp', hint: "Gulp your first food", test: s => s.life.food >= 1 },
    { id: 'first-trade', name: 'First Trade', hint: "Trade at Critter Cove", test: s => s.life.sales >= 1 },
    { id: 'big-appetite', name: 'Big Appetite', hint: "Buy Gulp Capacity", test: s => (s.up.capacity || 0) >= 1 },
    { id: 'plankton-party', name: 'Plankton Party', hint: "Gulp 50 plankton", test: s => (s.life.byFood.plankton || 0) >= 50 },
    { id: 'coin-collector', name: 'Coin Collector', hint: "Earn 1,000 Critter Coins", test: s => s.life.coins >= 1000 },
    { id: 'bird-buddy', name: 'Bird Buddy', hint: "Catch a bird's gift", test: s => s.life.gifts >= 1 },
    { id: 'automatic-adventurer', name: 'Automatic Adventurer', hint: "Buy Auto Gulp", test: s => (s.up.autogulp || 0) >= 1 },
    { id: 'got-away', name: 'Got Away!', hint: "Escape from a hunting fish", test: s => (s.life.escapes || 0) >= 1 },
    { id: 'big-catch', name: 'Big Catch', hint: "Catch an adult mullet or bunker", test: s => (s.life.byFood.bigfish || 0) + (s.life.byFood.bigmullet || 0) + (s.life.byFood.bigbunker || 0) >= 1 },
    { id: 'safety-in-numbers', name: 'Safety in Numbers', hint: "Hide from a hunter inside a sardine school", test: s => (s.life.hidSchool || 0) >= 1 },
    { id: 'pier-hideout', name: 'Pier Hideout', hint: "Hide from a hunter beside the pier post", test: s => (s.life.hidPosts || 0) >= 1 },
    { id: 'daily-chest', name: 'Treasure Hunter', hint: "Open the daily chest", test: s => (s.life.chests || 0) >= 1 },
    { id: 'task-helper', name: "Crab's Helper", hint: "Finish 5 Critter Cove tasks", test: s => (s.life.tasksDone || 0) >= 5 },
    { id: 'deep-diver', name: 'Deep Diver', hint: "Swim down to the Sandy Deep", test: s => (s.life.deepest || 0) >= 0.84 },
    { id: 'grouper-dodger', name: 'Grouper Champion', hint: "Beat the goliath grouper", test: s => ((s.life.bosses || {})['goliath-grouper'] || 0) >= 1 },
    { id: 'shark-dodger', name: 'Shark Champion', hint: "Beat the great white shark", test: s => ((s.life.bosses || {})['great-white-shark'] || 0) >= 1 },
    { id: 'sneak-attack', name: 'Sneaky Fin', hint: "Hit a boss's tail", test: s => (s.life.bossHits || 0) >= 1 },
    { id: 'explorer', name: 'Explorer', hint: "Swim to the Coral Reef and the Kelp Garden", test: s => ['reef', 'kelp'].every(id => (s.life.places || []).includes(id)) },
    { id: 'into-the-deep', name: 'Into the Deep', hint: "Swim through the little cave into the Deep Ocean", test: s => (s.life.places || []).includes('deep') },
    { id: 'deep-treasure', name: 'Treasure of the Deep', hint: "Open the Deep Treasure at the very bottom of the Deep Ocean", test: s => (s.life.deepChests || 0) >= 1 },
    { id: 'ring-racer', name: 'Ring Racer', hint: "Finish a Ring Race", test: s => (s.life.races || 0) >= 1 },
    { id: 'chest-finder', name: 'Chest Finder', hint: "Find a chest hidden in the Coral Reef or the Deep Ocean", test: s => (s.life.hidden || 0) >= 1 },
    { id: 'pier-pioneer', name: 'Pier Pioneer', hint: "Meet all five Pier animals", test: s => ECONOMY.pierOrder.every(id => s.found.includes(id)) },
    { id: 'ocean-cycle', name: 'Ocean Cycler', hint: "Start a new Ocean Cycle", test: s => (s.prestige || 0) >= 1 }
  ];

  // Ocean Cycles: the game's prestige (owner, 2026-12-29). Grow into the cycle's biggest animal and save up its
  // Critter Coins, and a new cycle can start: you begin again as a Mullet, with your coins left over, upgrades,
  // journal and badges kept, and food counts more (growth and coins). Each cycle's biggest animal, and any animal
  // that is new on that cycle, needs `food` times the growth, so it takes as long as ever while the animals you
  // already know come faster. The Bottlenose Dolphin is met from the second cycle on: you have to start a new
  // cycle to meet it. Only the Pier is built, so every cycle is played at the Pier; the Deep Ocean's animals
  // change with each cycle (DEEP_LIFE).
  const OCEAN_CYCLES = {
    animals: [['mullet', 'sardine', 'bunker', 'roosterfish'], ['mullet', 'sardine', 'bunker', 'roosterfish', 'bottlenose-dolphin']],
    food: [1, 1.5, 1.6, 1.75, 2],          // cycle 0, 1, 2, 3, and 4 on
    coins: [3000, 8000, 12000, 16000, 20000], // to start the next cycle (spent); after the list, +coinsAfter each time
    coinsAfter: 5000
  };

  // Each Pier animal's special ability: what it does in the game, and what the real animal does (owner,
  // 2026-12-29: "explain when you get the dolphin the ability and how they do that in the wild, do that for every
  // ability for every animal"). The game part is the game's idea; the wild part is from the source named.
  const ABILITIES = {
    mullet: { name: 'Mullet Leap', game: 'Press Jump (or the space bar) to leap clear out of the water.',
      wild: 'Mullet are famous for leaping out of the water. Scientists are not sure why: it may help them clear their gills and get more oxygen, or get away from hunters.',
      source: 'Florida Museum of Natural History, striped mullet' },
    sardine: { name: 'Call the School', game: 'Tap School (or press the space bar) and the sardines around you swim in and pack in close around you. For a few seconds no hunter can catch you, and a hunter after you loses you. Five sardine friends also swim with you and gulp plankton.',
      wild: 'Sardines live in schools. With so many fish flashing at once, a hunter has a hard time picking out just one. When hunters close in, a school can pack into a tight ball called a bait ball.',
      source: 'NOAA Southwest Fisheries Science Center (1979) and Wikipedia, bait ball' },
    bunker: { name: 'Filter Sweep', game: 'The faster you swim, the wider your mouth sweeps up plankton.',
      wild: 'Bunker (Atlantic menhaden) are filter feeders. Comb-like gill rakers strain tiny plankton out of the water as it flows through their mouths.',
      source: 'NOAA Fisheries, Atlantic menhaden' },
    roosterfish: { name: 'Comb Fin Dash', game: 'Tap Dash to raise your comb fin and burst forward.',
      wild: 'The comb on a roosterfish\'s back is seven long fin spines. It keeps the comb folded down and raises it when it is excited, and a raised comb may startle a predator.',
      source: 'FishBase and Wikipedia, roosterfish' },
    'bottlenose-dolphin': { name: 'Signature Whistle', game: 'Tap Whistle and dolphins from your pod swim in, circle the fish nearby and herd them to you.',
      wild: 'Bottlenose dolphins hunt as a team. Off Cedar Key, Florida, one dolphin drives the fish in a circle toward the others, who make a wall. In Florida Bay, one dolphin stirs up a ring of mud around the fish, and its pod waits to catch them as they leap out.',
      source: 'Gazda and others, Proceedings of the Royal Society B (2005); Wikipedia, mud ring feeding' }
  };

  const api = { HABITATS, OCEAN_CYCLES, ABILITIES, FOOD, UPGRADES, BOOSTS, TASKS, ZONES, PLACES, DEEP_LIFE, DEEP_SIZE, VISITOR_SIZE, CRAWLERS, ECONOMY, MOVES, ACHIEVEMENTS, BIGFISH, BOSS_ORDER, PIER_FISH, DEEP_FISH };
  root.GULP_CONFIG = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
