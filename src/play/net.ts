/**
 * The room players share. Browsers link to each other directly (WebRTC); public relays only make the
 * introduction, so the site needs no game server. Everything the game sends is one of two things:
 * "state" (where a player is, many times a second) and "event" (a shot, a hit, a knock-out).
 */
export interface Net {
  /** This browser tab's id in the room. */
  id: string;
  /** True for practice: no room, nobody else. */
  solo: boolean;
  peers(): string[];
  state(data: unknown): void;
  event(data: unknown): void;
  onState(h: (data: unknown, from: string) => void): void;
  onEvent(h: (data: unknown, from: string) => void): void;
  onLeave(h: (id: string) => void): void;
  onError(h: (message: string) => void): void;
  /** Voice chat: turns this player's microphone on or off for the room. Resolves to whether it is now on. */
  voice(on: boolean): Promise<boolean>;
  leave(): void;
}

const noop = () => undefined;

/** Practice: the same interface with nobody on the other end. */
export function solo(): Net {
  return { id: "me", solo: true, peers: () => [], state: noop, event: noop, onState: noop, onEvent: noop, onLeave: noop, onError: noop, voice: async () => false, leave: noop };
}

export async function connect(roomName: string): Promise<Net> {
  // Loaded only when a room is joined, so the walk-through does not carry it.
  const { joinRoom } = await import("trystero");
  // A fresh identity per tab: two tabs on one computer are two players.
  const room = joinRoom({ appId: "doorway-arena/namma-space", identity: "none" }, roomName);
  const self = await room.getSelf();
  const st = room.makeAction("st");
  const ev = room.makeAction("ev");
  const quiet = (p: Promise<void>) => void p.catch(noop);

  // Voice: each player's microphone goes straight to the others, and theirs play here.
  let mic: MediaStream | null = null;
  const heard = new Map<string, HTMLAudioElement>();
  room.onPeerStream((stream, c) => {
    heard.get(c.peerId)?.remove();
    const el = document.createElement("audio");
    el.autoplay = true;
    el.srcObject = stream;
    el.style.display = "none";
    document.body.append(el);
    void el.play().catch(noop);
    heard.set(c.peerId, el);
  });
  room.onPeerLeave((c) => {
    heard.get(c.peerId)?.remove();
    heard.delete(c.peerId);
  });
  // Someone who joins while the microphone is on hears it too.
  room.onUserJoin((c) => {
    if (mic) quiet(room.addStream(mic, { target: c.userId }));
  });
  const voice = async (on: boolean) => {
    if (on && !mic) {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      await room.addStream(mic);
    } else if (!on && mic) {
      room.removeStream(mic);
      mic.getTracks().forEach((t) => t.stop());
      mic = null;
    }
    return !!mic;
  };
  return {
    id: self.peerId,
    solo: false,
    peers: () => Object.keys(room.getPeers()),
    state: (d) => quiet(st.send(d as never)),
    event: (d) => quiet(ev.send(d as never)),
    onState: (h) => void st.onMessage((d, c) => h(d, c.peerId)),
    onEvent: (h) => void ev.onMessage((d, c) => h(d, c.peerId)),
    onLeave: (h) => void room.onPeerLeave((c) => h(c.peerId)),
    onError: (h) =>
      void room.onError((e) => {
        if (e.code === "relay-failed") h("Could not reach the matchmaking relays. Check the connection, or try a phone hotspot.");
        else if (e.code === "peer-connect-failed") h("A player could not be reached directly on this network. A phone hotspot usually fixes it.");
      }),
    voice,
    leave: () => {
      void voice(false).catch(noop);
      heard.forEach((el) => el.remove());
      void room.leave().catch(noop);
    },
  };
}
