# subit-tmg-next

Модулі для оптимізації SUBIT-TMG (див. `ROADMAP.md`). Без залежностей; Node ≥ 20.

- `src/core.mjs` — тризвуки, P/L/R, d_PLR/d_VL/d_CH, Φ (маска → 64×64), 44 тропи, подвійна метрика.
- `src/render.mjs` — `TmgRenderer`: тор / циліндр / сітка, кеш геометрії і кольорів, rAF, `pick()`.
- `src/persist.mjs` — збереження: debounce, камера не тригерить запис, повтори, слот `previous`, виявлення конфліктів між авторами, `readOnly`.
- `src/tuning.mjs` — строї Equal / Just / Pythagorean.
- `src/midi.mjs` — експорт траєкторії в `.mid`.
- `app/` — застосунок **SUBIT-TMG 0.5**: `main.mjs` (логіка), `template.html` (розмітка), `build.mjs` (збірка в один файл).
- `demo/index.html` — демо, що склеює три модулі (потрібен HTTP-сервер для ES-модулів).

```
npm run build:app              # збирає ../subit-tmg/subit-tmg-viz-v0.5.html (esbuild через npx)
node app/build.mjs OUT.html --artifact   # варіант для вікна артефакту Claude (без завантажень, без API actions)
npm test                       # 51 тест
python3 -m http.server 8000    # потім http://localhost:8000/demo/
PLAYWRIGHT_PATH=... npm run bench   # потрібен playwright; бенчмарк і піксельна перевірка
```

Готовий застосунок: `../subit-tmg/subit-tmg-viz-v0.5.html` — один файл (≈55 КБ проти 287 КБ у v0.4), без React, відкривається і з диска, і з будь-якого хостингу.
Старий `subit-tmg-viz.html` (v0.4) не змінено.
