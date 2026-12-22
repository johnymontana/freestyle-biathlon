// The wildlife and forest guides' two lines per stop (#296). `game` says where the game places
// the species, from the rules in src/freestyle.js, src/crags.js, src/wildlife.js and
// src/botany.js (see src/carto/ranges.js). `park` says where it lives in the real park and when,
// shortened from the National Park Service page in `source`; docs/cartography/places.md lists
// each line with its page. Text needs a maintainer read (#296).
export const NOTE_SOURCES = Object.freeze({
  mammals: 'https://www.nps.gov/glac/learn/nature/mammals.htm',
  winter: 'https://www.nps.gov/glac/learn/education/winter-wanderings.htm',
  birds: 'https://www.nps.gov/glac/learn/nature/birds.htm',
  wolf: 'https://www.nps.gov/articles/life-of-a-wolf.htm',
  deer: 'https://www.nps.gov/thro/learn/nature/white-tailed-deer.htm',
  moose: 'https://www.nps.gov/voya/learn/nature/moose.htm',
  zones: 'https://www.nps.gov/glac/learn/education/life_zones.htm',
  trees: 'https://www.nps.gov/glac/learn/nature/treesandshrubs.htm',
})

const note = (game, park, ...sources) => Object.freeze({ game, park, sources })

export const ANIMAL_NOTES = Object.freeze({
  'Mountain goat': note(
    'Climbs a cliff beside the course, where rock, height and a steep side score highest.',
    'Lives in the cliffs at high elevation all year; in winter goats move to south- and southwest-facing slopes, where the sun melts snow sooner.',
    'mammals',
    'winter',
  ),
  'Gray wolf': note(
    'Crosses in forest most often, then on open valley ground; least in the alpine.',
    'A pack is a family that usually keeps to one territory and may travel 30 miles (48 km) in a day.',
    'wolf',
  ),
  'Mountain lion': note(
    'Crosses in forest most often; seldom in the alpine.',
    'Found in most habitats but prefers wooded areas, in stable numbers throughout Glacier.',
    'mammals',
  ),
  'Canada lynx': note(
    'Crosses in forest most often; seldom in the alpine.',
    'Prefers the shelter of dense forest and hunts at higher elevations.',
    'mammals',
  ),
  Wolverine: note(
    'Crosses anywhere, most often in the alpine above 1,950 m.',
    'Prefers subalpine fir forest in remote wilderness with ample spring snow; more than 50 have been documented in Glacier.',
    'mammals',
  ),
  Elk: note(
    'Crosses below 1,700 m most often; seldom in the alpine.',
    'Ranges in forest and forest edge, summers high and moves to lower refuges in the fall.',
    'mammals',
  ),
  'Bald eagle': note(
    'One flyby a run: over the start on about 3 runs in 4 where the course starts below 1,900 m, else over the second range.',
    'Nests in the park; uncommon on both sides of the Divide in every season.',
    'birds',
  ),
  'Golden eagle': note(
    'One flyby a run: over the start on about 3 runs in 4 where the course starts above 1,900 m, else over the second range.',
    'Nests in the park, in mountainous areas above treeline; rare in every season.',
    'birds',
  ),
  'White-tailed deer': note(
    'Crosses anywhere below the alpine; seldom on open ground above 1,950 m.',
    'Forest, river bottoms and brushy ravines give shelter; in deep snow deer yard up on trails they pack down.',
    'deer',
    'winter',
  ),
  'Bighorn sheep': note(
    'Crosses on open ground above 1,950 m most often; seldom in forest.',
    'Alpine meadows and grassy mountain slopes; one of the few species that can winter at high elevation.',
    'mammals',
  ),
  Moose: note(
    'Crosses in forest most often, then on open ground; almost never in the alpine.',
    'The boreal forest is traditionally home for moose; the rut runs from mid-September through October.',
    'moose',
  ),
})

// By tree form (src/botany.js).
export const TREE_NOTES = Object.freeze({
  cedar: note(
    'Grows only west of the Divide, in the montane forest, most where sheltered.',
    "Cedar-hemlock forests grow in the park's southwest, at the eastern edge of their range.",
    'trees',
  ),
  lodgepole: note(
    'The commonest montane tree on both sides of the Divide, with a few low subalpine stands.',
    'Lodgepole pine and western larch grow in the montane zone.',
    'zones',
  ),
  larch: note(
    'Grows only west of the Divide, among montane lodgepole pine.',
    'Lodgepole pine and western larch grow in the montane zone.',
    'zones',
  ),
  spruce: note(
    'Subalpine forest, more often than fir on lower and exposed ground.',
    'The lower subalpine is a dense forest of spruce and fir.',
    'zones',
  ),
  fir: note(
    'Subalpine forest, more often than spruce in shelter and higher up.',
    'The lower subalpine is a dense forest of spruce and fir.',
    'zones',
  ),
  whitebark: note(
    'The treeline belt, where the alpine begins.',
    'Whitebark pine grows near timberline.',
    'zones',
    'trees',
  ),
  krummholz: note(
    'Above the belt, where trees stay low and wind-shaped.',
    'Stunted, twisted krummholz grows above 6,000 feet (1,830 m).',
    'trees',
  ),
})
