// Journeys screen: subtitle, "Latest Special Journey" hero, category cards (All / Season 2 / Season 1 / Special Journeys), season sections.
export const JOURNEYS_CSS = `
.journeys-sub { margin: -2px 0 18px; font-size: 15.5px; line-height: 1.45; color: rgba(244, 247, 245, .9); }
.hero-badge-special { background: rgba(255, 210, 63, .16); border-color: rgba(255, 210, 63, .6); color: #ffd23f; }
.hero-excl { color: rgba(244, 247, 245, .75); }
.hero-badge-special ~ .hero-bottom .hero-date { font-size: 12.5px; }
.jcat-row { display: flex; gap: 8px; margin: 0 -12px 4px; }
.jcat {
  flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 5px; text-align: center;
  padding: 14px 4px 12px; border-radius: 18px; cursor: pointer; font-family: 'Inter', sans-serif;
  color: #f4f7f5; background: rgba(8, 24, 28, .55); border: 2px solid rgba(57, 172, 208, .42);
  transition: border-color .15s, box-shadow .15s, background .15s;
}
.jcat-ic { height: 40px; display: flex; align-items: center; justify-content: center; margin-bottom: 2px; }
.jcat-ic svg { color: #39ACD0; }
.jcat-ic img { height: 38px; width: auto; max-width: 100%; object-fit: contain; pointer-events: none; }
.jcat-label { font-family: 'Poppins', sans-serif; font-weight: 700; font-size: 15px; line-height: 1.15; }
.jcat-sub { font-size: 11.5px; line-height: 1.25; color: rgba(244, 247, 245, .62); }
.jcat-active { border-color: #4fd8f0; background: rgba(57, 172, 208, .12); box-shadow: 0 0 0 1px rgba(79, 216, 240, .35), 0 0 22px rgba(57, 172, 208, .35); }
.jcat-special { border-color: rgba(255, 210, 63, .55); background: rgba(40, 32, 8, .5); }
.jcat-special .jcat-ic svg, .jcat-special .jcat-label { color: #ffd23f; }
.jcat-special.jcat-active { border-color: #ffd23f; background: rgba(255, 210, 63, .1); box-shadow: 0 0 0 1px rgba(255, 210, 63, .35), 0 0 22px rgba(255, 210, 63, .28); }
.jgroup .section-title { margin-top: 26px; }
`;
