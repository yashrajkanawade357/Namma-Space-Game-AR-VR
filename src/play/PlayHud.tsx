import { useEffect, useState } from "react";
import { isTouchDevice, useApp } from "../store";
import { playerView } from "../scene/playerView";
import type { VenueConfig } from "../venue/types";
import { invitedRoom } from "./mode";
import { BLASTER, FRAG_LIMIT, FULL_HEALTH, roomCode } from "./rules";
import { MAX_BOTS, chooseCharacter, enter, game, join, leave, reload, rename, setScope, toggleMic, usePlay } from "./engine";
import { CHARACTERS } from "./characters";
import { wakeSound } from "./sound";
import "./play.css";

/** Pictures of the characters, drawn from the models ahead of time so the picker need not download them all. */
const picture = (id: string) => `${import.meta.env.BASE_URL}play/thumbs/${id}.png`;

function CharacterPicker() {
  const model = usePlay((s) => s.model);
  return (
    <div>
      <p className="eyebrow mb-1.5">Your character</p>
      <div className="grid grid-cols-3 gap-2">
        {CHARACTERS.map((c, i) => (
          <button key={c.id} type="button" className="play-char" aria-pressed={i === model} onClick={() => chooseCharacter(i)}>
            <img src={picture(c.id)} alt="" loading="lazy" />
            <b className="block text-[13px]">{c.name}</b>
            <span className="text-[11px] text-[var(--muted)]">{c.blurb}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const CONTROLS: [string, string][] = [
  ["W A S D", "Move"],
  ["Mouse", "Aim"],
  ["Click / Space", "Fire"],
  ["Right click / Z", "Scope"],
  ["R", "Reload"],
  ["T", "Voice on or off"],
  ["Tab", "Scores"],
  ["Esc", "This menu"],
];

function Scores({ compact = false }: { compact?: boolean }) {
  const roster = usePlay((s) => s.roster);
  return (
    <table className="w-full text-left text-[13px]">
      {!compact && (
        <thead className="text-[11px] opacity-70">
          <tr>
            <th className="py-1 font-normal">Player</th>
            <th className="w-12 text-right font-normal">Outs</th>
            <th className="w-12 text-right font-normal">Lost</th>
          </tr>
        </thead>
      )}
      <tbody>
        {roster.map((r) => (
          <tr key={r.id} className={r.me ? "font-semibold" : ""}>
            <td className="py-0.5">
              <i className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: `hsl(${r.hue} 85% 60%)` }} />
              {r.name || "Player"}
              {r.me && " (you)"}
              {r.bot && <span className="ml-1 opacity-60">bot</span>}
            </td>
            <td className="text-right tabular-nums">{r.kills}</td>
            {!compact && <td className="text-right tabular-nums">{r.deaths}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MicButton({ className = "play-btn" }: { className?: string }) {
  const mic = usePlay((s) => s.mic);
  const solo = usePlay((s) => s.solo);
  if (solo) return null;
  return (
    <button type="button" className={className} aria-pressed={mic} onClick={() => void toggleMic()}>
      {mic ? "🎙 Voice on: tap to mute" : "🎙 Talk to the room"}
    </button>
  );
}

/** Before a room: a name, a character, and how to play. */
function Lobby({ venue }: { venue: VenueConfig }) {
  const name = usePlay((s) => s.name);
  const phase = usePlay((s) => s.phase);
  const error = usePlay((s) => s.error);
  const [code, setCode] = useState(invitedRoom);
  const busy = phase === "joining";
  const open = (room: string | null) => {
    wakeSound();
    void join(venue.id, room);
  };
  return (
    <div className="panel pointer-events-auto grid max-h-full w-full max-w-3xl gap-x-6 gap-y-4 overflow-y-auto p-5 sm:grid-cols-2">
      <div>
        <p className="eyebrow">Arena</p>
        <h2 className="display mt-1 text-[22px] leading-tight">Arena match in {venue.name}</h2>
        <p className="mt-2 text-[13px] text-[var(--muted)]">
          Meet friends inside the scan and play a free-for-all. First to {FRAG_LIMIT} knock-outs wins the round.
        </p>
        <label className="mt-4 block text-[12px] text-[var(--muted)]">
          Your name
          <input className="play-input mt-1" value={name} maxLength={16} placeholder="Player" onChange={(e) => rename(e.target.value)} />
        </label>
        {invitedRoom ? (
          <button type="button" className="btn-primary mt-4 w-full" disabled={busy} onClick={() => open(invitedRoom)}>
            {busy ? "Joining…" : `Join room ${invitedRoom}`}
          </button>
        ) : (
          <button type="button" className="btn-primary mt-4 w-full" disabled={busy} onClick={() => open(roomCode())}>
            {busy ? "Opening the room…" : "Create a room"}
          </button>
        )}
        <div className="mt-2 flex gap-2">
          <input
            className="play-input !w-0 flex-1 uppercase tracking-widest"
            value={code}
            maxLength={6}
            placeholder="Room code"
            aria-label="Room code"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          />
          <button type="button" className="play-btn" disabled={busy || code.length < 3} onClick={() => open(code)}>
            Join with code
          </button>
        </div>
        <button type="button" className="play-btn mt-2 w-full" disabled={busy} onClick={() => open(null)}>
          Practice against bots
        </button>
        {/* This panel covers the top bar, so the way out is here too. */}
        <a href={`?venue=${venue.id}`} className="mt-3 inline-block text-[12px] text-[var(--muted)] underline">
          ← Exit the arena
        </a>
        {error && <p className="mt-3 text-[12px] text-[var(--warn)]">{error}</p>}
      </div>
      <div>
        <CharacterPicker />
        <p className="mt-3 text-[11px] text-[var(--muted)]">
          Characters: Trooper, SWAT, Pilot and Astronaut by Quaternius (CC0); Soldier and X Bot from the three.js examples. Rifle by Quaternius (CC0).
        </p>
      </div>
    </div>
  );
}

/** In a room, before stepping into the hall or after pressing Esc. */
function Room({ venue, onEnter }: { venue: VenueConfig; onEnter: () => void }) {
  const room = usePlay((s) => s.room);
  const solo = usePlay((s) => s.solo);
  const peers = usePlay((s) => s.peers);
  const bots = usePlay((s) => s.bots);
  const entered = usePlay((s) => s.entered);
  const error = usePlay((s) => s.error);
  const name = usePlay((s) => s.name);
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}${location.pathname}?venue=${venue.id}&play=${room}`;
  const copy = () => {
    void navigator.clipboard?.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };
  return (
    <div className="panel pointer-events-auto grid max-h-full w-full max-w-3xl gap-x-6 gap-y-4 overflow-y-auto p-5 sm:grid-cols-2">
      <div>
        <p className="eyebrow">{solo ? "Practice" : "Room"}</p>
        {solo ? (
          <h2 className="display mt-1 text-[22px] leading-tight">You against the bots</h2>
        ) : (
          <>
            <h2 className="display mt-1 text-[30px] leading-none tracking-[0.18em]">{room}</h2>
            <p className="mt-2 text-[13px] text-[var(--muted)]">
              {peers === 0 ? "Waiting for friends. Send them the link or the code." : `${peers + 1} players are here.`}
            </p>
            <div className="mt-2 flex gap-2">
              <input className="play-input !w-0 flex-1 text-[12px]" readOnly value={link} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className="play-btn" onClick={copy}>
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          </>
        )}
        <div className="play-glass mt-3 px-3 py-2">
          <Scores />
        </div>
        <label className="mt-3 block text-[12px] text-[var(--muted)]">
          Your name (shown over your head and on the scores)
          <input className="play-input mt-1" value={name} maxLength={16} placeholder="Player" onChange={(e) => rename(e.target.value)} />
        </label>
        <div className="mt-3 flex items-center justify-between text-[13px]">
          <span>
            Bots <span className="text-[var(--muted)]">(set by the host)</span>
          </span>
          <span className="flex items-center gap-2">
            <button type="button" className="play-btn !px-3 !py-1" aria-label="Fewer bots" onClick={() => usePlay.setState({ bots: Math.max(0, bots - 1) })}>
              −
            </button>
            <b className="w-4 text-center tabular-nums">{bots}</b>
            <button type="button" className="play-btn !px-3 !py-1" aria-label="More bots" onClick={() => usePlay.setState({ bots: Math.min(MAX_BOTS, bots + 1) })}>
              +
            </button>
          </span>
        </div>
        {error && <p className="mt-3 text-[12px] text-[var(--warn)]">{error}</p>}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--muted)]">
          <button type="button" className="underline" onClick={leave}>
            Leave {solo ? "practice" : "the room"}
          </button>
          <a href={`?venue=${venue.id}`} className="underline">
            ← Exit the arena
          </a>
        </div>
      </div>
      <div>
        <CharacterPicker />
        <div className="mt-3 flex flex-wrap gap-2">
          <MicButton />
        </div>
        <button type="button" className="btn-primary mt-3 w-full" onClick={onEnter}>
          {entered ? "Back to the match" : "Enter the hall"}
        </button>
        <dl className="mt-3 grid grid-cols-[auto_1fr_auto_1fr] gap-x-3 gap-y-1.5 text-[12px]">
          {CONTROLS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="kbd">{k}</kbd>
              </dt>
              <dd className="self-center">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/** What the player sees during the match. */
function MatchHud({ onMenu }: { onMenu: () => void }) {
  const hp = usePlay((s) => s.hp);
  const ammo = usePlay((s) => s.ammo);
  const reloading = usePlay((s) => s.reloading);
  const alive = usePlay((s) => s.alive);
  const killedBy = usePlay((s) => s.killedBy);
  const feed = usePlay((s) => s.feed);
  const hitToken = usePlay((s) => s.hitToken);
  const hurtToken = usePlay((s) => s.hurtToken);
  const winner = usePlay((s) => s.winner);
  const board = usePlay((s) => s.board);
  const roster = usePlay((s) => s.roster);
  const mic = usePlay((s) => s.mic);
  const scoped = usePlay((s) => s.scoped);
  const solo = usePlay((s) => s.solo);
  const room = usePlay((s) => s.room);
  const touch = isTouchDevice();
  const me = roster.find((r) => r.me);
  const leader = roster[0];
  const fire = (on: boolean) => (e: React.PointerEvent) => {
    e.preventDefault();
    game.firing = on;
  };
  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none">
      {hurtToken > 0 && <div key={"u" + hurtToken} className="play-hurt" />}
      {scoped && alive && <div className="play-scope" />}
      {hitToken > 0 && <div key={"h" + hitToken} className="play-hit" />}

      <div className={"play-glass absolute left-1/2 flex -translate-x-1/2 items-center whitespace-nowrap " + (touch ? "top-2 gap-2 px-2.5 py-1 text-[11px]" : "top-16 gap-3 px-3 py-1.5 text-[12px]")}>
        <span>
          You <b className="tabular-nums">{me?.kills ?? 0}</b>
        </span>
        {leader && !leader.me && (
          <span>
            Leader {leader.name} <b className="tabular-nums">{leader.kills}</b>
          </span>
        )}
        <span className="opacity-70">First to {FRAG_LIMIT}</span>
        {!solo && !touch && <span className="opacity-70">Room {room}</span>}
        {!solo && <span>{mic ? "🎙 on" : "🎙 off (T)"}</span>}
      </div>

      <ul className={"absolute flex flex-col items-end gap-1 " + (touch ? "right-2 top-[6.6rem] max-w-[60%] text-[11px]" : "right-3 top-72 text-[12px]")}>
        {feed.map((f) => (
          <li key={f.key} className={"play-glass px-2 py-1 " + (f.mine ? "!border-[rgb(79_230_255/0.7)]" : "")}>
            {f.text}
          </li>
        ))}
      </ul>

      {/* On a phone the thumbs own the bottom of the screen, so health and ammunition sit in the top corners. */}
      <div className={"play-glass absolute " + (touch ? "left-2 top-11 w-28 px-2 py-1" : "bottom-4 left-4 w-44 px-3 py-2")}>
        <div className="flex items-baseline justify-between text-[11px] opacity-80">
          <span>Health</span>
          <b className="text-[15px] tabular-nums">{hp}</b>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/15">
          <div className="h-full rounded" style={{ width: `${(hp / FULL_HEALTH) * 100}%`, background: hp > 35 ? "#4fe6a0" : "#ff5a4f" }} />
        </div>
      </div>

      <div className={"play-glass absolute text-right " + (touch ? "right-2 top-11 px-2 py-1" : "bottom-4 right-4 px-3 py-2")}>
        <div className="text-[11px] opacity-80">{reloading ? "Reloading" : "Rifle"}</div>
        <div className="tabular-nums">
          <b className="text-[22px]" style={{ color: ammo <= 6 ? "#ff8a7a" : undefined }}>{ammo}</b>
          <span className="opacity-60"> / {BLASTER.magazine}</span>
        </div>
      </div>

      {touch && (
        <div className="pointer-events-auto absolute bottom-5 right-4 flex items-end gap-3">
          <div className="flex flex-col gap-2">
            <button type="button" className="play-glass px-3 py-2 text-[12px]" aria-pressed={scoped} onClick={() => setScope(!scoped)}>
              {scoped ? "Scope off" : "Scope"}
            </button>
            <button type="button" className="play-glass px-3 py-2 text-[12px]" onClick={() => reload()}>
              Reload
            </button>
          </div>
          <button type="button" className="play-fire" onPointerDown={fire(true)} onPointerUp={fire(false)} onPointerCancel={fire(false)} onPointerLeave={fire(false)}>
            FIRE
          </button>
        </div>
      )}
      <div className="pointer-events-auto absolute left-1/2 top-11 flex -translate-x-1/2 gap-2 whitespace-nowrap">
        {touch && (
          <button type="button" className="play-glass px-3 py-1 text-[12px]" onClick={onMenu}>
            Menu
          </button>
        )}
        {touch && !solo && <MicButton className="play-glass px-3 py-1 text-[12px]" />}
      </div>

      {(board || winner) && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="play-glass w-72 px-4 py-3">
            {winner && <p className="mb-2 text-center text-[18px] font-semibold">{winner} wins the round</p>}
            <Scores />
            {winner && <p className="mt-2 text-center text-[11px] opacity-70">Next round in a moment</p>}
          </div>
        </div>
      )}

      {!alive && !winner && (
        <div className="play-out absolute inset-0 grid place-items-center">
          <div className="text-center text-white">
            <p className="text-[22px] font-semibold">Knocked out{killedBy ? ` by ${killedBy}` : ""}</p>
            <p className="mt-1 text-[13px] opacity-80">Back in the hall in a moment</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PlayHud({ venue, canvas }: { venue: VenueConfig; canvas: HTMLCanvasElement | null }) {
  const phase = usePlay((s) => s.phase);
  const entered = usePlay((s) => s.entered);
  const loading = useApp((s) => s.loading);
  const view = useApp((s) => s.view);
  const [menu, setMenu] = useState(true);

  // No fly-through before a match: straight to the eyes.
  useEffect(() => {
    if (loading || view !== "intro") return;
    playerView.flying = false;
    useApp.setState({ view: "walk" });
  }, [loading, view]);

  // The walker holds still while a panel is up.
  useEffect(() => {
    useApp.setState({ helpOpen: menu });
  }, [menu]);

  // Esc (which also frees the mouse) brings the room panel back.
  useEffect(() => {
    const onLock = () => {
      if (!document.pointerLockElement && !useApp.getState().mouseLockRefused) setMenu(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") setMenu(true);
    };
    document.addEventListener("pointerlockchange", onLock);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerlockchange", onLock);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (phase !== "room") setMenu(true);
  }, [phase]);

  if (loading || view !== "walk") return null;

  const onEnter = () => {
    wakeSound();
    enter();
    setMenu(false);
    useApp.setState({ helpOpen: false });
    if (!isTouchDevice()) canvas?.requestPointerLock?.()?.catch?.(() => useApp.setState({ mouseLockRefused: true }));
  };

  return (
    <>
      {phase === "room" && entered && <MatchHud onMenu={() => setMenu(true)} />}
      {menu && (
        <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-[var(--scrim)] p-4">
          {phase === "room" ? <Room venue={venue} onEnter={onEnter} /> : <Lobby venue={venue} />}
        </div>
      )}
    </>
  );
}
