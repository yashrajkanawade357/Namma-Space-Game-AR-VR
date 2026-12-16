import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// ?ar=1 opens the AR guide instead of the 3D viewer: a different page on the same venue data, loaded only when asked for.
if (new URLSearchParams(window.location.search).has("ar")) void import("./ar/main");
else
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
