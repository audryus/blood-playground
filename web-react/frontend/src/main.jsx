// The entry point Vite starts from (see index.html).
//
// Two things happen here, in this order:
// 1. The chart hook is registered in `window.__bw_hooks`. When the Blood island draws
//    <div data-bw-hook="chart">, blood-dom looks there first, so the chart comes from this bundle
//    and shares its copy of React. (blood-dom can also import a hook from a URL, with
//    data-bw-hook-src, but a bundle has no separate file to point at.)
// 2. React renders the app into #root.
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import chartHook from "./Chart.jsx";
import "./style.css";

window.__bw_hooks = { ...(window.__bw_hooks ?? {}), chart: chartHook };

createRoot(document.getElementById("root")).render(<App />);
