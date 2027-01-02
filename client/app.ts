// Сама игра: соединяет правила, движение, картинку, звук, окна и сохранение.
import 'pixi.js/unsafe-eval';
import { catchUpArt } from './boot-data.ts';
import { Art } from './assets.ts';
import type { Closet } from './closet.ts';
import { $, h, wait, weak } from './dom.ts';
import { Factory } from './factory.ts';
import { Games } from './games.ts';
import { Guests } from './guests.ts';
import { D } from '../shared/data.ts';
import type { Say } from '../shared/live.ts';
import { Keeper, post, type Opened } from './net.ts';
import { Play } from './play.ts';
import { Sim } from './sim.ts';
import { Sound, type Levels } from './sound.ts';
import { Ui } from './ui.ts';
import { iso } from './views.ts';
import { World, type Quality } from './world.ts';
import { Game, type Ev, type Player } from '../shared/game.ts';

export class App {
  keeper: Keeper; art: Art; g: Game; sim: Sim; w: World; play!: Play; ui!: Ui; guests!: Guests; games!: Games; factory!: Factory;
  snd = new Sound();
  login: string;
  local: { quality: Quality; risky?: boolean; away: string[]; vol: Levels } = { quality: 'auto', away: [], vol: { sound: 1, music: 1, nature: 1 } };
  private stopped = false;
  private last = 0;
  private veil = h('div', { class: 'veil' });

  constructor(keeper: Keeper, art: Art, o: Opened) {
    this.keeper = keeper; this.art = art; this.login = o.login;
    this.g = this.rules(o); this.sim = new Sim(this.g); this.w = new World(art, this.g, this.sim);
    try { Object.assign(this.local, JSON.parse(localStorage.getItem('local') || '{}')); } catch { /* настройки устройства не обязательны */ }
  }

  /** Открывает ферму и показывает первый кадр. */
  static async start(opened: Promise<Opened>, keeper: Keeper): Promise<App> {
    const art = new Art(), font = Promise.race([document.fonts.load('800 20px "Nunito Variable"', 'Привет 123'), wait(1500)]).catch(() => {});
    const pictures = catchUpArt().then(v => art.start(v)), o = await opened;
    const app = new App(keeper, art, o);
    await Promise.all([pictures, app.w.start($('#stage')), font]);
    app.begin(o);
    return app;
  }
  private begin(o: Opened) {
    const { w, keeper } = this;
    if (this.local.quality !== 'auto') this.finery(this.local.risky ? 'auto' : this.local.quality);      // risky: в прошлый раз страница с крупными картинками упала
    document.addEventListener('visibilitychange', () => { if (this.local.risky !== undefined && this.local.quality === 'high') { this.local.risky = !document.hidden; this.store(); } });
    this.play = new Play(w, this.g, this.sim, null as never);                 // управление и окна знают друг о друге
    this.guests = this.play.guests = new Guests(this);
    this.games = new Games(this);
    this.factory = new Factory(this); this.ui = this.play.ui = new Ui(this);
    this.play.sound = id => this.snd.play(id);
    this.link(); keeper.attach(this.g);
    this.art.skip = f => /-(winter|autumn|spring|summer)\d?-|_(winter|autumn|spring|summer)\d?-/.test(f) && !f.includes(w.year.season()) || f.startsWith(this.g.s.look.girl ? 'farmer_' : 'girl_') || f.startsWith('shop') || /^(works|hall)/.test(f) && !this.g.canWork || /^works\d/.test(f);          // станки наискосок остались от прежнего цеха: в новом их не показывают
    w.clock = () => keeper.time; w.place = () => this.g.visit?.name ?? this.login;
    this.scene(); w.load(); w.resize(); w.fit();                                  // пока игра качалась, телефон могли повернуть
    if (this.g.s.tut < D.TUTORIAL.length && document.body.matches('.phone:not(.tall)')) w.pan(Math.min(165, innerWidth * .22), 0);      // на лежащем телефоне грядки не должны прятаться под словами Ивана
    this.play.bind(w.r.canvas);
    w.r.canvas.addEventListener('webglcontextrestored', () => setTimeout(() => { const { ui } = this; ui.look(); this.art.closet.again(); if (ui.win.el.querySelector('canvas')) ui.win.renew(); }, 700));      // видеокарту сбросило: лицо, вещи и портреты рисуем заново. Окно без картинок не трогаем: в нём могли печатать
    document.body.append(this.veil);
    this.snd.opts = this.g.s.opts; this.snd.loud(this.local.vol);
    keeper.onTalk = (ev, d) => {
      if (ev === 'say') { this.ui.chat.hear(d as Say); return; }
      if (ev === 'game') { this.games.hear(d as object); return; }
      if (ev === 'renamed') { this.renamed(d as { from: string; to: string }); return; }
      if (ev === 'hello') { const { chat, near, game } = d as { chat?: Say[]; near?: Say[]; game?: Parameters<Games['hello']>[0] }; this.ui.chat.hello(chat ?? [], near); this.games.hello(game); }
      this.guests.hear(ev, d);
    };
    keeper.onFresh = v => { if (v !== document.documentElement.dataset.build) this.renew(v); };
    w.onNoise = (id, x, y, vol) => { const [v, p] = this.hear(x, y); this.snd.play(id, vol * v, p, 'nature'); };
    keeper.onStatus = () => this.ui.refresh();
    keeper.onTaken = () => { this.stopped = true; this.games.still(); this.ui.taken(() => this.back()); };
    keeper.onReplace = n => this.replace(n);
    keeper.onAway = sec => { if (sec > 300) this.ui.welcome(sec); };
    const paint = (v: string) => { this.art.reload(v).then(ok => { if (ok) { this.w.renew(); this.ui.look(); } }).catch(() => setTimeout(() => paint(v), 5000)); };
    keeper.onArt = paint;
    const { closet } = this.art as { closet: Closet & { load?(v: string): unknown } }; let late = 0;
    const dress = (v: string) => { Promise.resolve(closet.load?.(v)).catch(() => setTimeout(() => dress(v), 5000)); };
    keeper.onWear = dress;
    closet.onChange(() => { if (this.g.s.look.own) { clearTimeout(late); late = window.setTimeout(() => this.ui.look(), 300); } });      // появились картинки: лицо в карточке рисуем заново
    addEventListener('resize', () => w.resize());
    for (const t of ['pointerdown', 'keydown', 'touchend']) addEventListener(t, () => this.snd.unlock(), { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { keeper.away(document.hidden); if (document.hidden) { keeper.farewell(); this.snd.sleep(); } else { this.last = 0; this.snd.wake(); keeper.wake(); } });
    addEventListener('pagehide', () => { keeper.farewell(); keeper.part(); });
    this.ui.welcome(o.away, o.news);
    if (o.stored) this.ui.toast('Ферма ждала тебя в архиве. Теперь её снова видят другие игроки', false, 'ivan_face_happy');
    keeper.ready();
    try { const to = sessionStorage.getItem('visit'); sessionStorage.removeItem('visit'); if (to) this.guests.visit(to); } catch { /* приватный режим */ }
    requestAnimationFrame(this.frame);
    w.scenery().then(() => wait(1500)).then(() => this.art.prefetch());
    setInterval(() => this.art.gc(), 15000);
  }
  /** Правила и движение сообщают о событиях, а мы раздаём их картинке, окнам и звуку. */
  private link() {
    const { g, sim } = this;
    g.on = e => this.event(e); g.echo = e => this.guests.echo(e); this.factory.hook();
    sim.on = e => {
      if (e.t === 'step') { if (this.factory.on || g.visit && e.who === sim.ivan) return; const [x, y] = iso(e.x, e.y), [v, p] = this.hear(x, y); this.snd.play('step', v * (e.who === sim.me ? .55 : .3), p); }
      else if (e.t === 'queue') this.ui.refresh();
    };
  }
  event(e: Ev) {
    this.w.event(e); this.ui.event(e);
    if (e.t === 'help') this.guests.help(e.act, e.x, e.y);
    if (e.t === 'sound') { if (e.x === undefined) this.snd.play(e.id); else if (!this.factory.on) { const [x, y] = iso(e.x, e.y!), [v, p] = this.hear(x, y); this.snd.play(e.id, v, p, /^(crow|toad|sparrow|bee)$/.test(e.id) ? 'nature' : 'sound'); } }
  }
  /** Насколько громко и с какой стороны слышно точку мира. */
  private hear(x: number, y: number): [number, number] {
    const w = this.w, c = w.cam, dx = (x - c.x) * c.z / (w.W / 2), dy = (y - c.y) * c.z / (w.H / 2), far = Math.max(0, Math.hypot(dx, dy) - .7);
    return [Math.max(0, 1 - far * .9) * Math.min(1, .55 + c.z * .4), Math.max(-.8, Math.min(.8, dx * .6))];
  }

  private unseen = 0;
  private frame = (now: number) => {
    requestAnimationFrame(this.frame);                                       // заказан сразу: один сбойный кадр не остановит игру навсегда
    const dt = this.last ? Math.min(.1, (now - this.last) / 1000) : .016;
    this.last = now;
    if (!this.stopped) { this.g.update(dt); this.sim.update(dt); this.play.tick(dt); this.keeper.tick(dt); this.guests.tick(dt); }
    this.w.veiled = this.ui.win.full || weak && this.games.crawling;                  // слабому компьютеру хватит и змейки: ферма за окном почти замирает
    if (this.factory.on) { this.factory.tick(dt); if (!this.w.veiled || ++this.unseen % 30 === 0) this.factory.hall.draw(); } else { this.snd.hum(0); this.w.tick(dt); this.w.draw(); }      // видно что-то одно: ферму или завод
    this.ui.tick(dt); this.snd.tick(dt, this.factory.on ? { ...this.w.mood, zoom: .2, rain: 0 } : this.w.mood);
  };

  // ------------------------------------------------------------ ферма сменилась: гости, сервер, другое устройство
  /** Сервер прислал свежее состояние: подменяем правила, а фермер, очередь и гости остаются на месте. */
  private replace(o: Opened) {
    const old = this.g, g = this.rules(o);
    if (old.visit) { g.visit = old.visit; g.visit.st = g.nbState((old.visit.real ? '@' : '') + old.visit.name); }
    this.g = this.sim.g = this.w.g = this.play.g = g;
    this.snd.opts = g.s.opts;
    this.link(); this.keeper.attach(g);
    this.play.set('hand');
    this.w.load(); this.scene();
    this.ui.look(); this.ui.refresh(); this.ui.win.renew();
    if (o.away > 300 || o.news?.length) this.ui.welcome(o.away, o.news);
  }
  /** На сервере уже новая игра. Как только игрок ничем не занят, сохраняемся и открываем страницу заново. */
  private async renew(build: string) {
    if (this.renewing) return;
    try { if (sessionStorage.getItem('build') === build) return; sessionStorage.setItem('build', build); } catch { return; }        // ради этой версии уже перезагружались: по кругу не ходим
    this.renewing = true; if (this.games.racing) { this.hurry = true; this.games.act('pause', {}, true); }          // правила у сервера уже новые, а здесь прежние: вдвоём так не играют
    this.ui.toast('Вышло обновление! Сейчас страница откроется заново', false, 'ivan_face_happy');
    await wait(3000);
    const busy = () => !document.hidden && (document.activeElement instanceof HTMLInputElement || !this.hurry && (this.sim.jobs.length > 0 || this.sim.rigLeft > 0 || this.ui.busy() && !this.games.resting || this.play.tool === 'place'));
    for (let i = 0; i < 180 && busy(); i++) await wait(1000);
    await this.again();
  }
  /** Сохраняемся и открываем страницу заново там же, где игрок был. */
  private async again() {
    try { await this.keeper.save(true); } catch { /* последнее останется в браузере и уедет со следующей страницы */ }
    try { if (this.g.visit?.real) sessionStorage.setItem('visit', this.g.visit.name); } catch { /* приватный режим */ }
    location.reload();
  }
  /** Игрок взял себе новое имя: оно должно стать новым везде сразу. */
  async rename(login: string) { this.login = login; try { localStorage.setItem('login', login); } catch { /* приватный режим */ } await this.again(); }
  /** Кто-то сменил имя: переписка, заглушённые и тот, кто рядом, переходят на новое. */
  private renamed({ from, to }: { from: string; to: string }) {
    const { g } = this, { mute } = g.s.opts, { nb } = g.s, i = mute.indexOf(from);
    if (i >= 0) { mute[i] = to; g.dirty++; }
    if (nb['@' + from]) { nb['@' + to] = nb['@' + from]; delete nb['@' + from]; g.dirty++; }
    if (from === this.login) this.login = to;
    if (g.visit?.real && g.visit.name === from) g.visit.name = to;
    this.guests.renamed(from, to); this.ui.chat.renamed(from, to); this.ui.refresh();
  }
  /** Вышло обновление, и страница вот-вот откроется заново. */
  renewing = false;
  /** Кто-то из двоих за змейкой хочет играть дальше: дел фермера больше не ждём. */
  hurry = false;
  private async back() {
    try { const o = await this.keeper.open(); this.keeper.status = 'ok'; this.replace(o); this.stopped = false; this.last = 0; }
    catch { this.ui.taken(() => this.back()); }
  }
  /** Белая дымка прячет смену фермы. */
  fog() { this.mist(); }
  private mist() { this.veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in' }); }
  visit(name: string) {
    if (this.g.visit) this.goHome();
    this.play.set('hand'); this.g.goVisit(name); this.sim.enterVisit(); this.guests.leave(true);
    this.change();
  }
  /** Пришли на ферму настоящего игрока. */
  enter(p: Player) {
    if (this.g.visit) this.sim.leaveVisit();
    this.play.set('hand'); this.g.goPlayer(p); this.sim.enterVisit();
    this.change();
  }
  goHome() {
    if (!this.g.visit) return;
    this.g.goHome(); this.sim.leaveVisit(); this.play.set('hand'); this.guests.leave();
    this.change();
  }
  private change() { this.factory.leave(); this.mist(); this.ui.shut(); if (!this.games.alive) this.ui.win.close(); this.play.frameOn = false; this.ui.toolChanged(); this.w.load(); this.w.fit(); this.ui.refresh(); this.snd.play('tab'); }

  // ------------------------------------------------------------ мелочи для окон
  /** Какое сейчас число: часы сервера, потому что на устройстве они могут врать. По нему идут времена года и ежедневный бонус. */
  day = () => new Date(this.keeper.time * 1000);
  private rules(o: Opened) { const g = new Game(o.state, () => this.day()); g.shut = !o.works; return g; }
  today() { const d = this.day(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
  /** Время суток из настроек. */
  scene() { this.w.evening = this.g.s.opts.evening; }
  /** Насколько красиво рисовать. Слабому телефону крупные картинки могут оказаться не по силам, поэтому помним, что пробовали: упадёт страница, начнём с обычных. */
  finery(q: Quality) { this.local.quality = q; this.local.risky = weak && q === 'high' || undefined; this.store(); this.w.setQuality(q); }
  store() { try { localStorage.setItem('local', JSON.stringify(this.local)); } catch { /* приватный режим */ } }
}
