export const SHAPE_CATALOG={
  "white": {
    "unit": [
      "#"
    ]
  },
  "green": {
    "pair": [
      "##"
    ],
    "diagonal": [
      "#.",
      ".#"
    ]
  },
  "blue": {
    "rod": [
      "###"
    ],
    "angle": [
      "##",
      "#."
    ],
    "wing": [
      "#.#",
      ".#."
    ],
    "step": [
      "##.",
      "..#"
    ],
    "slash": [
      "#..",
      ".#.",
      "..#"
    ]
  },
  "purple": {
    "beam": [
      "####"
    ],
    "square": [
      "##",
      "##"
    ],
    "hook": [
      "#..",
      "###"
    ],
    "fork": [
      "###",
      ".#."
    ],
    "cross": [
      ".#.",
      "###",
      ".#."
    ],
    "crook": [
      "####",
      "...#"
    ],
    "arch": [
      "#..#",
      ".##."
    ],
    "crest": [
      "###",
      ".#.",
      ".#."
    ],
    "wave": [
      "##..",
      "..##"
    ],
    "stair": [
      "##.",
      ".##",
      "..#"
    ]
  },
  "gold": {
    "plate": [
      "###",
      "###"
    ],
    "sword": [
      ".#.",
      ".#.",
      "###",
      ".#.",
      ".#."
    ],
    "pendant": [
      "#.#",
      "#.#",
      ".#.",
      ".#."
    ],
    "helm": [
      "#.#",
      "###",
      "#.#"
    ],
    "comet": [
      "####",
      "...#",
      "...#"
    ],
    "rail": [
      "#####",
      "....#"
    ],
    "bolt": [
      "..##",
      ".##.",
      "##.."
    ],
    "key": [
      "##..",
      "####",
      "#..."
    ],
    "claw": [
      "#..#",
      "####",
      "...#"
    ],
    "crown": [
      "#.#.#",
      ".###."
    ],
    "fan": [
      ".###",
      "###.",
      ".#.."
    ],
    "chain": [
      "##...",
      "..#..",
      "...##",
      "....#"
    ]
  }
};
export const FIXED_SKILL_IDS={longarm:'rod',drain:'step',shield:'crest',focus:'wing','relic-lantern':'angle'};
// Only IDs are retained for migrating older saves.
export const OLD_SHAPES=new Set(["white-domino", "white-bar", "white-elbow", "green-square", "green-tee", "green-zig", "green-hook", "green-cross", "blue-block", "blue-fork", "blue-stair", "blue-guard", "blue-hook", "purple-bridge", "purple-claw", "purple-gate", "purple-step", "purple-river", "gold-e", "gold-titan", "gold-crown", "gold-star", "white-single", "green-four-bar", "green-hinge-bridge", "green-diagonal-hook", "green-vacuum", "blue-split-flag", "blue-stepped-spur", "blue-double-hinge", "blue-diagonal-chain", "blue-diagonal-blank", "blue-side-cross", "skill-fixed-lantern", "skill-fixed-focus", "skill-fixed-longarm", "skill-fixed-drain", "purple-offset-bridge", "purple-ring", "purple-diagonal-wings", "purple-open-claw", "skill-fixed-shield", "gold-s", "gold-diagonal-star", "gold-c", "gold-cuirass", "gold-bastion", "gold-sword", "gold-talons", "gold-pendant", "white-armor-extra", "green-armor-extra", "armor-blue-hook", "blue-armor-extra", "armor-purple-bridge", "purple-armor-extra", "armor-gold-e", "armor-gold-star", "gold-armor-extra", "armor-white-domino", "armor-white-elbow", "armor-white-bar", "white-notch", "armor-green-square", "armor-green-tee", "armor-green-hook", "armor-blue-block", "armor-blue-guard", "armor-blue-split-hook", "armor-purple-offset-bridge", "armor-purple-step", "armor-purple-claw", "armor-gold-crown", "armor-gold-diagonal-star", "green-diagonal-blank", "blue-split-hook", "white-weapon-extra", "green-weapon-extra", "blue-weapon-extra", "purple-weapon-extra", "gold-weapon-extra", "weapon-white-domino", "weapon-white-bar", "weapon-white-elbow", "weapon-green-hook", "weapon-green-zig", "weapon-green-cross", "weapon-blue-fork", "weapon-blue-hook", "weapon-blue-guard", "weapon-purple-gate", "weapon-purple-river", "weapon-purple-claw", "weapon-gold-titan", "weapon-gold-e", "weapon-gold-crown", "white-accessory-extra", "green-accessory-extra", "blue-accessory-extra", "purple-accessory-extra", "gold-accessory-extra", "accessory-white-domino", "accessory-white-elbow", "accessory-white-bar", "accessory-green-tee", "accessory-green-zig", "accessory-green-cross", "accessory-blue-stair", "accessory-blue-guard", "accessory-blue-hook", "accessory-purple-river", "accessory-purple-bridge", "accessory-purple-step", "accessory-gold-star", "accessory-gold-crown", "accessory-gold-e", "charm-empty-forge-fixed"]);
