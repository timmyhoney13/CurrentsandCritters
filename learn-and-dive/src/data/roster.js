/* Learn and Dive (code name GULP) animal roster: the single source of truth for every Currents and Critters animal.
   53 animals from the card game (cards_vertical.txt + cards_lr.txt): 45 aquatic, 8 birds.
   The fun facts are NOT here: tools/build-roster.js copies them word for word from the
   game's Avatar Gallery into src/data/facts.js.

   The card game has no habitat field for any animal, so every `habitat`, `diet`, `move`,
   `feed` and `ability` below is a PROPOSAL from real biology, for the owner's review
   (ANIMAL_ROSTER.md lists them with the reasoning flags).

   kind:  playable  = becomes a playable animal
          scenery   = sessile (does not swim); appears in the habitat and the journal
          bird      = never playable; flies over as an environmental visitor, journal entry
   faces: which way the existing portrait faces (left | right | front)
   diet:  food ids from src/data/config.js (FOOD) */
window.GULP_ROSTER = [
  // ---------- Pier (prestige 0) ----------
  { id: 'mullet', name: 'Mullet', family: 'Baitfish', kind: 'playable', habitat: 'pier', faces: 'left', start: true,
    diet: ['algae', 'detritus', 'plankton'], move: 'darter', feed: 'Gulps the plankton drifting under the pier. Real mullet graze algae and seafloor bits too', ability: 'Mullet Leap: jumps clear of the surface (mullet really do leap)' },
  { id: 'sardine', name: 'Sardine', family: 'Baitfish', kind: 'playable', habitat: 'pier', faces: 'right',
    diet: ['plankton'], move: 'darter', feed: 'Schools: buddies swim with you and eat too', ability: 'School Up: a small school follows and collects plankton' },
  { id: 'bunker', name: 'Bunker', family: 'Baitfish', kind: 'playable', habitat: 'pier', faces: 'right',
    diet: ['plankton'], move: 'cruiser', feed: 'Filter feeds: the faster it swims straight, the wider it gulps', ability: 'Filter Sweep' },
  { id: 'roosterfish', name: 'Roosterfish', family: 'Game Fish', kind: 'playable', habitat: 'pier', faces: 'left',
    diet: ['smallfish', 'bigmullet'], move: 'sprinter', feed: 'Herds sardines against the pilings, and catches adult mullet', ability: 'Comb Fin Dash: raises its comb fin and bursts forward' },
  { id: 'bottlenose-dolphin', name: 'Bottlenose Dolphin', family: 'Mammal', kind: 'playable', habitat: 'pier', faces: 'left',
    diet: ['squid', 'bigmullet', 'bigbunker'], move: 'leaper', feed: 'Finds adult mullet, adult bunker and squid with echolocation clicks, and herds them with its pod', ability: 'Signature Whistle: calls the pod, which herds fish toward you (dolphins really do hunt together)' },

  // ---------- Tide Pool (prestige 1) ----------
  { id: 'hermit-crab', name: 'Hermit Crab', family: 'Crustacean', kind: 'playable', habitat: 'tidepool', faces: 'left',
    diet: ['detritus', 'algae'], move: 'walker', feed: 'Scavenges leftovers on the rocks', ability: 'Shell Swap: trades up to a bigger shell (bigger capacity)' },
  { id: 'sea-star', name: 'Common Sea Star', family: 'Invertebrate', kind: 'playable', habitat: 'tidepool', faces: 'front',
    diet: ['clams'], move: 'creeper', feed: 'Pries open clams and mussels with its tube feet', ability: 'Regrow: a lost arm grows back' },
  { id: 'common-octopus', name: 'Common Octopus', family: 'Cephalopod', kind: 'playable', habitat: 'tidepool', faces: 'right',
    diet: ['crabs', 'clams'], move: 'jetter', feed: 'Reaches into cracks with clever arms', ability: 'Camouflage: blends into the rocks' },
  { id: 'mantis-shrimp', name: 'Mantis Shrimp', family: 'Crustacean', kind: 'playable', habitat: 'tidepool', faces: 'left',
    diet: ['snails', 'crabs'], move: 'darter', feed: 'Smashes shells open', ability: 'Super Punch' },
  { id: 'sea-anemone', name: 'Red Beaded Anemone', family: 'Invertebrate', kind: 'scenery', habitat: 'tidepool', faces: 'front',
    diet: ['plankton'], move: 'none', feed: 'Catches drifting food with its tentacles', ability: '' },

  // ---------- Mangrove (prestige 2): the nursery, so these join as young animals ----------
  { id: 'tarpon', name: 'Tarpon', family: 'Game Fish', kind: 'playable', habitat: 'mangrove', faces: 'right',
    diet: ['smallfish', 'shrimp'], move: 'cruiser', feed: 'Gulps small fish and shrimp', ability: 'Air Gulp: rolls at the surface for a breath, then speeds up' },
  { id: 'spiny-lobster', name: 'Spiny Lobster', family: 'Crustacean', kind: 'playable', habitat: 'mangrove', faces: 'left',
    diet: ['snails', 'clams', 'detritus'], move: 'walker', feed: 'Forages among the roots at night', ability: 'Lobster March: a single-file line of lobsters follows you' },
  { id: 'barracuda', name: 'Barracuda', family: 'Game Fish', kind: 'playable', habitat: 'mangrove', faces: 'left',
    diet: ['smallfish'], move: 'sprinter', feed: 'Waits still, then darts', ability: 'Ambush Burst' },
  { id: 'goliath-grouper', name: 'Goliath Grouper', family: 'Game Fish', kind: 'playable', habitat: 'mangrove', faces: 'left',
    diet: ['crabs', 'shrimp', 'smallfish'], move: 'heavy', feed: 'Big suction gulp', ability: 'Boom: a booming sound that shakes hidden crabs loose' },

  // ---------- Kelp Forest (prestige 3) ----------
  { id: 'bonito', name: 'Bonito', family: 'Baitfish', kind: 'playable', habitat: 'kelp', faces: 'left',
    diet: ['smallfish', 'squid'], move: 'sprinter', feed: 'Chases anchovy schools through the kelp', ability: 'Current Rider' },
  { id: 'lobster', name: 'Lobster', family: 'Crustacean', kind: 'playable', habitat: 'kelp', faces: 'left',
    diet: ['crabs', 'clams', 'urchins'], move: 'walker', feed: 'Crusher claw cracks shells', ability: 'Crusher Claw' },
  { id: 'sea-urchin', name: 'Sea Urchin', family: 'Invertebrate', kind: 'playable', habitat: 'kelp', faces: 'front',
    diet: ['kelp', 'algae'], move: 'creeper', feed: 'Grazes kelp with five little teeth', ability: 'Shell Hat: carries shells for protection' },
  { id: 'great-white-shark', name: 'Great White Shark', family: 'Crosscurrent', kind: 'playable', habitat: 'kelp', faces: 'left',
    diet: ['bigfish'], move: 'heavy', feed: 'Senses prey with snout pores (shown as gentle glows, never an attack)', ability: 'Electric Sense: hidden food glows' },

  // ---------- Coral Reef (prestige 4) ----------
  { id: 'clownfish', name: 'Clownfish', family: 'Crosscurrent', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['plankton', 'algae'], move: 'hoverer', feed: 'Darts out from its anemone home', ability: 'Anemone Home: a safe base that doubles as a mini shop' },
  { id: 'blue-tang', name: 'Blue Tang', family: 'Crosscurrent', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['algae'], move: 'darter', feed: 'Grazes algae off the coral', ability: 'Color Shift' },
  { id: 'reef-triggerfish', name: 'Reef Triggerfish', family: 'Crosscurrent', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['algae', 'urchins', 'crabs'], move: 'hoverer', feed: 'Blows jets of water to uncover buried food', ability: 'Trigger Lock: wedges into coral to rest' },
  { id: 'cleaner-wrasse', name: 'Cleaner Wrasse', family: 'Crosscurrent', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['parasites'], move: 'darter', feed: 'Runs a cleaning station: big fish come to be cleaned', ability: 'Cleaning Dance' },
  { id: 'mandarin-goby', name: 'Mandarin Goby', family: 'Crosscurrent', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['copepods'], move: 'hoverer', feed: 'Picks tiny copepods off the rubble', ability: 'Bright Colors' },
  { id: 'sea-cucumber', name: "Johnson's Sea Cucumber", family: 'Invertebrate', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['detritus'], move: 'creeper', feed: 'Vacuums the sand', ability: 'Floor Vacuum' },
  { id: 'bobtail-squid', name: 'Bobtail Squid', family: 'Cephalopod', kind: 'playable', habitat: 'reef', faces: 'right',
    diet: ['shrimp'], move: 'jetter', feed: 'Hunts at night', ability: 'Night Glow' },
  { id: 'cuttlefish', name: 'Cuttlefish', family: 'Cephalopod', kind: 'playable', habitat: 'reef', faces: 'right',
    diet: ['shrimp', 'crabs'], move: 'jetter', feed: 'Sneaks up while camouflaged', ability: 'Color Change' },
  { id: 'spinner-dolphin', name: 'Spinner Dolphin', family: 'Mammal', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['smallfish', 'squid'], move: 'leaper', feed: 'Feeds at night, rests in calm bays by day', ability: 'Spin Leap' },
  { id: 'manta-ray', name: 'Manta Ray', family: 'Crosscurrent', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['plankton'], move: 'glider', feed: 'Filter feeds with barrel rolls through plankton clouds', ability: 'Barrel Roll' },
  { id: 'loggerhead-sea-turtle', name: 'Loggerhead Sea Turtle', family: 'Crosscurrent', kind: 'playable', habitat: 'reef', faces: 'left',
    diet: ['crabs', 'jellies', 'clams'], move: 'flipper', feed: 'Crunches crabs and shellfish with strong jaws', ability: 'Magnetic Compass: always knows the way to the Cove' },
  { id: 'whale-shark', name: 'Whale Shark', family: 'Crosscurrent', kind: 'playable', habitat: 'reef', faces: 'right',
    diet: ['plankton', 'krill'], move: 'heavy', feed: 'Giant filter mouth', ability: 'Mega Filter' },
  { id: 'staghorn-coral', name: 'Staghorn Coral', family: 'Coral', kind: 'scenery', habitat: 'reef', faces: 'front', diet: ['plankton'], move: 'none', feed: '', ability: '' },
  { id: 'elkhorn-coral', name: 'Elkhorn Coral', family: 'Coral', kind: 'scenery', habitat: 'reef', faces: 'front', diet: ['plankton'], move: 'none', feed: '', ability: '' },
  { id: 'grooved-brain-coral', name: 'Grooved Brain Coral', family: 'Coral', kind: 'scenery', habitat: 'reef', faces: 'front', diet: ['plankton'], move: 'none', feed: '', ability: '' },
  { id: 'sea-sponge', name: 'Orange Tube Sponge', family: 'Invertebrate', kind: 'scenery', habitat: 'reef', faces: 'front', diet: ['plankton'], move: 'none', feed: 'Filters water through its body', ability: '' },

  // ---------- Artificial Reef (prestige 5): offshore structures that gather open-ocean fish ----------
  { id: 'mahi-mahi', name: 'Mahi Mahi', family: 'Game Fish', kind: 'playable', habitat: 'artreef', faces: 'left',
    diet: ['smallfish', 'squid'], move: 'sprinter', feed: 'Gathers under floating structures to hunt', ability: 'Growth Spurt' },
  { id: 'yellowfin-tuna', name: 'Yellowfin Tuna', family: 'Game Fish', kind: 'playable', habitat: 'artreef', faces: 'left',
    diet: ['smallfish', 'squid', 'shrimp'], move: 'cruiser', feed: 'Hunts in fast schools', ability: 'Turbo Heart' },
  { id: 'blue-marlin', name: 'Blue Marlin', family: 'Game Fish', kind: 'playable', habitat: 'artreef', faces: 'right',
    diet: ['smallfish', 'squid'], move: 'sprinter', feed: 'Bill swipe scatters a school, then it gulps', ability: 'Bill Swipe' },
  { id: 'sailfish', name: 'Sailfish', family: 'Game Fish', kind: 'playable', habitat: 'artreef', faces: 'left',
    diet: ['smallfish', 'squid'], move: 'sprinter', feed: 'Raises its sail to herd a school', ability: 'Sail Up: fastest fish in the game' },
  { id: 'flying-fish', name: 'Flying Fish', family: 'Baitfish', kind: 'playable', habitat: 'artreef', faces: 'left',
    diet: ['plankton', 'copepods'], move: 'glider', feed: 'Eats tiny plankton near the surface', ability: 'Glide: flies over the waves' },

  // ---------- Arctic Ocean (prestige 6) ----------
  { id: 'narwhal', name: 'Narwhal', family: 'Mammal', kind: 'playable', habitat: 'arctic', faces: 'left',
    diet: ['smallfish', 'squid', 'shrimp'], move: 'cruiser', feed: 'Dives deep under the ice for Arctic cod', ability: 'Ice Diver' },
  { id: 'king-crab', name: 'King Crab', family: 'Crustacean', kind: 'playable', habitat: 'arctic', faces: 'left',
    diet: ['clams', 'urchins', 'detritus'], move: 'walker', feed: 'Big right claw crushes, small left claw tears', ability: 'Crusher Claw' },
  { id: 'king-salmon', name: 'King Salmon', family: 'Game Fish', kind: 'playable', habitat: 'arctic', faces: 'right',
    diet: ['smallfish', 'krill', 'squid'], move: 'cruiser', feed: 'Feeds on herring and krill', ability: 'Current Rider: swims against strong currents' },

  // ---------- Deep Ocean (prestige 7) ----------
  { id: 'giant-squid', name: 'Giant Squid', family: 'Cephalopod', kind: 'playable', habitat: 'deep', faces: 'front',
    diet: ['bigfish', 'squid'], move: 'jetter', feed: 'Spots glowing food with its huge eyes', ability: 'Big Eyes: see glowing food farther away' },
  { id: 'big-eye-tuna', name: 'Bigeye Tuna', family: 'Crosscurrent', kind: 'playable', habitat: 'deep', faces: 'left',
    diet: ['smallfish', 'squid', 'shrimp'], move: 'cruiser', feed: 'Dives deep, keeping its eyes and brain warm', ability: 'Warm Eyes: no slowdown in cold deep water' },
  { id: 'deep-sea-coral', name: 'Deep Sea Coral', family: 'Coral', kind: 'scenery', habitat: 'deep', faces: 'front', diet: ['detritus'], move: 'none', feed: 'Catches drifting food bits', ability: '' },

  // ---------- Birds: never playable ----------
  { id: 'california-gull', name: 'California Gull', family: 'Bird', kind: 'bird', habitat: 'pier', faces: 'right', diet: [], move: 'flyer', feed: '', ability: 'Gift delivery' },
  { id: 'peruvian-pelican', name: 'Peruvian Pelican', family: 'Bird', kind: 'bird', habitat: 'pier', faces: 'right', diet: [], move: 'flyer', feed: '', ability: 'Gift delivery' },
  { id: 'osprey', name: 'Osprey', family: 'Bird', kind: 'bird', habitat: 'mangrove', faces: 'front', diet: [], move: 'flyer', feed: '', ability: 'Gift delivery' },
  { id: 'magnificent-frigatebird', name: 'Magnificent Frigatebird', family: 'Bird', kind: 'bird', habitat: 'reef', faces: 'front', diet: [], move: 'flyer', feed: '', ability: 'Gift delivery' },
  { id: 'great-albatross', name: 'Great Albatross', family: 'Bird', kind: 'bird', habitat: 'artreef', faces: 'front', diet: [], move: 'flyer', feed: '', ability: 'Gift delivery' },
  { id: 'horned-puffin', name: 'Horned Puffin', family: 'Bird', kind: 'bird', habitat: 'arctic', faces: 'left', diet: [], move: 'flyer', feed: '', ability: 'Gift delivery' },
  { id: 'razorbill-auk', name: 'Razorbill Auk', family: 'Bird', kind: 'bird', habitat: 'arctic', faces: 'front', diet: [], move: 'flyer', feed: '', ability: 'Gift delivery' },
  // Emperor penguins live only around Antarctica: never placed in the Arctic. Journal only.
  { id: 'emperor-penguin', name: 'Emperor Penguin', family: 'Bird', kind: 'bird', habitat: null, faces: 'left', diet: [], move: 'flyer', feed: '', ability: 'Journal only (Antarctic)' }
];
