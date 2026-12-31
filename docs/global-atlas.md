# Global Atlas — how worldwide routes work

One Van. One World. Endless Journeys.

## What changed
* Pick the Route / Postcards from the Road / Van Atlas accept places anywhere in the world
  (search results follow the app language, `el`/`en`). The maps still **open on Greece**; a
  destination outside Greece only moves the camera once it is chosen, and people can zoom out.
* Routes are planned by `src/journeyplan.js` from routing data:
  * **Road** – OpenRouteService `driving-car`. The request asks for `extra_info: ["waytype"]`; sections the
    router itself marks as *ferry* (waytype 9) become **ferry legs**, so Van → Ferry → Van switches
    (as many as the route needs) come from the data. Bridges and road tunnels are ordinary road sections, never a ferry.
  * **Symbolic sea crossing** – when the router answers “no road/ferry link” (different landmasses, ≥ 1500 km),
    `src/seapath.js` draws a dashed line over open water only, using a bundled land mask
    (Natural Earth 110m via the `world-atlas` npm package → `src/landmask.json`, lazy-loaded only for these journeys).
    It is always labelled *symbolic musical route, not a real ferry timetable*.
  * **Service down / rate-limited** → an indicative dashed straight line (existing behaviour); never a made-up route.
* Existing Greek island journeys (the `FERRY_ISLANDS` registry) keep their current flow untouched.
* Longitudes are unwrapped, so routes crossing the 180th meridian are one continuous line.

## Cost / limits
* No new paid services. OpenRouteService free tier (≈ 2000 requests/day, 40/min): requests are serialised,
  cached in `localStorage` (30 days; “no route” 7 days) and paused for 60 s after an HTTP 429.
* Nominatim: unchanged usage (≥ 3 characters, 900 ms debounce).

## Tests
* `node scripts/tests/test_global_planner.mjs` – planner + sea paths (mock router).
* `python3 scripts/tests/test_global_route_flow.py [name]` – full Pick the Route flow for the 11 mandatory routes
  (+ Samoa, across the 180th meridian). `BASE=http://127.0.0.1:4174` runs it against `vite preview`.
* Regenerate the land mask: `node scripts/build-landmask.mjs <land-110m.json from world-atlas>`.
