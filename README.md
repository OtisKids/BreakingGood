# 🧪 Breaking GOOD

> *"Say my name."*

A browser-based incremental clicker game set in the Breaking Bad universe. Cook product, launder cash, manage heat, and stay one step ahead of the DEA — all from your browser, no install required.

---

## 🎮 Play

👉 **[Play Now]([https://breaking-good.netlify.app/])**


---

## 🕹️ Gameplay

- **Cook** blue meth and build your empire
- **Sell** through dealers and launder your dirty cash
- **Manage Heat** — let it climb too high and the DEA closes in
- **Buy Upgrades** to unlock better formulas, higher lab capacity, and automation
- **Use Fall Guys** to reduce heat — Saul, Tuco, Hector, Gus and more
- **Random Events** keep you on your toes (DEA tip-offs, cartel offers, Jesse screwups...)
- **Morality System** — every choice has a cost

---

## 📁 Project Structure

```
/
├── index.html               # Entry point
├── style.css               # All styling
└── assets/
    ├── game.js             # Core game loop, state, rendering
    ├── data/
    │   ├── fallGuys.js     # Fall guy definitions
    │   └── events.js       # Random event definitions
    └── systems/
        ├── modal.js        # Modal UI system
        ├── morality.js     # Morality tracking
        ├── fallGuy.js      # Fall guy logic
        └── events.js       # Event trigger logic
```

---


## 🛠️ Local Development

No build tools needed:

```bash
git clone https://github.com/OtisKids/BreakingGood.git
cd BreakingGood
# Just open index.html in your browser
# Or use a local server to avoid CORS issues with JS modules:
npx serve .
```

---

## ⚗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Structure | HTML5 |
| Styling | CSS3 |
| Logic | Vanilla JavaScript (ES6+) |
| Persistence | localStorage |
| Hosting | GitHub Pages / Netlify |

---

## 🙏 Disclaimer

This is a fan-made project created for entertainment purposes only.  
Breaking Bad is property of AMC / Sony Pictures Television.  
No copyright infringement intended.

---

## 📜 License

MIT — do whatever you want with it.
