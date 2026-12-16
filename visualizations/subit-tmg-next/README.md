# subit-tmg-next

Модулі для оптимізації SUBIT-TMG (див. `ROADMAP.md`). Без залежностей; Node ≥ 20.

- `src/core.mjs` — тризвуки, P/L/R, d_PLR/d_VL/d_CH, Φ (маска → 64×64), 44 тропи, подвійна метрика.
- `src/render.mjs` — `TmgRenderer`: тор / циліндр / сітка, кеш геометрії і кольорів, rAF, `pick()`.
- `src/persist.mjs` — збереження: debounce, камера не тригерить запис, повтори, слот `previous`, виявлення конфліктів між авторами, `readOnly`.
- `src/tuning.mjs` — строї Equal / Just / Pythagorean.
- `src/midi.mjs` — експорт траєкторії в `.mid`.
- `demo/index.html` — демо, що склеює три модулі (потрібен HTTP-сервер для ES-модулів).

```
npm test                       # 51 тест
python3 -m http.server 8000    # потім http://localhost:8000/demo/
PLAYWRIGHT_PATH=... npm run bench   # потрібен playwright; бенчмарк і піксельна перевірка
```

Статус: це окремий пакет, він НЕ замінює `subit-tmg-viz.html`; інтеграція з UI — Фаза D роадмапу.
