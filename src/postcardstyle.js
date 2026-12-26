// The open postcard (Atlas grid -> opened card, the map panel and shared links) in the "Postcards from the Road"
// look: airmail border, aged paper, the lettering and the van stamp from the brand artwork, the photo as a taped print.
// Presentation only — the markup (photo, stamp, place, message, song, listen, signature) is unchanged.
// Injected after REDESIGN_CSS so it wins over the older paper styling.
const NOISE = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .45 0 0 0 0 .32 0 0 0 0 .15 0 0 0 .2 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

export const POSTCARD_CSS = `
.pcard {
  --pc-navy: #1b2e4b; --pc-red: #b0302a;
  position: relative; color: var(--pc-navy); border: 14px solid transparent; border-radius: 22px; padding: 10px 10px 4px; margin: 6px 0 14px;
  background:
    ${NOISE} padding-box,
    radial-gradient(130% 90% at 50% 35%, #f4e8cb 0%, #ebd9b0 68%, #dcc698 100%) padding-box,
    repeating-linear-gradient(-45deg, #2f4f80 0 9px, #efe0bd 9px 18px, #b23a30 18px 27px, #efe0bd 27px 36px) border-box;
  box-shadow: 0 16px 36px rgba(0, 0, 0, .55), inset 0 0 26px rgba(120, 80, 30, .22);
}
.pcard::before {
  content: ""; display: block; width: calc(100% - 84px); aspect-ratio: 513 / 214; margin: 2px 0 10px;
  background: url(/share-art/postcards-title.png) left center / contain no-repeat;
}
.pcard .pcard-stamp-wrap { position: absolute; top: 6px; right: 4px; float: none; width: 74px; height: 92px; margin: 0; z-index: 2; }
.pcard .pcard-stamp {
  right: 0; top: 0; width: 70px; height: 86px; padding: 5px; transform: rotate(3deg);
  background: radial-gradient(circle at 5px 5px, transparent 3px, #f7ecd0 3.3px) -5px -5px / 10px 10px;
  filter: drop-shadow(0 2px 3px rgba(60, 35, 10, .4));
}
.pcard .pcard-stamp-in { background: url(/share-art/van-stamp.jpg) center / cover; border: 1.5px solid rgba(255, 250, 235, .85); outline: none; border-radius: 0; }
.pcard .pcard-stamp-in > * { display: none; }
.pcard .pcard-postmark { left: -30px; top: 50px; width: 74px; height: 46px; color: rgba(27, 46, 75, .5); transform: rotate(-8deg); }
/* the photo: a taped print with a white border */
.pcard-front { position: relative; margin: 6px 4px 20px; padding: 8px 8px 20px; background: #fffdf6; border-radius: 3px; transform: rotate(-1.1deg); box-shadow: 0 8px 18px rgba(40, 25, 5, .42); }
.pcard-front::before, .pcard-front::after {
  content: ""; position: absolute; width: 62px; height: 20px; background: rgba(214, 190, 140, .9); box-shadow: 0 1px 3px rgba(0, 0, 0, .25);
}
.pcard-front::before { left: -16px; top: 6px; transform: rotate(-38deg); }
.pcard-front::after { right: -16px; bottom: 8px; transform: rotate(-38deg); }
.pcard-front .atlas-entry-photo { border-radius: 0; background: #d9d2c0; }
.pcard-back { border-top: 0; padding: 4px 4px 12px; }
.pcard-front + .pcard-back { margin-top: 0; }
.pcard .pcard-place { color: var(--pc-navy); }
.pcard .pcard-msg { color: var(--pc-navy); font-style: italic; font-weight: 600; font-size: 15px; line-height: 1.6; }
.pcard .pcard-song { background: none; border-left: 0; border-top: 2px dotted rgba(27, 46, 75, .45); border-radius: 0; padding: 12px 2px 4px; margin-top: 10px; }
.pcard .pcard-label { color: var(--pc-navy); letter-spacing: .12em; }
.pcard .pcard-value { color: var(--pc-navy); font-weight: 600; }
.pcard .pcard-song .pcard-listen { border-top: 2px dotted rgba(27, 46, 75, .45); }
.pcard .pcard-sign { color: var(--pc-navy); font-weight: 700; display: block; width: fit-content; margin: 8px 0 0 auto; padding: 0 2px 3px; border-bottom: 3px solid rgba(176, 48, 42, .8); border-radius: 0 0 40% 40% / 0 0 4px 4px; }
`;
