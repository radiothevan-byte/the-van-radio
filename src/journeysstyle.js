// Journeys screen: subtitle, "Latest Special Journey" hero, category cards (All / Season 2 / Season 1 / Special Journeys), season sections.
export const JOURNEYS_CSS = `
.journeys-sub { margin: -2px 0 18px; font-size: 15.5px; line-height: 1.45; color: rgba(244, 247, 245, .9); }
.hero-badge-special { background: rgba(255, 210, 63, .16); border-color: rgba(255, 210, 63, .6); color: #ffd23f; }
.hero-excl { color: rgba(244, 247, 245, .75); }
.hero-badge-special ~ .hero-bottom .hero-date { font-size: 12.5px; }
.jcat-row { display: flex; gap: 8px; margin: 0 -12px 4px; }
.jcat {
  --jc-bg: linear-gradient(180deg, rgb(8, 40, 46), rgb(5, 34, 40));
  flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px; text-align: center;
  padding: 14px 4px 12px; border-radius: 18px; cursor: pointer; font-family: 'Inter', sans-serif;
  color: #fff; background: var(--jc-bg); border: 1.5px solid #669fa8;
  transition: border-color .15s, box-shadow .15s, filter .15s;
}
.jcat-ic { height: 40px; display: flex; align-items: center; justify-content: center; margin-bottom: 2px; }
.jcat-ic svg { color: #39ACD0; }
.jcat-ic img { height: 40px; width: auto; max-width: 100%; object-fit: contain; pointer-events: none; }
.jcat-label { font-family: 'Inter', sans-serif; font-weight: 700; font-size: 15.5px; line-height: 1.12; letter-spacing: -.01em; }
.jcat-sub { font-size: 12px; line-height: 1.28; color: rgba(255, 255, 255, .92); }
/* the three cards are drawn after the supplied design: Season 1 = single light border, Season 2 = brighter teal with a double border, Special = olive with a gold double border */
.jcat-s2 { --jc-bg: linear-gradient(180deg, rgb(1, 36, 42) 0%, rgb(3, 46, 51) 100%); border: 1.5px solid #48abb1; box-shadow: inset 0 0 0 3px rgb(2, 36, 42), inset 0 0 0 4px rgba(35, 100, 106, .95); }
.jcat-special { --jc-bg: linear-gradient(180deg, rgb(27, 42, 35) 0%, rgb(20, 35, 28) 55%, rgb(9, 19, 21) 100%); border: 1.5px solid #a6a360; box-shadow: inset 0 0 0 3px rgb(20, 33, 27), inset 0 0 0 4px rgba(120, 112, 58, .95); }
.jcat-special .jcat-label { color: #fff; }
.jcat-active { border-color: #4fd8f0; filter: brightness(1.12); box-shadow: 0 0 0 1px rgba(79, 216, 240, .45), 0 0 22px rgba(57, 172, 208, .45); }
.jcat-s2.jcat-active { box-shadow: inset 0 0 0 3px rgb(2, 36, 42), inset 0 0 0 4px rgba(79, 216, 240, .8), 0 0 22px rgba(57, 172, 208, .45); }
.jcat-special.jcat-active { border-color: #ffd23f; box-shadow: inset 0 0 0 3px rgb(20, 33, 27), inset 0 0 0 4px rgba(255, 210, 63, .8), 0 0 22px rgba(255, 210, 63, .32); }
.jgroup .section-title { margin-top: 26px; }
`;
