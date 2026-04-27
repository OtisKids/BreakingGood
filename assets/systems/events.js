/* ── Event Scheduler ───────────────────────────────────────── */
const EventEngine = (() => {
    let nextEventAt = 0;

    function scheduleNext() {
        // Next event in 45–90 seconds — unpredictable keeps you watching
        const delay = (45 + Math.random() * 45) * 1000;
        nextEventAt = now() + delay;
    }

    function tick() {
        if (STATE.busted)          return;
        if (now() < nextEventAt)   return;

        const eligible = EVENTS.filter(e => e.condition(STATE));
        if (!eligible.length) { scheduleNext(); return; }

        // Weighted pick
        const pool = eligible.flatMap(e => Array(e.weight).fill(e));
        const evt  = pool[Math.floor(Math.random() * pool.length)];

        // Build choices with current STATE baked in
        Modal.show({
            portrait : evt.portrait,
            tag      : evt.tag,
            title    : evt.title,
            desc     : evt.desc,
            quote    : evt.quote,
            choices  : evt.choices(STATE),
        });

        scheduleNext();
    }

    return { tick, scheduleNext };
})();
