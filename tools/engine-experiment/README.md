# Engine strength experiment

Reproduces the measurements in `docs/engine-strength.md`. Run from this folder (Node 20+):

```bash
CFG='[{"name":"S0","opts":{"Skill Level":0},"limit":"movetime 100"},{"name":"H1","opts":{"MultiPV":6},"limit":"depth 1","human":{"temp":6,"careless":0.25}}]'
node tourney.mjs "$CFG" 6 games.json      # round robin, N games per pair
node analyze.mjs games.json 10 analysis.json   # classify every move with a depth-10 reference search
```
