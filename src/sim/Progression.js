// Milestones, achievements, daily missions & login streak, prestige (franchise) system.
import { MILESTONES, ACHIEVEMENTS, DAILY_TEMPLATES, PERKS, PERK_MAP, PRESTIGE_MIN_STAGE } from '../data/progression.js';
import { fmtMoney, niceRound, todayKey, pick } from '../core/util.js';

export class Progression {
  constructor(game) {
    this.game = game;
    this.t = 0;
  }
  get s() {
    return this.game.state;
  }
  get meta() {
    return this.game.state.meta;
  }

  value(c) {
    const s = this.s;
    switch (c.t) {
      case 'stat': return this.meta.stats[c.k] || 0;
      case 'level': return s.level;
      case 'stage': return s.stage;
      case 'licenses': return Object.keys(s.licenses).length;
      case 'license': return s.licenses[c.k] ? 1 : 0;
      case 'fixtures': return s.fixtures.length;
      case 'staff': return c.k ? s.staff.filter((x) => x.role === c.k).length : s.staff.length;
      case 'rep': return s.rep;
      case 'checkouts': return s.checkouts;
      case 'mall': return Object.keys(s.mall).length;
      case 'upgrades': return this.game.economy.totalUpgrades();
      case 'streak': return this.meta.daily.streak;
      default: return 0;
    }
  }

  isDone(c) {
    return this.value(c) >= c.n - 1e-9;
  }

  currentMilestone() {
    return MILESTONES[this.meta.milestone] || null;
  }

  milestoneProgress(m) {
    const v = this.value(m.c);
    if (m.c.t === 'rep') return { cur: v.toFixed(1), target: m.c.n.toFixed(1), pct: Math.min(1, v / m.c.n) };
    if (m.c.k === 'revenue') return { cur: fmtMoney(v), target: fmtMoney(m.c.n), pct: Math.min(1, v / m.c.n) };
    return { cur: Math.floor(Math.min(v, m.c.n)), target: m.c.n, pct: Math.min(1, v / m.c.n) };
  }

  update(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.5;
    // milestones (may complete several at once)
    let guard = 0;
    while (guard++ < 5) {
      const m = this.currentMilestone();
      if (!m || !this.isDone(m.c)) break;
      this.meta.milestone++;
      this.game.economy.earn(m.money);
      this.game.economy.addXP(Math.max(10, Math.sqrt(m.money) * 4));
      this.game.audio.play('achievement');
      this.game.ui.milestoneDone(m);
      if (this.meta.milestone >= 7) this.meta.tutorialDone = true;
    }
    // achievements
    for (const a of ACHIEVEMENTS) {
      if (this.meta.achievements[a.id]) continue;
      if (this.isDone(a.c)) {
        this.meta.achievements[a.id] = true;
        this.game.economy.earn(a.money);
        this.game.audio.play('achievement');
        this.game.ui.achievement(a);
        this.game.sdk.happytime();
      }
    }
    this.ensureDaily();
  }

  // ---------- daily missions ----------
  ensureDaily() {
    const d = this.meta.daily;
    const today = todayKey();
    if (d.date === today && d.missions.length) return;
    const yesterday = todayKey(new Date(Date.now() - 86400000));
    if (d.lastLogin === yesterday) d.streak++;
    else if (d.lastLogin !== today) d.streak = 1;
    d.lastLogin = today;
    d.loginClaimed = false;
    d.date = today;
    d.missions = this.generateMissions();
    if (this.game.started) this.game.ui.toast('📅 New daily missions are available!', 'info');
  }

  generateMissions() {
    const lvl = this.s.level;
    const ref = Math.max(250, this.meta.refRevenue);
    const pool = DAILY_TEMPLATES.slice();
    const out = [];
    while (out.length < 3 && pool.length) {
      const i = Math.floor(Math.random() * pool.length);
      const t = pool.splice(i, 1)[0];
      const target = t.type === 'revenue' ? niceRound(ref * 1.2) : t.n(lvl);
      out.push({
        type: t.type,
        target,
        progress: 0,
        reward: niceRound(ref * t.mult),
        xp: Math.round(30 + lvl * 15),
        claimed: false,
        text: t.text(target, fmtMoney),
      });
    }
    return out;
  }

  event(type, amount) {
    const d = this.meta.daily;
    for (const m of d.missions) {
      if (m.type !== type || m.claimed || m.progress >= m.target) continue;
      m.progress = Math.min(m.target, m.progress + amount);
      if (m.progress >= m.target) {
        this.game.audio.play('notify');
        this.game.ui.toast(`🎯 Daily mission complete: ${m.text} — claim it in Goals!`, 'success');
      }
    }
  }

  claimDaily(i) {
    const m = this.meta.daily.missions[i];
    if (!m || m.claimed || m.progress < m.target) return false;
    m.claimed = true;
    this.game.economy.earn(m.reward);
    this.game.economy.addXP(m.xp);
    this.game.stat('dailyCompleted', 1);
    this.game.audio.play('coin');
    this.game.ui.toast(`Claimed ${fmtMoney(m.reward)} + ${m.xp} XP`, 'money');
    return true;
  }

  loginReward() {
    return niceRound(Math.max(100, this.meta.refRevenue * 0.15) * Math.min(7, Math.max(1, this.meta.daily.streak)));
  }

  claimLogin() {
    const d = this.meta.daily;
    if (d.loginClaimed) return false;
    d.loginClaimed = true;
    const r = this.loginReward();
    this.game.economy.earn(r);
    this.game.audio.play('coin');
    this.game.ui.toast(`🔥 Day ${d.streak} login bonus: +${fmtMoney(r)}`, 'money');
    return true;
  }

  // ---------- prestige ----------
  tokensForPrestige() {
    return Math.floor(Math.sqrt(this.s.run.revenue / 20000));
  }
  canPrestige() {
    return this.s.stage >= PRESTIGE_MIN_STAGE && this.tokensForPrestige() > 0;
  }
  perkLevel(id) {
    return this.meta.prestige.perks[id] || 0;
  }
  perkCost(id) {
    const p = PERK_MAP[id];
    return p.base + p.step * this.perkLevel(id);
  }
  buyPerk(id) {
    const p = PERK_MAP[id];
    if (!p) return false;
    const lvl = this.perkLevel(id);
    if (lvl >= p.max) return false;
    const cost = this.perkCost(id);
    if (this.meta.prestige.tokens < cost) {
      this.game.ui.toast('Not enough Franchise Tokens', 'error');
      this.game.audio.play('error');
      return false;
    }
    this.meta.prestige.tokens -= cost;
    this.meta.prestige.perks[id] = lvl + 1;
    this.game.audio.play('unlock');
    this.game.ui.toast(`${p.icon} ${p.name} Lv ${lvl + 1}!`, 'success');
    this.game.save();
    return true;
  }
  perks() {
    return PERKS;
  }

  randomTip() {
    return pick([
      'Tip: Customers pay more attention to trending departments.',
      'Tip: Prices below market make customers happier; too high and they refuse.',
      'Tip: Managers auto-order stock that runs low.',
      'Tip: Keep the floor clean — litter lowers satisfaction.',
    ]);
  }
}
