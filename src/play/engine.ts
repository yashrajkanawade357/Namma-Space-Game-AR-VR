import * as THREE from "three";
import type { MeshBVH } from "three-mesh-bvh";
import { create } from "zustand";
import { useApp } from "../store";
import { playerView } from "../scene/playerView";
import { getNavWorld, poiGoal, pointAlong } from "../nav/runtime";
import { findRoute, type Point } from "../nav/navmesh";
import type { VenueConfig } from "../venue/types";
import { connect, solo, type Net } from "./net";
import { BLASTER, FRAG_LIMIT, FULL_HEALTH, RESPAWN, ROUND_BREAK, botHitChance, hostOf, hueOf, pickSpawn, rayFighter, turnTo } from "./rules";
import { sfx } from "./sound";
import { CHARACTERS, portrait } from "./characters";

/**
 * The arena match. Every browser runs its own player and tells the others where it is; the browser that
 * fires decides whether its pulse landed and the one that was hit takes the damage. One browser (the
 * "host", agreed without asking: see hostOf) also runs the bots.
 */

/** Anyone in the match: me, another visitor, or a bot. Positions are the feet. */
export interface Fighter {
  id: string;
  name: string;
  hue: number;
  bot: boolean;
  /** Which character they chose (src/play/characters.ts). */
  model: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Where the figure is drawn: the reported position, smoothed between reports. */
  sx: number;
  sy: number;
  sz: number;
  syaw: number;
  hp: number;
  alive: boolean;
  kills: number;
  deaths: number;
  /** Clock times (seconds) of the last report, pulse fired and hit taken. */
  seen: number;
  firedAt: number;
  hurtAt: number;
}

interface Brain {
  f: Fighter;
  route: Point[];
  length: number;
  /** Metres walked along the route. */
  s: number;
  routeAt: number;
  think: number;
  target: string | null;
  /** When the current target was first seen: a bot needs a moment before it fires. */
  since: number;
  distance: number;
  nextShot: number;
  respawnAt: number;
}

export interface Tracer {
  a: THREE.Vector3;
  b: THREE.Vector3;
  hue: number;
  born: number;
}

type Ev =
  | { t: "s"; by: string; a: number[]; b: number[]; c: number }
  | { t: "h"; to: string; by: string; d: number; hd: number }
  | { t: "d"; id: string; by: string; vn: string; kn: string }
  | { t: "w"; id: string; n: string }
  | { t: "r"; id: string; n: string; first: number };

export interface RosterRow {
  id: string;
  name: string;
  hue: number;
  kills: number;
  deaths: number;
  bot: boolean;
  alive: boolean;
  me: boolean;
}

interface PlayUi {
  phase: "lobby" | "joining" | "room";
  /** The room's code; null in practice. */
  room: string | null;
  solo: boolean;
  error: string | null;
  name: string;
  /** The character I play as. */
  model: number;
  bots: number;
  peers: number;
  /** In the hall and in play, as opposed to looking at the room panel. */
  entered: boolean;
  roster: RosterRow[];
  /** Everyone to draw: the other visitors and the bots. */
  ids: string[];
  hp: number;
  ammo: number;
  reloading: boolean;
  alive: boolean;
  killedBy: string | null;
  feed: { key: number; text: string; mine: boolean; at: number }[];
  /** Looking through the rifle's scope: zoomed in, steadier, slower to turn. */
  scoped: boolean;
  /** Bumped when my pulse lands (the crosshair flashes) and when I am hit (the edges flash). */
  hitToken: number;
  hurtToken: number;
  winner: string | null;
  board: boolean;
  /** My microphone is on: the room hears me. */
  mic: boolean;
}

const saved = (key: string) => {
  try {
    return localStorage.getItem("doorway:play-" + key) ?? "";
  } catch {
    return "";
  }
};
const save = (key: string, value: string) => {
  try {
    localStorage.setItem("doorway:play-" + key, value);
  } catch {
    /* private browsing: asked again next time */
  }
};

export const usePlay = create<PlayUi>(() => ({
  phase: "lobby",
  room: null,
  solo: false,
  error: null,
  name: saved("name"),
  model: Math.min(CHARACTERS.length - 1, Math.max(0, Number(saved("model")) || 0)),
  bots: 3,
  peers: 0,
  entered: false,
  roster: [],
  ids: [],
  hp: FULL_HEALTH,
  ammo: BLASTER.magazine,
  reloading: false,
  alive: false,
  killedBy: null,
  feed: [],
  hitToken: 0,
  hurtToken: 0,
  winner: null,
  board: false,
  mic: false,
  scoped: false,
}));

export const MAX_BOTS = 4;
const BOT_NAMES = ["Bolt", "Pixel", "Nova", "Echo"];
const BOT_DAMAGE = 8;
const BOT_SIGHT = 20;
const TRACERS = 28;

const fighter = (id: string, name: string, bot = false, model = 0): Fighter => ({
  id, name, bot, model, hue: hueOf(id),
  x: 0, y: 0, z: 0, yaw: 0, pitch: 0, sx: 0, sy: 0, sz: 0, syaw: 0,
  hp: FULL_HEALTH, alive: false, kills: 0, deaths: 0, seen: 0, firedAt: -9, hurtAt: -9,
});

export const game = {
  net: null as Net | null,
  bvh: null as MeshBVH | null,
  spawns: [] as Point[],
  me: fighter("me", "Player"),
  /** Everyone but me. */
  fighters: new Map<string, Fighter>(),
  /** The bots this browser is running, when it is the host. */
  brains: new Map<string, Brain>(),
  firing: false,
  scoped: false,
  ammo: BLASTER.magazine,
  reloadUntil: 0,
  nextShot: 0,
  /** How far the next pulse may stray: grows while the trigger is held. */
  bloom: 0,
  shotAt: -9,
  respawnAt: 0,
  winner: null as string | null,
  resetAt: 0,
  lastSend: 0,
  lastSync: 0,
  tracers: Array.from({ length: TRACERS }, (): Tracer => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), hue: 0, born: -9 })),
  tracerAt: 0,
};

const clock = () => performance.now() / 1000;
const get = (id: string) => (id === game.me.id ? game.me : game.fighters.get(id));
const isHost = () => !!game.net && hostOf([game.net.id, ...game.net.peers()]) === game.net.id;
const r2 = (v: number) => Math.round(v * 100) / 100;
let feedKey = 0;
let rosterDirty = true;

/** Places to come back into play: the entrance and the floor beside every tagged place that can be walked to. */
export function prepare(venue: VenueConfig, collider: THREE.Mesh) {
  game.bvh = (collider.geometry as THREE.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree ?? null;
  const [x, y, z] = venue.spawn.position;
  const start = { x, y, z };
  const spawns = [start];
  const world = getNavWorld();
  if (world)
    for (const poi of useApp.getState().pois) {
      const goal = poiGoal(poi);
      if (!goal || spawns.some((s) => Math.hypot(s.x - goal.x, s.z - goal.z) < 1.5)) continue;
      if (findRoute(world, start, goal)?.complete) spawns.push(goal);
    }
  game.spawns = spawns;
}

export async function join(venueId: string, code: string | null) {
  if (game.net) return;
  const name = (usePlay.getState().name.trim() || "Player").slice(0, 16);
  usePlay.setState({ phase: "joining", error: null, name });
  save("name", name);
  try {
    const net = code
      ? await Promise.race([connect(`${venueId}/${code}`), new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 15000))])
      : solo();
    game.net = net;
    const me = game.me;
    Object.assign(me, fighter(net.id, name, false, usePlay.getState().model));
    game.fighters.clear();
    game.brains.clear();
    game.winner = null;
    game.resetAt = 0;
    net.onState(onState);
    net.onEvent((d) => handle(d as Ev, false));
    net.onLeave((id) => {
      game.fighters.delete(id);
      rosterDirty = true;
    });
    net.onError((error) => usePlay.setState({ error }));
    usePlay.setState({ phase: "room", room: code, solo: net.solo, entered: false, winner: null, feed: [], killedBy: null, alive: false });
  } catch {
    usePlay.setState({ phase: "lobby", error: "Could not open the room. Check the connection and try again, or play Practice." });
  }
}

export function leave() {
  game.net?.leave();
  game.net = null;
  game.fighters.clear();
  game.brains.clear();
  game.firing = false;
  game.scoped = false;
  playerView.lookScale = 1;
  playerView.frozen = false;
  usePlay.setState({ scoped: false, phase: "lobby", room: null, entered: false, mic: false, roster: [], ids: [], peers: 0, winner: null, error: null });
}

/** Voice chat: my microphone on or off. The browser asks for permission the first time. */
export async function toggleMic() {
  const net = game.net;
  if (!net || net.solo) return;
  try {
    usePlay.setState({ mic: await net.voice(!usePlay.getState().mic) });
  } catch {
    usePlay.setState({ mic: false, error: "The microphone is blocked. Allow it for this site in the browser, then try again." });
  }
}

/** Changing my name, before or during a match: the others see it at once. */
export function rename(name: string) {
  const clean = name.slice(0, 16);
  usePlay.setState({ name: clean });
  if (game.net) game.me.name = clean.trim() || "Player";
  save("name", clean.trim());
  rosterDirty = true;
}

/** True when I have a clear line to this fighter: nothing solid between my eyes and their chest. */
export function clearShot(id: string) {
  const f = game.fighters.get(id);
  if (!f) return false;
  _o.copy(playerView.position);
  _d.set(f.sx - _o.x, f.sy + 1.1 - _o.y, f.sz - _o.z);
  const distance = _d.length();
  return wallAt(_o, _d.normalize(), distance) > distance - 0.3;
}

/** Choosing a character, before or during a match. */
export function chooseCharacter(model: number) {
  game.me.model = model;
  save("model", String(model));
  usePlay.setState({ model });
}

/** Into the hall: the player takes a place on the floor and can be seen and hit. */
export function enter() {
  if (!game.net || usePlay.getState().entered) return;
  usePlay.setState({ entered: true });
  respawnMe(true);
}

/** The scope: up to the eye or down. Only while standing in the match. */
export function setScope(on: boolean) {
  on = on && game.me.alive && usePlay.getState().entered && !game.winner;
  if (on === game.scoped) return;
  game.scoped = on;
  playerView.lookScale = on ? 0.35 : 1;
  if (on) sfx.scope();
  usePlay.setState({ scoped: on });
}

const opponentsOf = (id: string) => [game.me, ...game.fighters.values()].filter((f) => f.id !== id && f.alive);

function respawnMe(first = false) {
  const me = game.me;
  const spot = game.spawns.length ? pickSpawn(game.spawns, opponentsOf(me.id)) : null;
  if (spot) {
    // Come back facing the middle of the hall rather than a wall.
    const mid = game.spawns.reduce((a, s) => ({ x: a.x + s.x / game.spawns.length, z: a.z + s.z / game.spawns.length }), { x: 0, z: 0 });
    playerView.warp = { x: spot.x, y: spot.y, z: spot.z, yaw: Math.atan2(-(mid.x - spot.x), -(mid.z - spot.z)) };
  }
  me.hp = FULL_HEALTH;
  me.alive = true;
  game.ammo = BLASTER.magazine;
  game.reloadUntil = 0;
  game.bloom = 0;
  playerView.frozen = false;
  usePlay.setState({ hp: me.hp, ammo: game.ammo, reloading: false, alive: true, killedBy: null });
  if (!first) sfx.revive();
  // Everyone is told: "Yashraj revived".
  emit({ t: "r", id: me.id, n: me.name, first: first ? 1 : 0 });
}

export function reload() {
  if (game.reloadUntil || game.ammo === BLASTER.magazine || !game.me.alive) return;
  game.reloadUntil = clock() + BLASTER.reload;
  sfx.reload();
  usePlay.setState({ reloading: true });
}

const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _ray = new THREE.Ray();
const _e = new THREE.Euler(0, 0, 0, "YXZ");

/** How far a pulse from `o` along `d` travels before a wall, a seat or the floor stops it. */
function wallAt(o: THREE.Vector3, d: THREE.Vector3, far = BLASTER.range): number {
  if (!game.bvh) return far;
  _ray.origin.copy(o);
  _ray.direction.copy(d);
  return game.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, far)?.distance ?? far;
}

function shoot(now: number) {
  const me = game.me;
  _o.copy(playerView.position);
  _d.set(0, 0, -1).applyQuaternion(playerView.quaternion);
  _right.set(1, 0, 0).applyQuaternion(playerView.quaternion);
  _up.set(0, 1, 0).applyQuaternion(playerView.quaternion);
  // Through the scope the rifle is held steadier.
  const stray = game.bloom * (game.scoped ? 0.2 : 1);
  _d.addScaledVector(_right, (Math.random() - 0.5) * stray).addScaledVector(_up, (Math.random() - 0.5) * stray).normalize();

  let reach = wallAt(_o, _d);
  let struck: { f: Fighter; head: boolean } | null = null;
  for (const f of game.fighters.values()) {
    if (!f.alive) continue;
    const hit = rayFighter(_o, _d, { x: f.sx, y: f.sy, z: f.sz });
    if (hit && hit.t < reach) {
      reach = hit.t;
      struck = { f, head: hit.head };
    }
  }
  const end = _o.clone().addScaledVector(_d, reach);
  // The pulse is drawn from the blaster in the hand, not from between the eyes.
  const muzzle = _o.clone().addScaledVector(_right, 0.15).addScaledVector(_up, -0.14).addScaledVector(_d, 0.5);

  game.ammo--;
  game.nextShot = now + BLASTER.interval;
  game.bloom = Math.min(0.035, game.bloom + (game.scoped ? 0.003 : 0.006));
  game.shotAt = now;
  playerView.kick += 0.0035;
  sfx.shot(1);
  usePlay.setState({ ammo: game.ammo });
  emit({ t: "s", by: me.id, a: muzzle.toArray().map(r2), b: end.toArray().map(r2), c: me.hue });
  if (struck) emit({ t: "h", to: struck.f.id, by: me.id, d: BLASTER.damage * (struck.head ? BLASTER.headFactor : 1), hd: struck.head ? 1 : 0 });
}

/** An event happens here first, then everyone else is told. */
function emit(ev: Ev) {
  handle(ev, true);
  game.net?.event(ev);
}

function handle(ev: Ev, local: boolean) {
  if (!ev || typeof ev !== "object" || !game.net) return;
  const now = clock();
  const me = game.me;
  if (ev.t === "s" && Array.isArray(ev.a) && Array.isArray(ev.b)) {
    const tr = game.tracers[game.tracerAt++ % TRACERS];
    tr.a.fromArray(ev.a);
    tr.b.fromArray(ev.b);
    tr.hue = Number(ev.c) || 0;
    tr.born = now;
    const f = get(String(ev.by));
    if (f) f.firedAt = now;
    // Others' shots are heard only once I am in the match, not from the room panel.
    if (ev.by !== me.id && usePlay.getState().entered) sfx.shot(Math.max(0, 1 - tr.a.distanceTo(playerView.position) / 22) * 0.8);
  } else if (ev.t === "h") {
    const victim = get(String(ev.to));
    if (victim) victim.hurtAt = now;
    if (ev.by === me.id && local) {
      sfx.hit(!!ev.hd);
      usePlay.setState((s) => ({ hitToken: s.hitToken + 1 }));
    }
    if (game.winner) return;
    const damage = Math.min(BLASTER.damage * BLASTER.headFactor, Math.max(0, Number(ev.d) || 0));
    if (ev.to === me.id) {
      if (!me.alive) return;
      me.hp = Math.max(0, me.hp - damage);
      sfx.hurt();
      usePlay.setState((s) => ({ hp: me.hp, hurtToken: s.hurtToken + 1 }));
      if (me.hp <= 0) {
        me.alive = false;
        me.deaths++;
        game.respawnAt = now + RESPAWN;
        game.firing = false;
        playerView.frozen = true;
        const by = get(String(ev.by));
        sfx.out();
        setScope(false);
        usePlay.setState({ alive: false, killedBy: by?.name ?? "someone" });
        emit({ t: "d", id: me.id, by: String(ev.by), vn: me.name, kn: by?.name ?? "someone" });
      }
    } else {
      const brain = game.brains.get(String(ev.to));
      if (!brain || !brain.f.alive || !isHost()) return;
      brain.f.hp = Math.max(0, brain.f.hp - damage);
      // Hit from somewhere it was not looking: turn on whoever did it.
      if (!brain.target) {
        brain.target = String(ev.by);
        brain.since = now - 0.2;
      }
      if (brain.f.hp <= 0) {
        brain.f.alive = false;
        brain.f.deaths++;
        brain.respawnAt = now + RESPAWN;
        emit({ t: "d", id: brain.f.id, by: String(ev.by), vn: brain.f.name, kn: get(String(ev.by))?.name ?? "someone" });
      }
    }
  } else if (ev.t === "d") {
    const victim = get(String(ev.id));
    if (victim && victim !== me) victim.alive = false;
    const mine = ev.by === me.id || ev.id === me.id;
    const text = `${String(ev.kn).slice(0, 16)} knocked out ${String(ev.vn).slice(0, 16)}`;
    usePlay.setState((s) => ({ feed: [...s.feed.slice(-4), { key: ++feedKey, text, mine, at: now }] }));
    rosterDirty = true;
    let scorer: Fighter | undefined;
    if (ev.by === me.id && ev.id !== me.id) {
      scorer = me;
      sfx.knockOut();
    } else if (isHost()) scorer = game.brains.get(String(ev.by))?.f;
    if (scorer) {
      scorer.kills++;
      if (scorer.kills >= FRAG_LIMIT && !game.winner) emit({ t: "w", id: scorer.id, n: scorer.name });
    }
  } else if (ev.t === "r") {
    const who = get(String(ev.id));
    if (who && who !== me) who.alive = true;
    const text = `${String(ev.n).slice(0, 16)} ${ev.first ? "joined the match" : "revived"}`;
    usePlay.setState((s) => ({ feed: [...s.feed.slice(-4), { key: ++feedKey, text, mine: ev.id === me.id, at: now }] }));
  } else if (ev.t === "w") {
    setScope(false);
    game.winner = String(ev.n).slice(0, 16);
    game.resetAt = now + ROUND_BREAK;
    game.firing = false;
    if (ev.id === me.id) sfx.win();
    usePlay.setState({ winner: game.winner });
  }
}

/** A new round: scores wiped, everyone back on the floor. */
function newRound() {
  game.winner = null;
  game.resetAt = 0;
  game.me.kills = game.me.deaths = 0;
  for (const b of game.brains.values()) {
    b.f.kills = b.f.deaths = 0;
    b.f.alive = false;
    b.respawnAt = 0;
  }
  usePlay.setState({ winner: null, feed: [] });
  if (usePlay.getState().entered) respawnMe();
  rosterDirty = true;
}

function onState(data: unknown, from: string) {
  if (!Array.isArray(data) || !game.net) return;
  const now = clock();
  const hosting = isHost();
  for (const row of data as unknown[]) {
    if (!Array.isArray(row)) continue;
    const id = String(row[0]);
    const bot = id.startsWith("bot:");
    // A visitor speaks only for themselves; bots are taken from whoever is hosting, never over my own.
    if (bot ? hosting : id !== from) continue;
    let f = game.fighters.get(id);
    const fresh = !f;
    if (!f) {
      f = fighter(id, "", bot);
      game.fighters.set(id, f);
      rosterDirty = true;
    }
    f.x = Number(row[1]) || 0;
    f.y = Number(row[2]) || 0;
    f.z = Number(row[3]) || 0;
    f.yaw = Number(row[4]) || 0;
    f.pitch = Number(row[5]) || 0;
    f.hp = Number(row[6]) || 0;
    f.alive = !!row[7];
    f.kills = Number(row[8]) || 0;
    f.deaths = Number(row[9]) || 0;
    f.name = String(row[10] ?? "Player").slice(0, 16);
    f.hue = Number(row[11]) || 0;
    f.model = Math.min(CHARACTERS.length - 1, Math.max(0, Math.floor(Number(row[12]) || 0)));
    f.seen = now;
    if (fresh) {
      f.sx = f.x;
      f.sy = f.y;
      f.sz = f.z;
      f.syaw = f.yaw;
    }
  }
}

const pack = (f: Fighter) => [f.id, r2(f.x), r2(f.y), r2(f.z), r2(f.yaw), r2(f.pitch), f.hp, f.alive ? 1 : 0, f.kills, f.deaths, f.name, f.hue, f.model];

function place(f: Fighter, p: Point) {
  f.x = f.sx = p.x;
  f.y = f.sy = p.y;
  f.z = f.sz = p.z;
}

/** Whether a bot at `f` has a clear line to `o`, `distance` metres away. */
function sees(f: Fighter, o: Fighter, distance: number) {
  _o.set(f.x, f.y + 1.5, f.z);
  _d.set(o.sx - f.x, o.sy + 1.1 - (f.y + 1.5), o.sz - f.z).normalize();
  return wallAt(_o, _d, distance) > distance - 0.3;
}

function runBots(dt: number, now: number) {
  const world = getNavWorld();
  const want = world && game.spawns.length > 1 ? usePlay.getState().bots : 0;
  for (let i = 1; i <= MAX_BOTS; i++) {
    const id = `bot:${i}`;
    if (i > want) {
      if (game.brains.delete(id)) {
        game.fighters.delete(id);
        rosterDirty = true;
      }
    } else if (!game.brains.has(id)) {
      // Taking over from a host who left keeps the bot where it stood, and its score.
      let f = game.fighters.get(id);
      if (!f) {
        f = fighter(id, BOT_NAMES[i - 1], true, i % CHARACTERS.length);
        game.fighters.set(id, f);
      }
      game.brains.set(id, { f, route: [], length: 0, s: 0, routeAt: 0, think: 0, target: null, since: 0, distance: 0, nextShot: 0, respawnAt: 0 });
      rosterDirty = true;
    }
  }
  if (!world) return;

  for (const b of game.brains.values()) {
    const f = b.f;
    f.seen = now;
    if (!f.alive) {
      if (now >= b.respawnAt && !game.winner) {
        place(f, pickSpawn(game.spawns, opponentsOf(f.id)));
        f.hp = FULL_HEALTH;
        f.alive = true;
        b.route = [];
        b.length = b.s = 0;
        b.target = null;
      }
      continue;
    }
    if (game.winner) continue;

    // Look for the nearest opponent in plain sight, a few times a second.
    if (now >= b.think) {
      b.think = now + 0.2 + Math.random() * 0.1;
      let best: Fighter | null = null;
      let bestGap = BOT_SIGHT;
      for (const o of opponentsOf(f.id)) {
        const gap = Math.hypot(o.sx - f.x, o.sy - f.y, o.sz - f.z);
        if (gap < bestGap && sees(f, o, gap)) {
          best = o;
          bestGap = gap;
        }
      }
      if ((best?.id ?? null) !== b.target) {
        b.target = best?.id ?? null;
        b.since = now;
      }
      b.distance = bestGap;
    }
    const target = b.target ? get(b.target) : undefined;
    const engaged = !!target && target.alive;

    // Wander from place to place; slow down to fight.
    if (b.s >= b.length - 0.05 && now >= b.routeAt) {
      b.routeAt = now + 0.6;
      for (let tries = 0; tries < 6; tries++) {
        const goal = game.spawns[Math.floor(Math.random() * game.spawns.length)];
        if (Math.hypot(goal.x - f.x, goal.z - f.z) < 4) continue;
        const route = findRoute(world, { x: f.x, y: f.y, z: f.z }, goal);
        if (route && route.points.length > 1 && route.length > 2) {
          b.route = route.points;
          b.length = route.length;
          b.s = 0;
          break;
        }
      }
    }
    let heading: number | null = null;
    if (b.route.length > 1) {
      b.s = Math.min(b.length, b.s + (engaged ? (b.distance < 9 ? 0.5 : 1.8) : 2.4) * dt);
      const p = pointAlong(b.route, b.s);
      const ahead = pointAlong(b.route, b.s + 0.6);
      if (Math.hypot(ahead.x - p.x, ahead.z - p.z) > 0.05) heading = Math.atan2(-(ahead.x - p.x), -(ahead.z - p.z));
      f.x = p.x;
      f.y = p.y;
      f.z = p.z;
    }
    if (engaged && target) heading = Math.atan2(-(target.sx - f.x), -(target.sz - f.z));
    if (heading !== null) f.yaw += turnTo(f.yaw, heading) * (1 - Math.exp(-9 * dt));
    f.pitch = engaged && target ? Math.atan2(target.sy + 1.1 - (f.y + 1.4), Math.max(0.5, b.distance)) : 0;
    f.sx = f.x;
    f.sy = f.y;
    f.sz = f.z;
    f.syaw = f.yaw;

    if (engaged && target && now - b.since > 0.45 && now >= b.nextShot) {
      b.nextShot = now + 0.3 + Math.random() * 0.3;
      const lands = Math.random() < botHitChance(b.distance);
      const from = new THREE.Vector3(f.x - Math.sin(f.yaw) * 0.45, f.y + 1.3, f.z - Math.cos(f.yaw) * 0.45);
      const aim = new THREE.Vector3(target.sx, target.sy + 1.1, target.sz);
      if (!lands) {
        // A miss goes past the target and into whatever is behind.
        aim.x += (Math.random() - 0.5) * 1.4;
        aim.y += (Math.random() - 0.3) * 0.9;
        aim.z += (Math.random() - 0.5) * 1.4;
        const dir = aim.clone().sub(from).normalize();
        aim.copy(from).addScaledVector(dir, wallAt(from, dir));
      }
      emit({ t: "s", by: f.id, a: from.toArray().map(r2), b: aim.toArray().map(r2), c: f.hue });
      if (lands) emit({ t: "h", to: target.id, by: f.id, d: BOT_DAMAGE, hd: 0 });
    }
  }
}

/** One step of the match, every frame. */
export function tick(dt: number) {
  const net = game.net;
  if (!net) return;
  const now = clock();
  const me = game.me;
  const ui = usePlay.getState();

  me.x = me.sx = playerView.position.x;
  me.y = me.sy = playerView.position.y - playerView.eye;
  me.z = me.sz = playerView.position.z;
  _e.setFromQuaternion(playerView.quaternion, "YXZ");
  me.yaw = me.syaw = _e.y;
  me.pitch = _e.x;

  if (game.resetAt && now >= game.resetAt) newRound();

  if (ui.entered) {
    if (!me.alive && !game.winner && now >= game.respawnAt) respawnMe();
    if (game.reloadUntil && now >= game.reloadUntil) {
      game.reloadUntil = 0;
      game.ammo = BLASTER.magazine;
      usePlay.setState({ ammo: game.ammo, reloading: false });
    }
    game.bloom = Math.max(0, game.bloom - dt * 0.05);
    if (game.firing && me.alive && !game.winner && !game.reloadUntil && now >= game.nextShot) {
      if (game.ammo > 0) shoot(now);
      else {
        sfx.empty();
        reload();
      }
    }
  }

  if (isHost()) runBots(dt, now);
  else if (game.brains.size) game.brains.clear();

  // Figures glide between reports; anyone silent for a few seconds has gone.
  const k = 1 - Math.exp(-14 * dt);
  for (const f of game.fighters.values()) {
    if (game.brains.has(f.id)) continue;
    if (now - f.seen > 4) {
      game.fighters.delete(f.id);
      rosterDirty = true;
      continue;
    }
    f.sx += (f.x - f.sx) * k;
    f.sy += (f.y - f.sy) * k;
    f.sz += (f.z - f.sz) * k;
    f.syaw += turnTo(f.syaw, f.yaw) * k;
  }

  if (now - game.lastSend > 0.08) {
    game.lastSend = now;
    const rows = [pack({ ...me, alive: me.alive && ui.entered })];
    for (const b of game.brains.values()) rows.push(pack(b.f));
    net.state(rows);
  }

  if (rosterDirty || now - game.lastSync > 0.3) {
    game.lastSync = now;
    rosterDirty = false;
    const roster: RosterRow[] = [me, ...game.fighters.values()]
      .map((f) => ({ id: f.id, name: f.name, hue: f.hue, kills: f.kills, deaths: f.deaths, bot: f.bot, alive: f.alive, me: f === me }))
      .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    const ids = [...game.fighters.keys()].sort();
    // Messages fade from the list after a few seconds.
    const feed = ui.feed.filter((f) => now - f.at < 7);
    usePlay.setState({ roster, peers: net.peers().length, ...(ids.join() === ui.ids.join() ? {} : { ids }), ...(feed.length === ui.feed.length ? {} : { feed }) });
  }
}

// For the tests that drive two browsers, and for poking at a match from the console.
(window as unknown as { __play?: unknown }).__play = { game, usePlay, join, enter, leave, portrait, clearShot, setScope, CHARACTERS };
