/* Zeichnungen von Eule, Schneemann und Katze. Jeder bewegliche Teil ist eine Gruppe mit Klasse und eigenem Drehpunkt, bewegt werden sie in tiere.js. Alle drei im selben Maßstab, der Boden liegt bei y = 341 */
import { html } from './ui.js';

const T = (c, x, y, k) => html`<g class=${c.split(' ').map((x) => 't-' + x).join(' ')} style=${`transform-origin:${x}px ${y}px`}>${k}</g>`;
const R = '#7c3b3b', S = '#b8765f', M = '#f1e8e3';      // Wolle, Streifen, Bommel und Pelz
const streifen = (l, w = 7) => html`<path d=${l} stroke=${S} stroke-width=${w} />`;
/* Schatten auf dem Rand, auf dem sie stehen. Er bleibt liegen, wenn die Figur springt */
const boden = (x, r = 92) => html`<g class="t-boden" style=${`transform-origin:${x}px 341px`}><ellipse cx=${x} cy="341" rx=${r} ry="10" /></g>`;

let nr = 0;
const eule = () => { const id = 'ek' + ++nr; return html`${boden(122)}${T('alles', 125, 341, html`
  ${T('fluegel2', 202, 242, html`<path d="M190 238C210 238 223 260 220 284 216 299 208 305 201 305 184 290 178 262 180 246Z" fill="#7d6658" />`)}
  <path d="M40 298C24 303 11 311 11 318 20 328 48 325 70 318Z" fill="#8a7264" />
  ${T('fuss1', 86, 330, html`<path d="M65 340C69 333 79 334 86 330 96 328 102 334 106 341 96 345 72 343 65 340Z" fill="#84634f" />`)}${T('fuss2', 166, 330, html`<path d="M147 340C153 333 160 329 168 330 176 331 182 335 183 341 172 345 153 344 147 340Z" fill="#84634f" />`)}
  <path d="M52 210C40 245 38 294 62 320 78 336 98 338 130 338 170 339 196 323 207 297 217 270 216 240 203 215Z" fill="#7d6658" /><path d="M116 240C114 274 101 300 64 319 80 334 98 336 130 336 169 337 194 321 205 296 213 274 212 250 205 232Z" fill="#f4e7da" class="ohne" /><path d="M205 296C194 321 169 337 130 336 98 336 80 334 64 319 90 326 160 330 205 296Z" fill="#dfcfc4" class="ohne" />
  ${T('fluegel', 66, 246, html`<path d="M46 238C30 262 17 285 17 303L25 301C36 311 62 309 78 298 98 284 105 264 104 244Z" fill="#765f52" /><path d="M34 300C52 288 66 288 79 280" />`)}
  ${T('kopf', 138, 206, html`<path d="M182 130C194 121 204 112 209 116 211 125 205 135 199 139Z" fill="#8c7566" /><path d="M84 144C68 151 58 154 53 157 54 165 64 165 74 161Z" fill="#8c7566" />
    <clipPath id=${id}><path d="M55 204C51 182 58 160 64 148L112 112 196 122C213 138 222 166 220 184 221 202 204 216 140 215 80 214 58 212 55 204Z" /></clipPath><path d="M55 204C51 182 58 160 64 148L112 112 196 122C213 138 222 166 220 184 221 202 204 216 140 215 80 214 58 212 55 204Z" fill="#8c7566" />
    <g clip-path=${`url(#${id})`}>${T('gesicht', 145, 170, html`<path class="ohne" d="M156 166C150 147 136 144 118 144 96 144 85 156 85 173 85 193 102 203 122 204 150 212 186 202 200 188 210 168 204 134 182 134 164 134 159 148 156 166Z" fill="#f6eadf" />
      <g class="auf">${T('augen', 148, 168, html`<path class="voll" d="M103 160L138 163C140 177 133 189 120 189 107 189 100 175 103 160Z" /><path class="voll" d="M167 159L190 146C197 159 194 180 181 180 171 180 164 169 167 159Z" /><circle class="licht" cx="127" cy="168" r="4.500" /><circle class="licht" cx="177" cy="161" r="4.500" />`)}<path d="M94 158L140 163M166 160L195 144" class="dick" /></g>
      <g class="staunt"><ellipse class="voll" cx="120" cy="170" rx="19" ry="21" /><ellipse class="voll" cx="181" cy="163" rx="16" ry="20" /><circle class="licht" cx="127" cy="163" r="6" /><circle class="licht" cx="187" cy="156" r="5.500" /></g>
      <path class="froh dick" d="M104 177C110 163 130 163 137 177M168 170C172 157 188 156 194 167" /><path class="lider dick" d="M101 171C110 181 130 181 139 171M166 165C173 174 188 173 195 162" />
      <path d="M157 172C163 173 167 181 161 188 155 187 150 181 152 177 153 174 155 172 157 172Z" fill="#c2925f" stroke-width="4" />`)}</g>
    ${T('muetze', 124, 132, html`${T('bommel', 90, 76, html`<path d="M76 85C62 79 55 67 63 58 57 47 65 42 72 44 76 31 89 29 93 33 100 23 113 29 114 35 125 30 132 42 130 45 138 55 130 63 128 67Z" fill=${M} />`)}<path d="M60 132C62 92 90 63 122 63 150 63 171 80 181 99L150 112Z" fill=${R} /><path class="ohne" d="M68 110C74 88 96 70 120 69 100 76 80 92 74 112Z" fill="#a4595c" />${streifen('M80 101C104 86 138 80 160 86', 6)}<path d="M61 127C90 108 140 95 183 95 190 100 195 110 197 119 150 124 100 134 61 152 51 150 52 132 61 127Z" fill="#7a3939" /><path d="M66 139C96 120 142 109 187 109" stroke=${S} stroke-width="6" stroke-dasharray="17 5" stroke-linecap="butt" />`)}`)}
  ${T('ende', 162, 252, html`<path d="M141 248L184 246 188 311C186 319 178 318 176 311 174 319 166 319 164 312 162 320 153 320 152 312 150 320 138 320 137 312Z" fill="#743737" />${streifen('M143 277L183 275', 8)}`)}
  <path d="M52 204C90 214 170 213 216 193 225 200 224 211 221 218 227 227 218 236 205 241 170 256 130 257 96 249 76 244 56 240 47 244L40 250C30 240 35 228 42 222 38 211 44 204 52 204Z" fill=${R} />${streifen('M71 212C69 222 68 232 68 239M105 215L103 246M141 216L140 250M176 212L180 246M206 202L212 233')}`)}`; };

const schneemann = () => html`${boden(348, 96)}${T('alles', 348, 341, html`
  ${T('arm1', 279, 239, html`<path class="ast" d="M279 239L254 214 250 199M254 214L240 210" />`)}${T('arm2', 415, 224, html`<path class="ast" d="M415 224L437 192 440 166M437 192L457 178" />`)}
  ${T('rumpf', 348, 341, html`<path class="kalt" d="M286 220C265 240 253 272 254 300 256 318 265 332 280 340L411 340C433 322 443 300 443 278 442 248 425 224 406 208Z" fill="#dedae4" /><ellipse class="ohne" cx="343" cy="278" rx="76" ry="58" fill="#faf5f2" /><circle class="voll" cx="348" cy="256" r="9" /><circle class="voll" cx="350" cy="290" r="9" />`)}
  ${T('ende', 380, 222, html`<path d="M358 224L398 216 416 268C416 275 380 283 371 282Z" fill="#743737" />${streifen('M364 228L399 221M369 250L406 241', 8)}`)}
  ${T('kopf', 338, 196, html`<g transform="rotate(-4 334 150)"><ellipse class="kalt" cx="334" cy="150" rx="70" ry="48" fill="#dedae4" /><ellipse class="ohne" cx="332" cy="151" rx="58" ry="40" fill="#faf5f2" /></g>
    <ellipse class="ohne" cx="288" cy="168" rx="11" ry="6" fill="#eebfb6" opacity=".7" /><ellipse class="ohne" cx="377" cy="159" rx="10" ry="6" fill="#eebfb6" opacity=".7" />
    <g class="auf">${T('augen', 334, 145, html`<ellipse class="voll" cx="303" cy="150" rx="9" ry="10.500" /><ellipse class="voll" cx="365" cy="139" rx="9" ry="10.500" /><circle class="licht" cx="306" cy="146" r="3" /><circle class="licht" cx="368" cy="135" r="3" />`)}</g><g class="staunt"><circle class="voll" cx="303" cy="149" r="12" /><circle class="voll" cx="365" cy="138" r="12" /><circle class="licht" cx="307" cy="144" r="4" /><circle class="licht" cx="369" cy="133" r="4" /></g><path class="froh dick" d="M294 154C298 144 309 144 313 153M356 143C360 133 371 133 375 142" /><path class="lider dick" d="M293 151C298 158 308 158 313 151M355 140C360 147 370 147 375 140" />
    <path class="mund" d="M324 169C331 177 345 176 353 165" /><ellipse class="oh voll" cx="339" cy="175" rx="7" ry="8" />
    ${T('nase', 338, 154, html`<path d="M325 154C325 147 333 143 339 145L354 148C358 151 354 154 350 156L339 164C332 166 325 161 325 154Z" fill="#dc9650" stroke-width="4" />`)}
    ${T('muetze', 332, 112, html`${T('bommel', 408, 88, html`<circle class="kalt" cx="425" cy="109" r="23" fill=${M} />`)}<path d="M276 84C300 50 320 23 346 21 374 22 398 46 419 88L404 95 388 86Z" fill="#8a4141" /><path class="ohne" d="M294 68C312 44 330 29 347 27 332 38 314 52 304 68Z" fill="#b0626a" /><path d="M346 45C366 56 382 72 390 88" stroke-width="4" /><path class="kalt" d="M266 151C252 145 253 118 262 105 276 78 310 69 334 70 366 72 392 90 399 118 403 126 401 132 397 131 380 109 350 108 330 110 300 114 276 126 266 151Z" fill=${M} />`)}`)}
  <path d="M281 192C310 200 360 188 398 176 407 176 409 188 405 193 415 201 412 212 400 215 360 227 310 233 284 226 275 222 276 212 280 207 275 202 275 194 281 192Z" fill=${R} />${streifen('M297 199C294 207 296 215 294 223M322 199C320 208 324 216 322 225M345 197C344 206 350 212 351 221M371 190C370 198 376 204 377 213M391 184C392 192 398 198 400 206')}${last()}`)}${zzz()}`;

const katzenkopf = () => T('kopf', 548, 212, html`<path d="M486 212C477 204 475 197 480 194 472 190 469 184 472 181 477 178 480 175 480 172 473 168 476 163 482 164 490 154 498 142 506 137 503 118 514 98 528 87 541 96 547 109 552 119 571 117 588 124 600 135 612 132 630 130 638 131 643 134 640 160 622 185 624 195 622 203 616 215 590 224 520 224 486 212Z" fill="#dcae86" />
    <path class="ohne" d="M508 172C522 164 536 158 545 144 555 135 561 140 562 147 562 162 573 174 586 187 580 200 589 208 590 217 560 223 516 220 488 210 482 202 492 194 508 172Z" fill="#fbf0e6" />
    <path class="ohne" d="M513 128C513 114 520 101 528 94 533 104 535 113 536 122Z" fill="#efb5a4" /><path class="ohne" d="M607 149L635 137C637 154 630 168 622 178 619 166 616 157 607 149Z" fill="#efb5a4" />
    <path d="M544 125L546 139M563 124L559 141M584 131L573 145M486 170L499 173M484 181L498 180M614 195L600 193M612 206L599 201" stroke="#b98a66" stroke-width="7" />
    <path class="froh dick" d="M505 161C512 151 526 153 531 168M561 177C570 168 585 170 593 183" />
    <g class="auf">${T('augen', 548, 168, html`<ellipse class="voll" cx="518" cy="162" rx="9.500" ry="11.500" /><ellipse class="voll" cx="577" cy="175" rx="9.500" ry="11.500" /><circle class="licht" cx="521" cy="157" r="3.800" /><circle class="licht" cx="580" cy="170" r="3.800" />`)}</g>
    <g class="staunt"><circle class="voll" cx="518" cy="161" r="13" /><circle class="voll" cx="577" cy="174" r="13" /><circle class="licht" cx="522" cy="155" r="5" /><circle class="licht" cx="581" cy="168" r="5" /></g><path class="lider dick" d="M507 164C512 171 523 172 528 167M566 177C571 184 582 185 588 180" />
    <ellipse class="ohne" cx="503" cy="181" rx="9" ry="5" fill="#eeb0a0" opacity=".6" /><ellipse class="ohne" cx="589" cy="197" rx="9" ry="5" fill="#eeb0a0" opacity=".6" />
    <ellipse class="ohne" cx="542" cy="175" rx="5.500" ry="4" fill="#cc8571" /><path d="M530 180C532 187 540 186 541 180 542 188 550 191 555 185" stroke-width="4" />`);
const katzenschal = (kurz) => html`${!kurz && T('ende', 570, 256, html`<path d="M549 256L590 252 604 319C601 328 566 331 559 329Z" fill="#743737" />${streifen('M556 280L594 273M561 302L598 295', 7)}`)}<path d="M488 208C520 219 580 222 616 212 623 220 622 229 619 233 627 241 624 249 614 253 590 263 520 261 488 251 476 245 478 232 484 228 479 219 482 210 488 208Z" fill=${R} />${streifen('M502 217L498 247M530 220L526 253M558 222L558 255M586 221L590 252M610 218L615 244')}`;
const pfote = (x, y, r = 14) => html`<ellipse cx=${x} cy=${y} rx=${r} ry="8.500" fill="#fdf5ee" />`;
const katze = () => html`${boden(566, 98)}${T('alles', 560, 341, html`<g class="sitzt">
    ${T('schwanz', 628, 332, html`<path d="M618 340C650 346 673 331 676 312 677 296 665 287 656 288 645 290 647 302 648 307 646 314 641 318 630 318Z" fill="#dcae86" />${html`<path d="M656 313L670 316M648 329L658 338" stroke="#b98a66" stroke-width="7" />`}`)}
    ${T('rumpf', 560, 341, html`<path d="M487 244C470 270 467 300 474 318 480 332 490 339 500 341L628 341C646 325 646 300 638 283 632 266 626 256 616 246Z" fill="#dcae86" /><path class="ohne" d="M494 250C492 276 502 292 507 308L510 338 541 338C541 318 552 290 552 254Z" fill="#fbf0e6" />
      <path d="M612 270L630 278M616 294L637 298M612 318L636 320" stroke="#b98a66" stroke-width="8" />${pfote(580, 335, 17)}${pfote(550, 335.500, 15)}<path d="M553 290C545 304 541 318 540 330" stroke-width="4" />${pfote(524, 336, 13)}`)}
    <g class="oben">${katzenschal()}${katzenkopf()}</g>
    ${T('pfote', 489, 276, html`<path class="ohne" d="M484 262C472 284 472 312 486 332L511 334C511 316 506 298 498 282Z" fill="#dcae86" /><path d="M474 300C475 314 479 326 487 333M497 281C506 298 511 316 511 332" stroke-width="4" /><path d="M481 306L494 308" stroke="#b98a66" stroke-width="7" />${pfote(499, 335)}`)}
  </g><g class="gang">
    ${T('schwanz2', 494, 268, html`<path d="M506 272C466 268 450 230 464 198 470 186 490 190 486 204 478 226 492 238 512 244Z" fill="#dcae86" />`)}
    ${T('bein b1', 522, 304, html`<path d="M512 296L532 296 531 330 513 330Z" fill="#c4966f" />${pfote(523, 334, 12)}`)}${T('bein b2', 610, 304, html`<path d="M600 296L620 296 619 330 601 330Z" fill="#c4966f" />${pfote(612, 334, 12)}`)}
    <path d="M490 256C480 284 486 312 506 320L604 320C626 306 626 262 606 246 572 236 508 238 490 256Z" fill="#dcae86" /><path d="M516 250L518 268M538 246L539 266M560 246L560 262" stroke="#b98a66" stroke-width="8" /><path class="ohne" d="M520 317C545 306 580 306 604 317Z" fill="#fbf0e6" />
    ${T('bein b3', 502, 304, html`<path d="M490 292L514 296 512 330 492 330Z" fill="#dcae86" />${pfote(503, 334, 13)}`)}${T('bein b4', 590, 304, html`<path d="M578 296L602 296 600 330 580 330Z" fill="#dcae86" />${pfote(592, 334, 13)}`)}
    <g transform="translate(166 86) scale(.8)">${katzenschal(true)}${katzenkopf()}</g>
  </g>${katzeLiegt()}`)}`;

/* Schlafende Katze: Kopf auf den Pfoten, Schwanz vor den Hinterbeinen */
const katzeLiegt = () => html`<g class="liegt">${T('atem', 600, 341, html`<path d="M500 341C488 300 530 258 596 256 662 254 698 292 692 326 690 338 682 341 672 341Z" fill="#dcae86" /><path d="M592 262L596 282M618 260L619 280M643 268L638 286" stroke="#b98a66" stroke-width="8" /><path d="M632 336C614 312 630 284 662 288" />`)}
  ${T('schweif', 684, 318, html`<path d="M690 300C706 332 690 345 660 345L596 345C580 344 580 326 597 326L650 326C664 326 668 318 670 308Z" fill="#dcae86" /><path d="M662 330L664 341M636 329L637 341" stroke="#b98a66" stroke-width="7" />`)}
  ${pfote(476, 334, 18)}${pfote(512, 336, 18)}${T('liegk', 540, 320, html`<path d="M548 262C584 274 590 312 566 330" stroke="#46302b" stroke-width="34" /><path d="M548 262C584 274 590 312 566 330" stroke=${R} stroke-width="23" /><path d="M566 268L558 279M590 294L575 297" stroke=${S} stroke-width="7" /><g transform="translate(106 162) scale(.74)">${katzenkopf()}</g>`)}</g>`;
/* Die Eule schläft auf dem Arm des Schneemanns: Sie ist ein Teil von ihm und macht jede Bewegung mit */
const last = () => T('last', 470, 214, html`<path class="ast" d="M412 226L524 212M462 220L478 200M500 215L518 194" />${T('wiegt', 486, 214, html`<g transform="translate(423.500 45) scale(.5)" stroke-width="9">${eule()}</g>`)}`);
const zzz = () => html`<g class="zzz">${[0, 1, 2].map((i) => html`<path class="z" style=${`animation-delay:${i * 1.6}s`} d="M352 168H368L352 186H368" />`)}</g>`;

/* Zeichnung und linker Rand. Jede ist 240 breit und 330 hoch, oben beginnt sie bei y = 16 */
export const FIGUR = { eule: [eule, -2], schneemann: [schneemann, 228], katze: [katze, 450] };
/* Kleine Dinge, die beim Bewegen kurz auftauchen, um den Nullpunkt gezeichnet */
export const DING = {
  herz: html`<path d="M0 16C-26-4-14-24 0-10 14-24 26-4 0 16Z" fill="#d98a94" stroke-width="4" />`,
  flocke: html`<path class="flocke" d="M0-12V12M-10-6L10 6M10-6L-10 6" />`,
  feder: html`<path d="M0-16C12-8 10 10 0 18-10 10-12-8 0-16ZM0-6V24" fill="#8c7566" stroke-width="4" />`,
  stern: html`<path d="M0-16L5-5 16-4 8 4 10 16 0 10-10 16-8 4-16-4-5-5Z" fill="#dfbd93" stroke="none" />`,
  ball: html`<circle class="kalt" r="15" fill="#f6f2f4" />`,
  wolle: html`<circle r="25" fill="#7c3b3b" /><path d="M-20-6C-6-16 10-14 21-6M-23 8C-8-4 10-2 22 8M-8 22C-14 6-8-14 4-23" stroke="#b8765f" stroke-width="4" />`,
  nase: html`<path d="M-13 1C-13-7-5-11 1-9L16-6C20-3 16 0 12 2L1 10C-6 12-13 8-13 1Z" fill="#dc9650" stroke-width="4" />`,
  schnee: html`<path class="schnee" d="M-42 3C-38-8-26-11-18-9-10-19 8-19 14-10 26-14 38-8 42 3Z" />`,
  zweig: html`<path class="ast" d="M-26 6L24-6M4-1L16-20M-8 2L-14-12" />`,
  punkt: html`<circle r="5" fill="#b9cbe0" stroke="none" />`,
};
export const Figur = ({ art }) => { const [F, x] = FIGUR[art]; return html`<svg viewBox="0 0 240 330"><g transform=${`translate(${-x} -16)`}>${F()}</g></svg>`; };
/* Der kleine Schneemann, den sie zusammen bauen. Teile erscheinen erst mit der Klasse an */
const m = (c, x, y, k) => html`<g class=${'m-' + c} style=${`transform-origin:${x}px ${y}px`}>${k}</g>`;
export const Mini = () => html`<svg viewBox="0 0 120 150" aria-hidden="true">
  ${m('a1', 30, 98, html`<path class="ast" d="M32 100L8 78M16 85L6 92" />`)}${m('a2', 90, 98, html`<path class="ast" d="M88 100L112 76M104 84L115 90" />`)}
  ${m('k1', 60, 146, html`<circle class="kalt" cx="60" cy="110" r="36" fill="#dedae4" /><circle class="ohne" cx="57" cy="107" r="29" fill="#faf5f2" />${m('r1 an', 60, 110, html`<path d="M44 92C52 86 62 88 66 92M70 124C76 122 80 116 80 112" stroke="#c9c6d4" stroke-width="4" />`)}`)}
  ${m('k2', 60, 76, html`<circle class="kalt" cx="60" cy="52" r="25" fill="#dedae4" /><circle class="ohne" cx="58" cy="50" r="19.500" fill="#faf5f2" />`)}
  ${m('g', 60, 50, html`<circle class="voll" cx="51" cy="46" r="4" /><circle class="voll" cx="70" cy="46" r="4" /><path d="M52 62C57 67 65 67 69 61" stroke="#2c211f" stroke-width="4" /><circle class="voll" cx="60" cy="100" r="4" /><circle class="voll" cx="60" cy="116" r="4" />`)}
  ${m('s', 60, 76, html`<path d="M38 72C50 82 70 82 82 72L85 81C70 91 50 91 36 81Z" fill=${R} stroke-width="4" /><path d="M70 82L82 80 86 102 74 104Z" fill="#743737" stroke-width="4" />`)}
  ${m('n', 58, 54, html`<path d="M56 51L82 56 56 59Z" fill="#dc9650" stroke-width="3.500" />`)}</svg>`;
/* Zuhause auf der Seite „Ich“: Iglu, Kissen und Baum mit je einem Briefkasten. Die Fahne ist oben, wenn jemand da ist. Klassen da-… setzt tiere.js */
const post = (art, x, farbe) => html`<path class="ast duenn" d=${`M${x} 105V84`} /><path d=${`M${x - 8} 85V76C${x - 8} 69 ${x + 8} 69 ${x + 8} 76V85Z`} fill=${farbe} /><path d=${`M${x - 4} 78H${x + 4}`} /><g class=${'fahne f-' + art} style=${`transform-origin:${x + 9}px 82px`}><path d=${`M${x + 9} 82V69H${x + 15}V74H${x + 9}`} fill="#dc9650" /></g>`;
export const HEIM = { w: 360, h: 128, heim: 121, bett: 96, baum: 78, tuer: 52, mitte: { katze: 164, eule: 327 }, hof: { schneemann: [2, 124], katze: [126, 234], eule: [236, 358] } };
export const Zuhause = () => html`<div class="heim" aria-hidden="true"><svg viewBox="0 0 360 128">
  <path class="hof" d="M2 116C20 100 70 98 130 101 190 97 250 98 300 100 340 100 356 106 358 116 350 127 300 127 180 127 60 127 8 127 2 116Z" />
  <path class="kalt" d="M8 105C8 66 26 45 52 45S96 66 96 105Z" fill="#f4f1f5" /><path class="fugen" d="M13 81H33M71 81H91M22 62H82M40 47V62M64 47V62M52 62V72M28 62V81M76 62V81M20 81V105M84 81V105" />
  <path class="kalt" d="M29 105V88C29 68 75 68 75 88V105Z" fill="#e4dfe9" /><path d="M35 105V90C35 75 69 75 69 90V105Z" fill="#4b4256" /><g class="tuer"><path d="M35 105V90C35 75 69 75 69 90V105Z" fill="#b98a66" /><path d="M46 80V105M58 80V105" stroke="#8d654a" /><circle class="voll" cx="63" cy="94" r="1.8" /></g>
  <g class="iz">${[0, 1, 2].map((i) => html`<path class="z" style=${`animation-delay:${i * 1.6}s`} d="M66 42H72L66 49H72" />`)}</g>${post('schneemann', 111, '#8fa3bd')}
  <g transform="translate(-6)"><path d="M136 105C131 110 209 110 204 105 208 101 206 94 201 92 184 89 156 89 139 92 134 94 132 101 136 105Z" fill=${R} /><path d="M142 95C158 99 182 99 198 95M150 106C152 103 153 101 153 98M170 108V99M190 106C188 103 187 101 187 98" stroke=${S} /><path d="M137 105L131 109M203 105L209 109" /></g>${post('katze', 214, '#dcae86')}
  <path d="M280 105C286 96 286 82 284 62H298C296 84 298 97 305 105Z" fill="#8b6a55" /><path class="zweig" d="M293 86C308 84 328 81 349 78M334 80L343 72" /><path d="M291 72C268 76 252 62 259 46 252 28 268 14 283 17 296 4 317 14 314 29 325 41 316 58 304 60 302 68 297 71 291 72Z" fill="#93a78a" /><path d="M271 44C274 49 280 50 284 47M289 30C293 34 299 34 302 30M288 58C292 61 297 60 299 57" stroke="#6f8468" />${post('eule', 246, '#a98f7f')}</svg></div>`;
