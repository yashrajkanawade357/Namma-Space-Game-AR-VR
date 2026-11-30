import { CATEGORIES, type Poi } from "../poi/types";

const symbols = {
  sofa: "M3 7V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2h-1v2H4V7z M1 7h2v3h10V7h2v6h-1v1h-2v-1H4v1H2v-1H1z",
  bed: "M1 3h2v5h11a1 1 0 0 1 1 1v5h-2v-2H3v2H1z M4 5h3v2H4z M8 4h4a2 2 0 0 1 2 2v1H8z",
  dining: "M5 1h6v2H5z M3 4h10v8H3z M0 5h2v6H0z M14 5h2v6h-2z M5 13h6v2H5z",
  table: "M1 5q0-2 2-2h10q2 0 2 2v5H1z M3 10h2v3H3z M11 10h2v3h-2z",
  tv: "M1 2h14v10H1z M3 4v6h10V4z M7 12h2v1h3v1H4v-1h3z",
  clock: "M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1z M7 3v6l4 2 1-1-3-2V3z",
  shelf: "M2 1h2v3h2V2h2v2h4V1h2v14h-2v-2H4v2H2z M4 6v5h2V8h2v3h4V6z",
  stool: "M3 4q0-2 2-2h6q2 0 2 2v5H3z M4 10h8l1 4h-2l-1-3H6l-1 3H3z",
  fan: "M7 6C4 4 5 0 9 1c3 1 1 3 0 5l1 1c4-2 7 0 5 4-2 2-4-1-6-2l-1 1c0 5-4 6-6 3-1-3 3-4 5-5z",
  window: "M1 2h14v12H1z M3 4v8h4V4z M9 4v8h4V4z",
  door: "M2 14V1h11v13h-2V3H6l4 2v10l-5-2V3H4v11z",
  wardrobe: "M2 1h12v14H2z M7.5 2.5v11h1v-11z M5 7v2h1V7z M10 7v2h1V7z",
  desk: "M4 1h8v6H9v1h5v2h-1v4h-2v-4H4v4H2v-4H1V8h6V7H4z M5.5 2.5v3h5v-3z",
  fridge: "M4 1h8q1 0 1 2v10q0 2-1 2H4q-1 0-1-2V3q0-2 1-2z M4 6v1h8V6z M5 9v3h1V9z",
  seats: "M1 2h6v4H1z M9 2h6v4H9z M1 8h6v4H1z M9 8h6v4H9z",
  room: "M1 2h14v12H9v-2h4V4H3v8h3v2H1z",
  place: "M8 1a5 5 0 0 1 5 5c0 3-5 9-5 9S3 9 3 6a5 5 0 0 1 5-5z M8 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
};

const kinds: [RegExp, keyof typeof symbols][] = [
  [/door|entrance$/i,"door"], [/wardrobe|cabinet/i,"wardrobe"], [/window/i,"window"],
  [/fan/i,"fan"], [/clock/i,"clock"], [/shelf/i,"shelf"], [/sofa/i,"sofa"],
  [/footstool/i,"stool"], [/dining table/i,"dining"], [/table|counter/i,"table"],
  [/desk/i,"desk"], [/^bed\b/i,"bed"], [/^tv$|smart board/i,"tv"],
  [/fridge/i,"fridge"], [/seating block/i,"seats"],
];

export function PoiSilhouette({ poi }: { poi: Poi }) {
  const kind = poi.category === "room" ? "room" : kinds.find(([pattern]) => pattern.test(poi.name))?.[1] ?? "place";
  return <g transform="translate(-8 -8)" fill={CATEGORIES[poi.category].color}>
    <path d={symbols[kind]} fillRule="evenodd" stroke="#fffdf7" strokeWidth="2.2" paintOrder="stroke" strokeLinejoin="round"/>
  </g>;
}
