'use strict';
// Draws the 2D drum kit, seen from the drummer's seat, laid out to fit a phone.

/* ---------- kit ---------- */
const kitSvg = document.getElementById('kit');
const KIT_DRUMS = [
  {id:'T1', x:152, y:56,  r:27, lugs:6, label:'Tom 1'},
  {id:'T2', x:220, y:56,  r:29, lugs:6, label:'Tom 2'},
  {id:'SD', x:108, y:160, r:33, lugs:8, label:'Snare'},
  {id:'FT', x:292, y:160, r:38, lugs:8, label:'Floor tom'},
];
const KIT_CYMBALS = [
  {id:'HH', x:44,  y:124, r:33, label:'Hi-hat'},
  {id:'CR', x:78,  y:50,  r:40, label:'Crash'},
  {id:'RD', x:302, y:58,  r:46, label:'Ride'},
];

function buildKit(){
  const r1 = n => Math.round(n * 10) / 10;
  let s = '';
  // hi-hat pedal (bottom left) and kick (center), drawn first so the toms sit on top of the kick
  s += `<g id="kit-HF" class="pc foot"><rect class="nextmark" x="22" y="163" width="44" height="52" rx="10"/>`
     + `<rect class="pedal" x="29" y="170" width="30" height="38" rx="5"/></g>`
     + `<text class="t mute" x="44" y="223">Hi-hat pedal</text>`;
  s += `<g id="kit-BD" class="pc kick"><rect class="nextmark" x="142" y="74" width="106" height="124" rx="12"/>`
     + `<rect class="shell" x="150" y="82" width="90" height="74" rx="6"/>`
     + `<rect class="band" x="150" y="82" width="90" height="6" rx="3"/><rect class="band" x="150" y="150" width="90" height="6" rx="3"/>`
     + `<rect class="pedal" x="183" y="162" width="24" height="28" rx="4"/>`
     + `<text class="t on-shell" x="195" y="127">Kick</text></g>`;
  for (const d of KIT_DRUMS){
    let lugs = '';
    for (let i = 0; i < d.lugs; i++){
      const a = (i + 0.5) / d.lugs * Math.PI * 2;
      lugs += `<circle class="lug" cx="${r1(d.x + (d.r + 1.5) * Math.cos(a))}" cy="${r1(d.y + (d.r + 1.5) * Math.sin(a))}" r="2.4"/>`;
    }
    s += `<g id="kit-${d.id}" class="pc drum"><circle class="nextmark" cx="${d.x}" cy="${d.y}" r="${d.r + 9}"/>${lugs}`
       + `<circle class="hoop" cx="${d.x}" cy="${d.y}" r="${d.r}"/><circle class="head" cx="${d.x}" cy="${d.y}" r="${r1(d.r - 4.5)}"/>`
       + `<text class="t on-head" x="${d.x}" y="${d.y + 4}">${d.label}</text></g>`;
  }
  for (const c of KIT_CYMBALS){
    s += `<g id="kit-${c.id}" class="pc cym"><circle class="nextmark" cx="${c.x}" cy="${c.y}" r="${c.r + 8}"/>`
       + `<circle class="openmark" cx="${c.x}" cy="${c.y}" r="${c.r + 11}"/>`
       + `<circle class="litring" cx="${c.x}" cy="${c.y}" r="${c.r + 4}"/>`
       + `<circle class="cb" cx="${c.x}" cy="${c.y}" r="${c.r}"/>`
       + [0.8, 0.6, 0.4].map(k => `<circle class="cr" cx="${c.x}" cy="${c.y}" r="${r1(c.r * k)}"/>`).join('')
       + `<circle class="bell" cx="${c.x}" cy="${c.y}" r="${r1(c.r * 0.2)}"/>`
       + `<text class="t on-cym" x="${c.x}" y="${r1(c.y + c.r * 0.2 + 13)}">${c.label}</text></g>`;
  }
  kitSvg.innerHTML = s;
}
buildKit();
const kitEls = {};
Object.keys(INST).forEach(k => { kitEls[k] = document.getElementById('kit-' + k); });
