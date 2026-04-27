/* ============================================================
   RANDOM EVENTS ENGINE
   ============================================================ */
const EVENTS = [
    {
        id        : 'dea_tipoff',
        weight    : 12,
        condition : s => s.investigation > 15 && !s.busted,
        portrait  : '🚔',
        tag       : 'DEA ALERT',
        title     : 'Tip Received',
        desc      : 'An informant gave your name to Hank Schrader. He\'s circling.',
        quote     : '"Minerals, Marie. I\'m just looking at minerals." — H. Schrader',
        choices   : s => [
            {
                label  : `Pay informant off (${fmtMoney(s.dirtyCash * 0.12)})`,
                color  : 'yellow',
                action : () => {
                    const bribe = s.dirtyCash * 0.12;
                    if (s.dirtyCash < bribe) { log('Not enough dirty cash.', 'red'); return; }
                    s.dirtyCash      -= bribe;
                    s.investigation   = Math.max(0, s.investigation - 18);
                    log('Informant paid off. Hank hits another dead end.', 'yellow');
                    render();
                },
            },
            {
                label  : 'Go dark (pause auto-cook 30s)',
                color  : 'gray',
                action : () => {
                    const saved = s.autoCook;
                    s.autoCook = 0;
                    log('Operation dark. No movement for 30 seconds.', 'gray');
                    setTimeout(() => {
                        s.autoCook = saved;
                        log('Back online.', 'green');
                    }, 30_000);
                },
            },
        ],
    },
    {
        id        : 'methylamine_heist',
        weight    : 5,
        condition : s => s.cleanCash > 10_000 && !s.busted,
        portrait  : '🧪',
        tag       : 'OPPORTUNITY',
        title     : 'Methylamine Hijack',
        desc      : 'A Madrigal shipment is sitting unguarded outside Albuquerque. One truck. Tonight only.',
        quote     : '"You know how much methylamine is in that barrel?" — Jesse',
        choices   : s => [
            {
                label  : `Fund the heist (${fmtMoney(12_000)})`,
                color  : 'yellow',
                action : () => {
                    if (s.cleanCash < 12_000) { log('Need clean cash for this.', 'red'); return; }
                    s.cleanCash  -= 12_000;
                    const gained  = s.labCap * 3;
                    s.product     = Math.min(s.labCap, s.product + gained);
                    s.heat        = Math.min(CFG.maxHeat, s.heat + 18);
                    log(`Methylamine secured. +${gained}u product. Heat rising.`, 'cyan');
                    render();
                },
            },
            {
                label  : 'Too risky — pass',
                color  : 'gray',
                action : () => log('You let it go. Jesse is disappointed.', 'gray'),
            },
        ],
    },
    {
        id        : 'jesse_screwup',
        weight    : 8,
        condition : s => s.product > 20 && !s.busted,
        portrait  : '😬',
        tag       : 'JESSE PINKMAN',
        title     : "Yeah, Science... Went Wrong",
        desc      : 'Jesse got distracted. A batch is compromised. You can salvage some or dump it all.',
        quote     : '"I\'m sorry, Mr. White. It just... happened." — J. Pinkman',
        choices   : s => [
            {
                label  : 'Salvage (keep 60%, lose 40%)',
                color  : 'yellow',
                action : () => {
                    const lost = Math.floor(s.product * 0.40);
                    s.product  = Math.floor(s.product * 0.60);
                    log(`Lost ${lost}u. Jesse feels terrible. You feel worse.`, 'red');
                    render();
                },
            },
            {
                label  : 'Dump everything (reset heat -15)',
                color  : 'gray',
                action : () => {
                    s.product  = 0;
                    s.heat     = Math.max(0, s.heat - 15);
                    log('Batch destroyed. Clean slate. Empty lab.', 'yellow');
                    render();
                },
            },
        ],
    },
    {
        id        : 'cartel_offer',
        weight    : 4,
        condition : s => s.totalEarned > 50_000 && !s.busted,
        portrait  : '🌵',
        tag       : 'CARTEL',
        title     : 'The Cartel Wants In',
        desc      : 'A man in a nice suit has a proposition. Expand south. The money is obscene. So is the risk.',
        quote     : '"We are done when I say we are done." — W.W.',
        choices   : s => [
            {
                label  : 'Accept — triple dirty cash',
                color  : 'red',
                action : () => {
                    s.dirtyCash      *= 3;
                    s.investigation   = Math.min(CFG.maxInvest, s.investigation + 30);
                    s.heat            = Math.min(CFG.maxHeat, s.heat + 25);
                    log('Cartel deal done. Money is obscene. So is the risk.', 'yellow');
                    bustCheck();
                    render();
                },
            },
            {
                label  : 'Decline — stay independent',
                color  : 'gray',
                action : () => log('"No. I\'m doing this my way." Good choice. Maybe.', 'cyan'),
            },
        ],
    },
];
