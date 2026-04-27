/* ============================================================
   FALL GUY SYSTEM
   ============================================================ */

// Track per-session cooldowns separately from STATE
// (cooldowns reset on reload — intentional, not a bug)
const FallGuyCooldowns = {};

function canUseFallGuy(fg) {
    if (!fg.repeatable && STATE.usedFallGuys?.[fg.id]) return false;
    if (FallGuyCooldowns[fg.id] && now() < FallGuyCooldowns[fg.id]) return false;
    if (fg.req?.length && !fg.req.every(r => STATE.upgrades[r])) return false;
    return true;
}

function openFallGuyModal(fgId) {
    if (STATE.busted) return;

    const fg = FALL_GUYS.find(f => f.id === fgId);
    if (!fg) return;

    const cost    = Math.floor(fg.cost(STATE));
    const wallet  = STATE.dirtyCash + STATE.cleanCash;
    const canAfford = wallet >= cost;
    const available = canUseFallGuy(fg);
    const cdRemain  = FallGuyCooldowns[fg.id]
        ? Math.ceil((FallGuyCooldowns[fg.id] - now()) / 1000)
        : 0;

    // Build the warning string dynamically
    let warning = '';
    if (!available && !fg.repeatable && STATE.usedFallGuys?.[fg.id]) {
        warning = `${fg.name} has already been sacrificed.`;
    } else if (cdRemain > 0) {
        warning = `On cooldown — ${cdRemain}s remaining.`;
    } else if (!canAfford) {
        warning = `Insufficient funds. Need ${fmtMoney(cost)}.`;
    } else if (fg.backfire) {
        warning = `⚠ ${Math.round(fg.backfire * 100)}% chance this backfires catastrophically.`;
    }

    Modal.show({
        portrait : fg.portrait,
        tag      : fg.tier.toUpperCase(),
        title    : fg.name,
        desc     : fg.desc,
        quote    : fg.quote,
        warning,
        choices  : [
            {
                label  : available && canAfford
                    ? `Sacrifice — ${fmtMoney(cost)}`
                    : 'Unavailable',
                color  : 'red',
                action : () => {
                    if (!available || !canAfford) return;
                    executeFallGuy(fg, cost);
                },
            },
            {
                label  : 'Walk away',
                color  : 'gray',
                action : () => {}, // Modal.close handles it
            },
        ],
    });
}

function executeFallGuy(fg, cost) {
    // Deduct cost
    let due = cost;
    if (STATE.dirtyCash >= due) {
        STATE.dirtyCash -= due;
    } else {
        due -= STATE.dirtyCash;
        STATE.dirtyCash = 0;
        STATE.cleanCash -= due;
    }

    // Backfire check — Gus might flip it
    if (fg.backfire && Math.random() < fg.backfire) {
        log(`${fg.name} TURNED ON YOU. The DEA has everything.`, 'red');
        STATE.investigation = CFG.maxInvest;
        bustCheck();
        return;
    }

    // Apply effects
    STATE.investigation = Math.max(0, STATE.investigation - fg.invReduce);
    STATE.heat          = Math.min(CFG.maxHeat, STATE.heat + fg.heatAdd);
    STATE.morality = Math.min(20, STATE.morality + fg.morality);

    // Mark as used
    if (!fg.repeatable) {
        STATE.usedFallGuys[fg.id] = true;
    }

    // Set cooldown
    FallGuyCooldowns[fg.id] = now() + fg.cooldownMs;

    // Morality title change
    const tier = getMoralityTier(STATE.morality);
    log(`${fg.name} is taking the fall. Investigation -${fg.invReduce}%.`, 'yellow');
    log(`${fg.quote}`, 'quote');
    log(`You are now: ${tier.title}`, STATE.morality >= 15 ? 'red' : 'yellow');

    render();
}
