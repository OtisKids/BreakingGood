/* ============================================================
   FALL GUYS — Sacrificial Lambs
   Each has a cost tier, investigation reduction, heat penalty,
   a flavor quote, and a one-time use flag (can't sacrifice
   the same person twice — some moral limits apply).
   ============================================================ */
const FALL_GUYS = [
    {
        id       : 'small_dealer',
        name     : 'Random Street Dealer',
        portrait : '👤',
        tier     : 'disposable',
        desc     : 'Some nobody from the corner. Nobody will miss him.',
        quote    : '"I don\'t even know his last name." — W.W.',
        cost     : s => Math.max(2000, s.dirtyCash * 0.08),
        invReduce: 22,
        heatAdd  : 8,
        cooldownMs: 45_000,
        repeatable: true,   // nameless — can keep finding new ones
        morality  : 1,      // moral cost score (see below)
    },
    {
        id       : 'combo',
        name     : 'Combo',
        portrait : '🧢',
        tier     : 'crew',
        desc     : 'Skinny Pete\'s friend. Wrong place, wrong time. Again.',
        quote    : '"He was just standing there, yo." — Pinkman',
        cost     : s => 5000,
        invReduce: 30,
        heatAdd  : 10,
        cooldownMs: 90_000,
        repeatable: false,
        morality  : 2,
    },
    {
        id       : 'tuco',
        name     : 'Tuco Salamanca',
        portrait : '😤',
        tier     : 'cartel',
        desc     : 'Unhinged, violent, and currently holding your product. A liability.',
        quote    : '"TIGHT TIGHT TIGHT!" — last words',
        cost     : s => 15_000,
        invReduce: 45,
        heatAdd  : 20,   // Tuco's arrest is BIG news
        cooldownMs: 120_000,
        repeatable: false,
        morality  : 4,
        req      : [],   // always available if not used
    },
    {
        id       : 'hector',
        name     : 'Hector Salamanca',
        portrait : '🔔',
        tier     : 'cartel',
        desc     : 'He rang his bell at the DEA. Now it\'s your turn to use him.',
        quote    : '"Ding." — H. Salamanca',
        cost     : s => 25_000,
        invReduce: 55,
        heatAdd  : 15,
        cooldownMs: 180_000,
        repeatable: false,
        morality  : 5,
        req      : ['cartel'],  // needs cartel upgrade
    },
    {
        id       : 'gus',
        name     : 'Gustavo Fring',
        portrait : '🍗',
        tier     : 'kingpin',
        desc     : 'The most dangerous move you\'ll ever make. He might flip it back on you.',
        quote    : '"I hide in plain sight, same as you." — G. Fring',
        cost     : s => 80_000,
        invReduce: 75,
        heatAdd  : 5,    // Gus is so clean the heat barely spikes
        cooldownMs: 300_000,
        repeatable: false,
        morality  : 8,
        req      : ['pollos'],  // needs Los Pollos upgrade
        // Special: 20% chance Gus flips — triggers bust instead
        backfire : 0.20,
    },
];
