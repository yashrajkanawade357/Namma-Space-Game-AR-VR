import { useState } from "react";
import { localVenue } from "../venue/importGlb";
import type { VenueConfig } from "../venue/types";

export function ImportRoom({ onOpen }: { onOpen: (venue: VenueConfig) => void }) {
  const [file, choose] = useState<File>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState("Y");
  const [scale, setScale] = useState(1);
  return (
    <main className="grid h-full overflow-auto bg-[var(--bg)] px-5 py-10 text-[var(--fg)]">
      <form className="m-auto w-full max-w-lg" onSubmit={async e => {
        e.preventDefault();
        if (!file || busy) return;
        setBusy(true);
        try { onOpen(await localVenue(file, { up, scale })); }
        catch (err) { setError(err instanceof Error ? err.message : "Unable to read this file."); setBusy(false); }
      }}>
        <a href="?" className="text-sm text-[var(--route-fg)]">← Back to the viewer</a>
        <h1 className="display mt-8 text-4xl">Walk your own space</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">Choose a static room or floor with embedded textures. Doorway will find a starting point and map a route.</p>
        <label className="relative mt-6 flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed border-[var(--route)] bg-[var(--surface)] px-5 py-10 text-center focus-within:ring-2"
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files[0]); setError(""); }}>
          <input type="file" accept=".glb" aria-label="Choose GLB" className="absolute inset-0 w-full cursor-pointer opacity-0"
            onChange={e => { choose(e.target.files?.[0]); setError(""); }} />
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="var(--route)" strokeWidth="1.4" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M3 14v6h18v-6"/></svg>
          <strong className="mt-3 max-w-full truncate">{file?.name ?? "Drop a GLB here or choose a file"}</strong>
          <span className="mt-1 text-xs text-[var(--muted)]">{file ? (file.size / 1048576).toFixed(1) + " MB · Choose another" : "Binary glTF 2.0 · Up to 150 MB"}</span>
        </label>
        <div className="my-5 grid grid-cols-2 gap-4 text-sm">
          <label>Model units<select className="mt-1 block w-full rounded-lg bg-[var(--sunk)] p-3" value={scale} onChange={e => setScale(Number(e.target.value))}>
            <option value="1">Metres</option><option value="0.01">Centimetres</option><option value="0.001">Millimetres</option><option value="0.3048">Feet</option>
          </select></label>
          <label>Up axis<select className="mt-1 block w-full rounded-lg bg-[var(--sunk)] p-3" value={up} onChange={e => setUp(e.target.value)}>
            {["Y","Z","X","-Y","-Z","-X"].map(v => <option key={v}>{v}</option>)}
          </select></label>
        </div>
        {error && <p role="alert" className="mb-4 text-sm text-[var(--warn)]">{error}</p>}
        <button className="btn-primary w-full disabled:opacity-50" disabled={!file || busy}>{busy ? "Reading model…" : "Generate walkable space →"}</button>
        <p className="mt-4 text-center text-xs text-[var(--muted)]">Processed on this device. Reloading clears the model.</p>
      </form>
    </main>
  );
}
