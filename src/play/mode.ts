/**
 * ?play opens the venue as an arena: visitors in the same room see each other and play a
 * free-for-all blaster match in the scanned space. ?play=CODE names the room to join.
 */
const params = new URLSearchParams(window.location.search);

export const playing = params.has("play");

/** The room named in the invite link, if any. */
export const invitedRoom = (params.get("play") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
