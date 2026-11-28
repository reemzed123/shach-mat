// Minimal UCI driver for stockfish.js in Node (experiment harness only)
const sf = require('../../node_modules/stockfish');
const keepAlive = setInterval(() => {}, 1000);
class Engine {
  constructor() { this.waiters = []; this.lines = []; this.e = sf('lite-single', l => this.onLine(l)); }
  onLine(l) { this.lines.push(l); for (const w of [...this.waiters]) if (w.re.test(l)) { this.waiters.splice(this.waiters.indexOf(w), 1); w.resolve(this.lines.splice(0)); } }
  // register the waiter first: the engine may answer synchronously inside processCommand
  cmd(cmds, re) { const p = new Promise(resolve => this.waiters.push({ re, resolve })); for (const c of cmds) this.e.processCommand(c); return p; }
  async init(opts = {}) { const out = await this.cmd(['uci'], /^uciok/); await this.setopt(opts); return out; }
  async setopt(opts) { await this.cmd([...Object.entries(opts).map(([k, v]) => `setoption name ${k} value ${v}`), 'isready'], /^readyok/); }
  async go(fen, limit) { this.lines = []; const out = await this.cmd([`position fen ${fen}`, `go ${limit}`], /^bestmove/); return { best: out.at(-1).split(' ')[1], out }; }
}
module.exports = { Engine, done: () => clearInterval(keepAlive) };
