# Third-party components

| Component | Use | License |
|---|---|---|
| [chess.js](https://github.com/jhlywa/chess.js) 1.4 | Rules, FEN/PGN | BSD-2-Clause |
| [@lichess-org/chessground](https://github.com/lichess-org/chessground) 10.5 | Board UI | GPL-3.0-or-later |
| cburnett piece set | Piece images | GPL-2.0-or-later (Colin M.L. Burnett) |
| Celtic, Fantasy piece sets ([chess-art](https://github.com/maurimo/chess-art)) | Piece images | MIT (Maurizio Monge) |
| Merida piece set | Piece images | GPL-2.0-or-later (Armando Hernandez Marroquin) |
| Papercut piece set | Piece images | CC BY 4.0 (Nikolay Anzarov) |
| [Stockfish](https://github.com/official-stockfish/Stockfish) 19 via [stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.1, lite single-threaded WASM | Engine | GPL-3.0 |
| React, React DOM | UI | MIT |
| Zustand | State | MIT |
| Heebo font (@fontsource-variable/heebo) | Typeface | SIL OFL 1.1 |
| Workbox / vite-plugin-pwa | Offline support | MIT |

The application as a whole is distributed under GPL-3.0-or-later (see `LICENSE`).
When distributing a built copy, the corresponding source (this repository) must be offered alongside it.
The engine binary (`public/engine/*.wasm`) is built from the stockfish.js v19.0.1 sources linked above;
its licence text is shipped as `engine/COPYING.txt`.
Piece sets were taken from the lichess-org/lila repository (`public/piece/*`), whose COPYING.md lists the licences above.
