/* ============================================================
   MODAL ENGINE — One system, all popups
   Usage:
     Modal.show({ ...config })  → renders and shows
     Modal.close()              → hides, cleans up
   ============================================================ */
const Modal = (() => {
    // These IDs must exist in your HTML (see markup below)
    const IDs = {
        overlay  : 'modal-overlay',
        portrait : 'modal-portrait',
        tag      : 'modal-tag',
        title    : 'modal-title',
        desc     : 'modal-desc',
        quote    : 'modal-quote',
        choices  : 'modal-choices',
        warning  : 'modal-warning',
    };

    // Cache — querySelector once, reuse forever
    const el = {};
    function init() {
        Object.entries(IDs).forEach(([k, id]) => {
            el[k] = document.getElementById(id);
        });

        // Close on overlay background click
        el.overlay.addEventListener('click', e => {
            if (e.target === el.overlay) Modal.close();
        });

        // Close on Escape
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') Modal.close();
        });
    }

    /*
     * config shape:
     * {
     *   portrait : '🍗',
     *   tag      : 'CARTEL ASSET',        // small label above title
     *   title    : 'Gustavo Fring',
     *   desc     : 'Full description...',
     *   quote    : '"I hide in plain sight."',
     *   warning  : 'WARNING: 20% backfire chance',  // optional red text
     *   choices  : [
     *     { label: 'Sacrifice ($80,000)', color: 'red',  action: () => {} },
     *     { label: 'Walk away',           color: 'gray', action: () => {} },
     *   ]
     * }
     */
    function show(config) {
        el.portrait.textContent    = config.portrait || '❓';
        el.tag.textContent         = config.tag      || '';
        el.title.textContent       = config.title    || '';
        el.desc.textContent        = config.desc     || '';
        el.quote.textContent       = config.quote    || '';
        el.warning.textContent     = config.warning  || '';
        el.warning.style.display   = config.warning  ? 'block' : 'none';

        // Build choice buttons fresh each time
        el.choices.innerHTML = '';
        (config.choices || []).forEach(choice => {
            const btn = document.createElement('button');
            btn.className   = `retro-btn modal-choice modal-choice--${choice.color || 'yellow'}`;
            btn.textContent = choice.label;
            btn.addEventListener('click', () => {
                choice.action();
                Modal.close();
            });
            el.choices.appendChild(btn);
        });

        el.overlay.classList.remove('hidden');
        // Focus first button — keyboard accessible
        el.choices.querySelector('button')?.focus();
    }

    function close() {
        el.overlay.classList.add('hidden');
        el.choices.innerHTML = '';
    }

    return { init, show, close };
})();
