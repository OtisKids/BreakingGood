/* ============================================================
   MORALITY ENGINE
   Every fall guy adds to STATE.morality (max 20).
   Higher morality = better DEA perks BUT clean cash cap shrinks.
   You're winning the game by losing your soul.
   The numbers make you feel it.
   ============================================================ */

const MORALITY_THRESHOLDS = [
    { at:  0, title: 'Mr. White',    bonus: 'None yet.',                    penalty: 'None yet.'              },
    { at:  3, title: 'Walter',       bonus: '+5% cook yield',               penalty: 'Family stops calling.'  },
    { at:  6, title: 'Heisenberg',   bonus: '+15% street price',            penalty: '-20% clean cash cap'    },
    { at: 10, title: 'The Cook',     bonus: '+10% investigation decay/tick',penalty: '-35% clean cash cap'    },
    { at: 15, title: 'The Danger',   bonus: 'DEA raids delayed +30s',       penalty: '-50% clean cash cap'    },
    { at: 20, title: 'I AM THE ONE WHO KNOCKS', bonus: 'All bonuses stack', penalty: 'Clean cash cap: $1'     },
];

function getMoralityTier(morality) {
    // Walk backwards — highest threshold that we've passed
    return [...MORALITY_THRESHOLDS]
        .reverse()
        .find(t => morality >= t.at);
}

function moralityCleanCap(morality) {
    const tier = getMoralityTier(morality);
    // Parse the penalty % out — or just use a lookup
    const penalties = [1, 1, 0.80, 0.65, 0.50, 0.01];
    const idx = MORALITY_THRESHOLDS.findIndex(t => t.at === tier.at);
    return 999_999_999 * penalties[idx]; // effectively no cap at idx 0
}
