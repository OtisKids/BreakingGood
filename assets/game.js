/**
 * OPERATION: BLUE ICE — Single-Page Dashboard Controller
 * No frameworks. No tabs. All heat.
 *
 * ARCHITECTURE NOTES:
 * - CFG       : immutable tuning constants
 * - FORMULAS  : recipe definitions
 * - UPGRADES  : purchasable items
 * - STATE     : single mutable game state object
 * - Save      : localStorage persistence layer
 * - Pure fns  : derived values (ppu, tier, mikeMod…)
 * - Actions   : cook, sell, launder, buy… — mutate STATE then render()
 * - render()  : reads STATE, writes DOM — never the other way around
 * - tick()    : called every CFG.tickRate ms by setInterval
 * - boot()    : entry point
 */

'use strict';

/* ============================================================
   UTILS
   ============================================================ */

/** @param {string} id @returns {HTMLElement|null} */
const $ = id => document.getElementById(id);

/** @param {string} sel @returns {HTMLElement[]} */
const $$ = sel => Array.from(document.querySelectorAll(sel));

/** Format a number as currency string */
const fmtMoney = n => '$' + Math.floor(n).toLocaleString();

/** Current timestamp in ms */
const now = () => Date.now();

/**
 * Safely escape a string for injection into innerHTML.
 * Always use this when rendering user-supplied or dynamic strings.
 */
function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = String(str);
    return d.innerHTML;
}

/**
 * Resolve a "sentinel -1 means ALL" amount pattern.
 * Used by sell(), launder() so data-amount="-1" means "use everything".
 * @param {number} requested - the requested amount (-1 = all)
 * @param {number} available - current available quantity
 * @returns {number}
 */
const resolveAmt = (requested, available) =>
    requested === -1 ? available : Math.min(requested, available);


/* ============================================================
   DOM ID REGISTRY
   Centralise every ID string so a typo is caught in ONE place.
   If you rename an element, fix it here — not across 50 strings.
   ============================================================ */
const DOM = {
    // Boot
    bootScreen:      'boot-screen',
    loginForm:       'login-form',
    aliasInput:      'alias-input',
    loginError:      'login-error',
    bootQuote:       'boot-quote',

    // Game container
    gameContainer:   'game-container',

    // Status bar
    statDirty:       'stat-dirty',
    statClean:       'stat-clean',
    statProduct:     'stat-product',
    statPurity:      'stat-purity',
    statDealers:     'stat-dealers',
    statHeat:        'stat-heat',
    statInvest:      'stat-invest',
    statPrice:       'stat-price',
    miniHeat:        'mini-heat',
    miniInvest:      'mini-invest',

    // Lab
    formulaBox:      'formula-box',
    cookBtn:         'cook-btn',       // we'll set this id in initUI
    cookHint:        'cook-hint',
    barLabCap:       'bar-lab-cap',
    barPurity:       'bar-purity',
    labUpgrades:     'lab-upgrades',

    // Empire
    empireTier:      'empire-tier',
    empireDealers:   'empire-dealers',
    empireUpgrades:  'empire-upgrades',
    btnLydia:        'btn-lydia',

    // Fixers
    launderRate:     'launder-rate',
    btnSaul:         'btn-saul',
    saulCooldown:    'saul-cooldown',
    fixerUpgrades:   'fixer-upgrades',

    // Log
    logBody:         'log-body',
    logClock:        'log-clock',

    // Legends
    legendsBody:     'legends-table-body',

    // Bust overlay
    bustOverlay:     'bust-overlay',
    bustQuote:       'bust-quote',
    bustName:        'bust-name',
    bustEarned:      'bust-earned',
    bustCooked:      'bust-cooked',
    btnNewIdentity:  'btn-new-identity',

    // Misc
    btnWipeSave:     'btn-wipe-save',
};


/* ============================================================
   CONFIG
   ============================================================ */
const CFG = Object.freeze({
    tickRate:    1000,   // ms between ticks
    maxHeat:     100,
    maxInvest:   100,
    saveVer:     3,
    basePrice:   14,
    labCapBase:  100,
    heatDecay:   0.35,   // heat lost per tick naturally
    saulCdMs:    60_000, // 60s Saul cooldown
    maxLogLines: 40,
    maxLegends:  20,
});


/* ============================================================
   FORMULAS
   purity    : % pure — cosmetic + priceMod driver
   priceMod  : multiplier on CFG.basePrice
   heat      : heat added per 10u cooked
   req       : upgrade IDs that must be owned to unlock
   ============================================================ */
const FORMULAS = Object.freeze({
    chili:  {
        name: 'Chili P',
        purity: 42,   priceMod: 0.6,  heat: 0.25,
        desc: '"It\'s my signature!"',
        req: [],
    },
    pseudo: {
        name: 'Pseudo Cook',
        purity: 74,   priceMod: 1.0,  heat: 0.45,
        desc: 'The classic back-of-the-RV batch.',
        req: [],
    },
    p2p: {
        name: 'P2P Synthesis',
        purity: 88,   priceMod: 1.6,  heat: 0.75,
        desc: '"Yeah, Mr. White! Yeah, science!"',
        req: ['p2p_chemistry'],
    },
    blue: {
        name: 'Blue Sky',
        purity: 96,   priceMod: 2.4,  heat: 1.0,
        desc: 'The one that knocks.',
        req: ['methylamine', 'better_equip'],
    },
    gale: {
        name: "Gale's 99.1%",
        purity: 99.1, priceMod: 3.5,  heat: 1.35,
        desc: '"This is... acceptable."',
        req: ['superlab', 'gale_notes'],
    },
});


/* ============================================================
   UPGRADES
   category must match the DOM wrapper prefix: lab / empire / fixer
   apply(state) : called once when purchased — mutates STATE
   ============================================================ */
const UPGRADES = Object.freeze([
    // ── LAB ───────────────────────────────────────────────────
    {
        id: 'better_equip',  category: 'lab',
        name: 'Better Glassware',
        desc: '+25 lab cap. "Apply yourself."',
        cost: 600,
        apply: s => { s.labCap += 25; },
    },
    {
        id: 'p2p_chemistry', category: 'lab',
        name: 'P2P Notes',
        desc: 'Unlocks P2P synthesis.',
        cost: 1_800,
        apply: () => {},
    },
    {
        id: 'methylamine',   category: 'lab',
        name: 'Methylamine Barrel',
        desc: 'Precursor for Blue Sky.',
        cost: 6_000,
        apply: () => {},
    },
    {
        id: 'superlab',      category: 'lab',
        name: 'Superlab Lease',
        desc: '+400 cap. "Vamonos."',
        cost: 28_000,
        apply: s => { s.labCap += 400; },
    },
    {
        id: 'gale_notes',    category: 'lab',
        name: "Gale's Notebook",
        desc: 'Theoretical purity cap raised.',
        cost: 45_000,
        apply: () => {},
    },
    {
        id: 'condenser',     category: 'lab',
        name: 'Reflux Condenser',
        desc: 'Auto-cook +5u/tick.',
        cost: 3_500,
        apply: s => { s.autoCook += 5; },
    },
    {
        id: 'jesse',         category: 'lab',
        name: 'Jesse Pinkman',
        desc: 'Auto-cook +10u/tick. "Science!"',
        cost: 8_000,
        apply: s => { s.autoCook += 10; },
    },
    {
        id: 'todd',          category: 'lab',
        name: 'Todd Alquist',
        desc: 'Auto-cook +25u/tick.',
        cost: 25_000,
        apply: s => { s.autoCook += 25; },
    },

    // ── EMPIRE ────────────────────────────────────────────────
    {
        id: 'badger',        category: 'empire',
        name: 'Recruit Badger',
        desc: '+1 dealer. "He\'s actually street."',
        cost: 400,
        apply: s => { s.dealers += 1; },
    },
    {
        id: 'skinny_pete',   category: 'empire',
        name: 'Recruit Skinny Pete',
        desc: '+1 dealer.',
        cost: 400,
        apply: s => { s.dealers += 1; },
    },
    {
        id: 'combo',         category: 'empire',
        name: "Combo's Corner",
        desc: '+3 dealers.',
        cost: 1_500,
        apply: s => { s.dealers += 3; },
    },
    {
        id: 'north_crew',    category: 'empire',
        name: 'North Valley Crew',
        desc: '+5 dealers.',
        cost: 4_000,
        apply: s => { s.dealers += 5; },
    },
    {
        id: 'pollos',        category: 'empire',
        name: 'Los Pollos Hermanos',
        desc: '+12 dealers. "A man provides."',
        cost: 18_000,
        apply: s => { s.dealers += 12; },
    },
    {
        id: 'madrigal',      category: 'empire',
        name: 'Madrigal Electromotive',
        desc: '+8 dealers. Industrial logistics.',
        cost: 32_000,
        apply: s => { s.dealers += 8; },
    },
    {
        id: 'cartel',        category: 'empire',
        name: 'Cartel Connect',
        desc: '+25 dealers. High-risk pipeline.',
        cost: 55_000,
        apply: s => { s.dealers += 25; },
    },
    {
        id: 'jack',          category: 'empire',
        name: "Jack's Gang",
        desc: '+50 dealers. Ultra-violent territory.',
        cost: 110_000,
        apply: s => { s.dealers += 50; },
    },
    {
        id: 'lydia',         category: 'empire',
        name: 'Lydia Rodarte-Quayle',
        desc: 'Czech export. +50% street price.',
        cost: 75_000,
        apply: () => {},
    },

    // ── FIXERS ────────────────────────────────────────────────
    {
        id: 'a1a',           category: 'fixer',
        name: 'A1A Car Wash',
        desc: 'Launder $5/tick. "Have an A1 day!"',
        cost: 3_500,
        apply: s => { s.autoLaunder += 5; },
    },
    {
        id: 'laser_tag',     category: 'fixer',
        name: "Danny's Laser Tag",
        desc: 'Launder $10/tick.',
        cost: 8_000,
        apply: s => { s.autoLaunder += 10; },
    },
    {
        id: 'car_wash',      category: 'fixer',
        name: 'Lavanderia Brillante',
        desc: 'Launder $20/tick. Industrial scale.',
        cost: 20_000,
        apply: s => { s.autoLaunder += 20; },
    },
    {
        id: 'saul',          category: 'fixer',
        name: 'Retain Saul Goodman',
        desc: 'Unlocks panic button. "Better Call Saul!"',
        cost: 25_000,
        apply: () => {},
    },
    {
        id: 'mike',          category: 'fixer',
        name: 'Mike Ehrmantraut',
        desc: '-30% investigation growth.',
        cost: 50_000,
        apply: () => {},
    },
]);

// Fast lookup map: upgrade id → upgrade object
// Built once so buy() doesn't scan the array every call
const UPGRADE_MAP = Object.freeze(
    UPGRADES.reduce((map, u) => { map[u.id] = u; return map; }, {})
);


/* ============================================================
   FLAVOR TEXT
   ============================================================ */
const BUST_QUOTES = Object.freeze([
    '"You got me." — Walter White',
    '"Tread lightly." — Walter White',
    '"I am the one who knocks!" — but they knocked back.',
    '"Say my name." — DEA Agent Schrader',
    '"No more half measures." — and yet, here we are.',
    '"Yeah, science!" — not this time.',
    '"I did it for me. I liked it." — confessions don\'t help now.',
    '"You\'re the smartest guy I ever met… too stupid to see."',
]);

const BOOT_QUOTES = Object.freeze([
    '"I am awake."',
    '"Let\'s cook."',
    '"Say my name."',
    '"I did it for me. I was good at it."',
    '"No more half measures, Walt."',
    '"Tread lightly."',
]);

const randFrom = arr => arr[Math.floor(Math.random() * arr.length)];


/* ============================================================
   STATE
   Single mutable object. render() reads it; actions mutate it.
   Never write to the DOM directly from actions — always go via render().
   ============================================================ */

/** @returns {GameState} */
function freshState() {
    return {
        playerName:     '',
        caseNo:         1000 + Math.floor(Math.random() * 9000),
        product:        0,
        dirtyCash:      0,
        cleanCash:      0,
        currentFormula: 'pseudo',
        heat:           0,
        investigation:  0,
        busted:         false,
        labCap:         CFG.labCapBase,
        autoCook:       0,
        dealers:        0,
        autoLaunder:    0,
        /** @type {Record<string,boolean>} */
        upgrades:       {},
        totalCooked:    0,
        totalEarned:    0,
        sessionStart:   now(),
        saulCdEnd:      0,
		morality:		0,
		raidDelayUsed: false,
		usedFallGuys:   {}, 
    };
}

let STATE = freshState();


/* ============================================================
   PERSISTENCE
   ============================================================ */
const Save = {
    key: 'bb_v3_save',
    leg: 'bb_v3_legends',

    put() {
        localStorage.setItem(this.key, JSON.stringify({ ...STATE, _v: CFG.saveVer }));
    },

    /**
     * Load save into STATE.
     * Returns true on success, false if missing/wrong version.
     * On failure STATE is untouched — no partial mutation.
     */
    get() {
        try {
            const raw = localStorage.getItem(this.key);
            if (!raw) return false;
            const saved = JSON.parse(raw);
            if (saved._v !== CFG.saveVer) return false;
            delete saved._v;
            // Full replace so STATE is never partially overwritten
            Object.assign(STATE, freshState(), saved);
            return true;
        } catch {
            return false;
        }
    },

    clear() {
        localStorage.removeItem(this.key);
    },

    /** Push current run onto the leaderboard */
    legend() {
        const list = this.list();
        list.push({
            name:   STATE.playerName,
            caseNo: STATE.caseNo,
            earned: Math.floor(STATE.totalEarned),
            cooked: Math.floor(STATE.totalCooked),
            date:   new Date().toLocaleDateString(),
        });
        list.sort((a, b) => b.earned - a.earned);
        if (list.length > CFG.maxLegends) list.length = CFG.maxLegends;
        localStorage.setItem(this.leg, JSON.stringify(list));
    },

    /** @returns {Array} */
    list() {
        try {
            return JSON.parse(localStorage.getItem(this.leg)) || [];
        } catch {
            return [];
        }
    },
};


/* ============================================================
   DERIVED VALUES  (pure functions — no side effects)
   ============================================================ */

/** Active formula object */
const activeFormula = () => FORMULAS[STATE.currentFormula];

/** True if all prerequisite upgrades are owned */
const isFormulaUnlocked = key =>
    FORMULAS[key].req.every(id => STATE.upgrades[id]);

/** Price per unit, accounting for Lydia bonus */
const pricePerUnit = () => {
    const base  = CFG.basePrice * activeFormula().priceMod;
    const lydia = STATE.upgrades.lydia ? 1.5 : 1.0;
    const hberg = getMoralityTier(STATE.morality).at >= 6 ? 1.15 : 1.0;  // ← ADD
    return base * lydia * hberg;
};


/** Investigation growth reduction from Mike */
const mikeReduction = () => (STATE.upgrades.mike ? 0.3 : 0);

/** Distribution tier label */
const distributionTier = () => {
    const d = STATE.dealers;
    if (d >= 50) return 'Cartel Territory';
    if (d >= 25) return 'Transnational';
    if (d >= 12) return 'Los Pollos Network';
    if (d >= 6)  return 'Regional Crew';
    if (d >= 2)  return 'Street Team';
    return 'Independent';
};


/* ============================================================
   ACTIONS  (mutate STATE, then call render)
   ============================================================ */

/**
 * Cook a batch of product manually.
 * @param {number} batch - units to attempt to cook
 */
function cook(batch) {
    if (STATE.busted) return;

    const space = STATE.labCap - STATE.product;
    if (space <= 0) {
        log('Lab at capacity. Move product first.', 'yellow');
        return;
    }

    const amt = Math.min(batch, space);
    const f   = activeFormula();

    STATE.product     += amt;
    STATE.totalCooked += amt;
    STATE.heat         = Math.min(CFG.maxHeat, STATE.heat + f.heat * (amt / 10));

    log(`Cooked ${amt}u of ${f.name}. Stock: ${Math.floor(STATE.product)}/${STATE.labCap}`, 'green');
    render();
}

/**
 * Sell product to the street.
 * @param {number} requested - units to sell, -1 = sell all
 */
function sell(requested) {
    if (STATE.busted) return;

    const qty = resolveAmt(requested, STATE.product);
    if (qty <= 0) { log('Nothing to sell.', 'yellow'); return; }

    const ppu     = pricePerUnit();
    const earned  = qty * ppu;
    const invGain = qty * 0.25 * (1 - mikeReduction());

    STATE.product      -= qty;
    STATE.dirtyCash    += earned;
    STATE.totalEarned  += earned;
    STATE.heat          = Math.min(CFG.maxHeat, STATE.heat + qty * 0.08);
    STATE.investigation = Math.min(CFG.maxInvest, STATE.investigation + invGain);

    log(`Sold ${qty}u @ ${fmtMoney(ppu)}/u = ${fmtMoney(earned)}`, 'cyan');

    // Check bust BEFORE render so busted state never renders
    if (bustCheck()) return;
    render();
}

/**
 * Lydia bulk export — sells all stock at 20% premium.
 */
function lydiaExport() {
    if (STATE.busted || !STATE.upgrades.lydia) return;
    if (STATE.product <= 0) { log('No product to export.', 'yellow'); return; }

    const qty    = STATE.product;
    const earned = qty * pricePerUnit() * 1.2;

    STATE.product       = 0;
    STATE.dirtyCash    += earned;
    STATE.totalEarned  += earned;
    STATE.heat          = Math.min(CFG.maxHeat, STATE.heat + 6);
    STATE.investigation = Math.min(
        CFG.maxInvest,
        STATE.investigation + 8 * (1 - mikeReduction())
    );

    log(`LYDIA EXPORT: ${qty}u → Czech Republic. ${fmtMoney(earned)} wired.`, 'yellow');

    if (bustCheck()) return;
    render();
}

/**
 * Launder dirty cash through a front.
 * 20% fee is the cost of doing business.
 * @param {number} requested - amount to launder, -1 = all
 */
function launder(requested) {
    if (STATE.busted) return;

    const qty = resolveAmt(requested, STATE.dirtyCash);
    if (qty <= 0) { log('Nothing to launder.', 'yellow'); return; }

    const fee   = qty * 0.20;
    const clean = qty - fee;

    STATE.dirtyCash -= qty;
    const cap = moralityCleanCap(STATE.morality);
	STATE.cleanCash = Math.min(STATE.cleanCash + clean, cap);


    log(`Washed ${fmtMoney(qty)} → ${fmtMoney(clean)} clean (fee ${fmtMoney(fee)})`, 'blue');
    render();
}

/**
 * Saul panic button — reduces investigation and heat instantly.
 * Has a cooldown defined by CFG.saulCdMs.
 */
function saulPanic() {
    if (STATE.busted || !STATE.upgrades.saul) return;
    if (now() < STATE.saulCdEnd) return;

    STATE.investigation = Math.max(0, STATE.investigation * 0.5);
    STATE.heat          = Math.max(0, STATE.heat - 25);
    STATE.saulCdEnd     = now() + CFG.saulCdMs;

    log('SAUL GOODMAN MAKES IT GO AWAY. Files misplaced. Witnesses recanted.', 'yellow');
    render();
}

/**
 * Purchase an upgrade by ID.
 * Prefers dirty cash first, then clean cash for the remainder.
 * @param {string} id
 */
function buy(id) {
    if (STATE.busted) return;

    const u = UPGRADE_MAP[id];
    if (!u || STATE.upgrades[id]) return;

    const wallet = STATE.dirtyCash + STATE.cleanCash;
    if (wallet < u.cost) {
        log(`Short on cash for ${u.name}.`, 'red');
        return;
    }

    // Pay from dirty first, then clean
    let due = u.cost;
    if (STATE.dirtyCash >= due) {
        STATE.dirtyCash -= due;
    } else {
        due             -= STATE.dirtyCash;
        STATE.dirtyCash  = 0;
        STATE.cleanCash -= due;
    }

    STATE.upgrades[id] = true;
    u.apply(STATE);

    log(`Acquired: ${u.name}`, 'yellow');
    render();
}

/**
 * Switch active formula.
 * @param {string} key - formula key from FORMULAS
 */
function setFormula(key) {
    if (STATE.busted || !FORMULAS[key]) return;
    if (STATE.currentFormula === key) return;
    if (!isFormulaUnlocked(key)) {
        log('Prerequisites missing.', 'red');
        return;
    }
    STATE.currentFormula = key;
    const f = FORMULAS[key];
    log(`Formula: ${f.name} — ${f.purity}% pure`, 'cyan');
    render();
}

/**
 * Check if investigation has hit 100. If so, trigger bust.
 * Returns true if busted so callers can bail early.
 * @returns {boolean}
 */
function bustCheck() {
    if (STATE.investigation >= CFG.maxInvest) {
		const tier = getMoralityTier(STATE.morality);
        if (tier.at >= 15 && !STATE.raidDelayUsed) {
            STATE.raidDelayUsed = true;
            STATE.investigation = 95;
            log('⚠ DEA raid delayed. You have 30 seconds.', 'red');
            render();
            return false;   // not busted yet
        }
        STATE.busted = true;
        Save.legend();
        Save.clear();
        stopLoop();
        showBust();
        return true;
    }
    return false;
}


/* ============================================================
   TICK  (called every CFG.tickRate ms)
   ============================================================ */
function tick() {
    if (STATE.busted) return;

    const f = activeFormula();
	const moralityTier = getMoralityTier(STATE.morality);
	const moralityIdx  = MORALITY_THRESHOLDS.findIndex(t => t.at === moralityTier.at);


    // ── Auto-cook ──────────────────────────────────────────────
    if (STATE.autoCook > 0) {
        const space = STATE.labCap - STATE.product;
        const amt   = Math.min(STATE.autoCook, space);
        if (amt > 0) {
            const cookBonus = moralityIdx >= 1 ? 1.05 : 1.0;
			STATE.product     += amt * cookBonus;
            STATE.totalCooked += amt;
            STATE.heat         = Math.min(CFG.maxHeat, STATE.heat + f.heat * (amt / 25));
        }
    }

    // ── Dealer sales ──────────────────────────────────────────
    if (STATE.dealers > 0 && STATE.product > 0) {
        const amt = Math.min(STATE.dealers * 2, STATE.product);
        if (amt > 0) {
            const earned  = amt * pricePerUnit();
            const invGain = amt * 0.12 * (1 - mikeReduction());

            STATE.product      -= amt;
            STATE.dirtyCash    += earned;
            STATE.totalEarned  += earned;
            STATE.heat          = Math.min(CFG.maxHeat, STATE.heat + amt * 0.04);
            STATE.investigation = Math.min(CFG.maxInvest, STATE.investigation + invGain);

            // Log only occasionally so the feed doesn't flood
            if (Math.random() < 0.04) {
                log(`Dealers moved ${amt}u. +${fmtMoney(earned)}`, 'gray');
            }
        }
    }

    // ── Auto-launder ──────────────────────────────────────────
    if (STATE.autoLaunder > 0 && STATE.dirtyCash > 0) {
        const amt   = Math.min(STATE.autoLaunder, STATE.dirtyCash);
        const clean = amt * 0.80; // same 20% fee as manual
        STATE.dirtyCash -= amt;
        const cap = moralityCleanCap(STATE.morality);
		STATE.cleanCash = Math.min(STATE.cleanCash + clean, cap);;
    }

    // ── Heat decay ────────────────────────────────────────────
    const investDecay = moralityIdx >= 3 ? 0.10 : 0;
	STATE.investigation = Math.max(0, STATE.investigation - investDecay);
	STATE.heat = Math.max(0, STATE.heat - CFG.heatDecay);

    // High heat slowly bleeds into investigation
    if (STATE.heat > 55) {
        STATE.investigation = Math.min(
            CFG.maxInvest,
            STATE.investigation + 0.12 * (1 - mikeReduction())
        );
    }

    // Bail before save/render if busted during this tick
    if (bustCheck()) return;

	EventEngine.tick();
	
    Save.put();
    render();
}



/* ============================================================
   RENDERER
   Reads STATE, writes DOM. Pure data flow: STATE → DOM.
   Separated into focused sub-functions for clarity.
   ============================================================ */

function render() {
    if (STATE.busted) return;

    renderStats();
    renderBars();
    renderFormulas();
    renderUpgradeColumns();
    renderSaulButton();
    renderLegends();
    renderCookHint();
    renderLydiaButton();
	renderMorality();
}

// ── render helpers ────────────────────────────────────────────
function renderMorality() {
    const tier = getMoralityTier(STATE.morality);
    setText('morality-title',   tier.title);
    setText('morality-bonus',   tier.bonus);
    setText('morality-penalty', tier.penalty);
    setText('morality-score',   `${STATE.morality} / 20`);
}

function renderStats() {
    setText(DOM.statDirty,   fmtMoney(STATE.dirtyCash));
    setText(DOM.statClean,   fmtMoney(STATE.cleanCash));
    setText(DOM.statProduct, `${Math.floor(STATE.product)} / ${STATE.labCap}u`);
    setText(DOM.statPurity,  `${activeFormula().purity}%`);
    setText(DOM.statDealers, String(STATE.dealers));
    setText(DOM.statHeat,    `${toPercent(STATE.heat, CFG.maxHeat)}%`);
    setText(DOM.statInvest,  `${toPercent(STATE.investigation, CFG.maxInvest)}%`);
    setText(DOM.statPrice,   fmtMoney(pricePerUnit()) + '/u');
    setText(DOM.empireTier,  distributionTier());
    setText(DOM.empireDealers, String(STATE.dealers));
    setText(DOM.launderRate, `${fmtMoney(STATE.autoLaunder)} / tick`);
}

function renderBars() {
    // Heat bar
    const hPct = toPercent(STATE.heat, CFG.maxHeat);
    setBarWidth(DOM.miniHeat, hPct);
    setAriaProgress(DOM.statHeat, hPct);  // parent card holds the progressbar role

    // Investigation bar
    const iPct = toPercent(STATE.investigation, CFG.maxInvest);
    setBarWidth(DOM.miniInvest, iPct);
    setAriaProgress(DOM.statInvest, iPct);

    // Lab capacity bar
    const lPct = toPercent(STATE.product, STATE.labCap);
    setBarWidth(DOM.barLabCap, lPct);

    // Purity bar
    setBarWidth(DOM.barPurity, activeFormula().purity);
}

function renderFormulas() {
    const box = $(DOM.formulaBox);
    if (!box) return;

    // Only rebuild if the formula set has changed (e.g. new unlock).
    // We track this with a data attribute to avoid unnecessary reflows.
    const unlockSig = Object.keys(STATE.upgrades).sort().join(',');
    if (box.dataset.sig === unlockSig && box.dataset.active === STATE.currentFormula) return;

    box.dataset.sig    = unlockSig;
    box.dataset.active = STATE.currentFormula;

    box.innerHTML = Object.entries(FORMULAS).map(([key, f]) => {
        const isActive = STATE.currentFormula === key;
        const canUse   = isFormulaUnlocked(key);
        return `<button
            class="formula-btn${isActive ? ' formula-btn--active' : ''}${!canUse ? ' formula-btn--locked' : ''}"
            data-formula="${key}"
            ${!canUse ? 'disabled aria-disabled="true"' : ''}
            aria-pressed="${isActive}"
            title="${escapeHtml(f.desc)}"
        >${escapeHtml(f.name)} <span class="formula-purity">${f.purity}%</span></button>`;
    }).join('');
}

/**
 * Render upgrade columns.
 * Uses a smarter diff: only updates individual buttons whose state changed,
 * rather than wiping and rebuilding the entire column every tick.
 * This preserves focus and avoids layout thrashing.
 */
function renderUpgradeColumns() {
    ['lab', 'empire', 'fixer'].forEach(cat => {
        const wrap = $(`${cat}-upgrades`);
        if (!wrap) return;

        const items  = UPGRADES.filter(u => u.category === cat);
        const wallet = STATE.dirtyCash + STATE.cleanCash;

        // First render: build from scratch
        if (!wrap.dataset.built) {
            wrap.innerHTML = items.map(u => upgradeButtonHTML(u, wallet)).join('');
            wrap.dataset.built = '1';
            return;
        }

        // Subsequent renders: patch only changed buttons
        items.forEach(u => {
            const btn = wrap.querySelector(`[data-buy="${u.id}"]`);
            if (!btn) return;

            const owned      = !!STATE.upgrades[u.id];
            const affordable = !owned && wallet >= u.cost;

            const wasOwned      = btn.classList.contains('upg-btn--owned');
            const wasAffordable = !btn.classList.contains('upg-btn--locked') && !wasOwned;

            // Skip if nothing changed
            if (owned === wasOwned && affordable === wasAffordable) return;

            // Patch classes and disabled state
            btn.classList.toggle('upg-btn--owned',  owned);
            btn.classList.toggle('upg-btn--locked',  !owned && !affordable);
            btn.disabled = owned;

            const costEl = btn.querySelector('.upg-btn__cost');
            if (costEl) costEl.textContent = owned ? 'OWNED' : fmtMoney(u.cost);
        });
    });
}

/** Build the full HTML string for one upgrade button */
function upgradeButtonHTML(u, wallet) {
    const owned      = !!STATE.upgrades[u.id];
    const affordable = !owned && wallet >= u.cost;
    const cls = owned ? 'upg-btn--owned' : (!affordable ? 'upg-btn--locked' : '');
    return `<button
        class="upg-btn ${cls}"
        data-buy="${escapeHtml(u.id)}"
        ${owned ? 'disabled' : ''}
        aria-label="${escapeHtml(u.name)}: ${owned ? 'owned' : fmtMoney(u.cost)}"
    >
        <span class="upg-btn__name">${escapeHtml(u.name)}</span>
        <span class="upg-btn__desc">${escapeHtml(u.desc)}</span>
        <span class="upg-btn__cost">${owned ? 'OWNED' : fmtMoney(u.cost)}</span>
    </button>`;
}

function renderSaulButton() {
    const btn      = $(DOM.btnSaul);
    const cooldown = $(DOM.saulCooldown);
    if (!btn) return;

    if (!STATE.upgrades.saul) {
        btn.disabled    = true;
        btn.textContent = '☎ BETTER CALL SAUL';
        if (cooldown) cooldown.textContent = 'Retain Saul Goodman first ($25,000)';
        return;
    }

    const remain = STATE.saulCdEnd - now();
    if (remain > 0) {
        btn.disabled    = true;
        btn.textContent = '☎ BETTER CALL SAUL';
        if (cooldown) cooldown.textContent = `Available in ${Math.ceil(remain / 1000)}s`;
    } else {
        btn.disabled    = false;
        btn.textContent = '☎ BETTER CALL SAUL';
        if (cooldown) cooldown.textContent = '';
    }
}

function renderCookHint() {
    const el = $(DOM.cookHint);
    if (el) el.textContent = `RV capacity: ${Math.floor(STATE.product)} / ${STATE.labCap}`;
}

function renderLydiaButton() {
    const btn = $(DOM.btnLydia);
    if (!btn) return;
    const show = !!STATE.upgrades.lydia;
    btn.style.display  = show ? '' : 'none';
    btn.setAttribute('aria-hidden', String(!show));
}

function renderLegends() {
    const tbody = $(DOM.legendsBody);
    if (!tbody) return;

    const rows = Save.list();
    if (rows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#666;">The board is clear. For now.</td></tr>`;
        return;
    }

    tbody.innerHTML = rows.map((L, i) => `
        <tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(L.name)}</td>
            <td style="text-align:right;">${fmtMoney(L.earned)}</td>
            <td style="text-align:right;">${Math.floor(L.cooked)}u</td>
        </tr>
    `).join('');
}


/* ============================================================
   RENDER MICRO-HELPERS
   ============================================================ */

/** Set element textContent safely */
function setText(id, txt) {
    const el = $(id);
    if (el) el.textContent = txt;
}

/** Set a fill bar's width as a percentage */
function setBarWidth(id, pct) {
    const el = $(id);
    if (el) el.style.width = `${Math.min(100, Math.max(0, pct))}%`;
}

/** Update aria-valuenow on a progressbar's parent container */
function setAriaProgress(id, value) {
    const el = $(id)?.closest('[role="progressbar"]');
    if (el) el.setAttribute('aria-valuenow', String(Math.round(value)));
}

/** Convert a raw value to a 0–100 percentage, rounded to 1dp */
const toPercent = (val, max) => +((val / max) * 100).toFixed(1);


/* ============================================================
   LOG
   ============================================================ */

/** @param {string} msg @param {'green'|'cyan'|'yellow'|'red'|'blue'|'gray'} color */
function log(msg, color = 'gray') {
    const box = $(DOM.logBody);
    if (!box) return;

    const line = document.createElement('div');
    line.className = `log-entry log-entry--${color}`;

    const t = new Date().toLocaleTimeString('en-US', {
        hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    line.textContent = `[${t}] ${msg}`;

    // prepend so newest entry is always at top
    box.prepend(line);

    // Trim old entries to avoid unbounded DOM growth
    while (box.children.length > CFG.maxLogLines) {
        box.lastElementChild.remove();
    }
}

/** Update the surveillance log clock (called every second by clockTick) */
function tickClock() {
    const el = $(DOM.logClock);
    if (el) {
        el.textContent = new Date().toLocaleTimeString('en-US', {
            hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
        });
    }
}


/* ============================================================
   BUST OVERLAY
   ============================================================ */
function showBust() {
    const ov = $(DOM.bustOverlay);
    if (!ov) return;

    ov.classList.remove('hidden');
    ov.removeAttribute('aria-hidden');

    setText(DOM.bustQuote,  randFrom(BUST_QUOTES));
    setText(DOM.bustName,   STATE.playerName || 'UNKNOWN SUBJECT');
    setText(DOM.bustEarned, fmtMoney(STATE.totalEarned));
    setText(DOM.bustCooked, `${Math.floor(STATE.totalCooked)}u`);

    // Move focus into the overlay for keyboard/screen-reader users
    const focusTarget = $(DOM.btnNewIdentity);
    if (focusTarget) focusTarget.focus();
}


/* ============================================================
   BOOT SCREEN
   ============================================================ */
function showBoot() {
    $(DOM.bootScreen)?.classList.remove('hidden');
    $(DOM.bootScreen)?.removeAttribute('aria-hidden');
    $(DOM.gameContainer)?.classList.add('hidden');
    $(DOM.gameContainer)?.setAttribute('aria-hidden', 'true');
    rotateQuote();
}

function showGame() {
    $(DOM.bootScreen)?.classList.add('hidden');
    $(DOM.bootScreen)?.setAttribute('aria-hidden', 'true');
    $(DOM.gameContainer)?.classList.remove('hidden');
    $(DOM.gameContainer)?.removeAttribute('aria-hidden');
}

function rotateQuote() {
    setText(DOM.bootQuote, randFrom(BOOT_QUOTES));
}


/* ============================================================
   EVENT WIRING
   All listeners in one place. Uses event delegation for dynamic
   elements (upgrades, formula buttons, sell/launder buttons).
   ============================================================ */
function initEvents() {

    // ── Login form ────────────────────────────────────────────
    const form = $(DOM.loginForm);
    if (form) {
        form.addEventListener('submit', e => {
            e.preventDefault();

            const input = $(DOM.aliasInput);
            const name  = input?.value.trim().slice(0, 20) ?? '';
            const errEl = $(DOM.loginError);

            if (!name) {
                if (errEl) errEl.textContent = 'You need a name. Even Heisenberg had one.';
                input?.focus();
                return;
            }

            if (errEl) errEl.textContent = '';
            STATE.playerName = name;

            showGame();
            log('Connection established. Server: Albuquerque.', 'green');
            log('"I am awake."', 'yellow');
            render();
            startLoop();
        });
    }

    // ── Dashboard: data-action delegation ────────────────────
    // All action buttons use data-action and optionally data-amount.
    // One listener handles the entire dashboard.
    const gameEl = $(DOM.gameContainer);
    if (gameEl) {
        gameEl.addEventListener('click', e => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;

            const action = btn.dataset.action;
            const amount = btn.dataset.amount !== undefined
                ? Number(btn.dataset.amount)
                : undefined;

            switch (action) {
                case 'cook':
                    // amount undefined means "fill to max"
                    cook(amount ?? (STATE.labCap - STATE.product));
                    break;
                case 'sell':
                    sell(amount ?? -1);
                    break;
                case 'launder':
                    launder(amount ?? -1);
                    break;
                case 'bulk-export':
                    lydiaExport();
                    break;
                default:
                    console.warn(`Unknown data-action: "${action}"`);
            }
        });

        // Upgrade button delegation (dynamic innerHTML)
        gameEl.addEventListener('click', e => {
            const btn = e.target.closest('[data-buy]');
            if (!btn) return;
            buy(btn.dataset.buy);
        });

        // Formula picker delegation
        gameEl.addEventListener('click', e => {
            const btn = e.target.closest('[data-formula]');
            if (!btn) return;
            setFormula(btn.dataset.formula);
        });
    }

    // ── Saul panic button ────────────────────────────────────
    on(DOM.btnSaul, 'click', saulPanic);

    // ── Bust overlay: new identity ────────────────────────────
    on(DOM.btnNewIdentity, 'click', () => {
        STATE = freshState();
        Save.clear();

        $(DOM.bustOverlay)?.classList.add('hidden');
        $(DOM.bustOverlay)?.setAttribute('aria-hidden', 'true');

        // Reset upgrade columns so they rebuild from scratch next render
        $$('[data-built]').forEach(el => delete el.dataset.built);

        showBoot();
    });

    // ── Wipe save ────────────────────────────────────────────
    on(DOM.btnWipeSave, 'click', () => {
        if (confirm('Burn the evidence? This destroys save AND legends permanently.')) {
            Save.clear();
            localStorage.removeItem(Save.leg);
            location.reload();
        }
    });

    // ── Keyboard shortcuts ────────────────────────────────────
    document.addEventListener('keydown', e => {
        // Only active during gameplay
        const bootVisible = !$(DOM.bootScreen)?.classList.contains('hidden');
        if (bootVisible || STATE.busted) return;

        // Don't fire if user is typing in an input
        if (e.target.matches('input, textarea')) return;

        switch (e.key.toLowerCase()) {
            case 'c': cook(10);                              break;
            case 'x': cook(STATE.labCap - STATE.product);   break;
            case 's': sell(10);                              break;
            case 'a': sell(-1);                              break;
            case 'l': launder(-1);                           break;
            case 'b': if (STATE.upgrades.saul) saulPanic();  break;
        }
    });
}

/** Convenience: add event listener by DOM registry key */
function on(domKey, evt, fn) {
    const el = $(domKey);
    if (el) el.addEventListener(evt, fn);
}


/* ============================================================
   LOOP
   ============================================================ */
let TICKER      = null;
let CLOCK_TICK  = null;

function startLoop() {
    stopLoop();
    TICKER     = setInterval(tick,      CFG.tickRate);
    CLOCK_TICK = setInterval(tickClock, 1000);
}

function stopLoop() {
    clearInterval(TICKER);
    clearInterval(CLOCK_TICK);
    TICKER     = null;
    CLOCK_TICK = null;
}


/* ============================================================
   BOOT
   Entry point — called once on page load.
   ============================================================ */
function boot() {
	Modal.init();           
    EventEngine.scheduleNext(); 
	
    initEvents();
    rotateQuote();

    const hasSave = Save.get();

    if (hasSave && STATE.playerName && !STATE.busted) {
        // Resume existing session
        showGame();
        log(`Session resumed: ${escapeHtml(STATE.playerName)} | Case #${STATE.caseNo}`, 'green');
        log('"Let\'s cook."', 'yellow');
        render();
        startLoop();
    } else {
        // Stale / busted / missing save — clean slate
        if (hasSave) Save.clear();
        STATE = freshState();
        showBoot();
    }
}

boot();
