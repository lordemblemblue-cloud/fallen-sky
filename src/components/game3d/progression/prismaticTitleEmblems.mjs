// Owner-supplied Gemini glass-leaf geometry and palette, adapted to standalone SVG images.
// Static images avoid per-player SVG filter animations and duplicate global SVG IDs.
const palettes = {
  "strength": [
    [
      "#ff9e80",
      0.72,
      0,
      "#f43f5e",
      0.52,
      35,
      "#be123c",
      0.62,
      72,
      "#4c0519",
      0.78,
      100
    ],
    [
      "#ffffff",
      0.9,
      0,
      "#fde047",
      0.65,
      28,
      "#fb7185",
      0.55,
      60,
      "#fdba74",
      0.65,
      85,
      "#fef08a",
      0.88,
      100
    ],
    [
      "#ffffff",
      0.95,
      0,
      "#fda4af",
      0.75,
      45,
      "#fbbf24",
      0.7,
      80,
      "#fffbeb",
      0.95,
      100
    ]
  ],
  "vital": [
    [
      "#a7f3d0",
      0.72,
      0,
      "#10b981",
      0.48,
      38,
      "#047857",
      0.6,
      75,
      "#022c22",
      0.78,
      100
    ],
    [
      "#ffffff",
      0.92,
      0,
      "#99f6e4",
      0.68,
      30,
      "#6ee7b7",
      0.55,
      62,
      "#d1fae5",
      0.72,
      88,
      "#5eead4",
      0.9,
      100
    ],
    [
      "#ffffff",
      0.95,
      0,
      "#6ee7b7",
      0.78,
      45,
      "#a7f3d0",
      0.72,
      80,
      "#ecfdf5",
      0.95,
      100
    ]
  ],
  "dexterity": [
    [
      "#e0f2fe",
      0.76,
      0,
      "#38bdf8",
      0.48,
      38,
      "#0284c7",
      0.58,
      74,
      "#0c4a6e",
      0.78,
      100
    ],
    [
      "#ffffff",
      0.95,
      0,
      "#a5f3fc",
      0.68,
      30,
      "#7dd3fc",
      0.55,
      62,
      "#f0f9ff",
      0.78,
      86,
      "#bae6fd",
      0.92,
      100
    ],
    [
      "#ffffff",
      0.98,
      0,
      "#bae6fd",
      0.78,
      45,
      "#cbd5e1",
      0.72,
      80,
      "#f8fafc",
      0.96,
      100
    ]
  ],
  "spiritual": [
    [
      "#fae8ff",
      0.76,
      0,
      "#c084fc",
      0.48,
      38,
      "#7e22ce",
      0.58,
      75,
      "#3b0764",
      0.78,
      100
    ],
    [
      "#ffffff",
      0.94,
      0,
      "#f5d0fe",
      0.68,
      28,
      "#d8b4fe",
      0.55,
      58,
      "#c7d2fe",
      0.72,
      84,
      "#fdf4ff",
      0.92,
      100
    ],
    [
      "#ffffff",
      0.96,
      0,
      "#e9d5ff",
      0.8,
      45,
      "#f0abfc",
      0.72,
      80,
      "#faf5ff",
      0.96,
      100
    ]
  ]
};
function gradient(id,stops,coords="0% 0% 100% 100%"){const [x1,y1,x2,y2]=coords.split(" ");let s="";for(let i=0;i<stops.length;i+=3)s+=`<stop offset="${stops[i+2]}%" stop-color="${stops[i]}" stop-opacity="${stops[i+1]}"/>`;return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${s}</linearGradient>`;}

function polar(cx,cy,r,deg){const a=(deg-90)*Math.PI/180;return [+(cx+r*Math.cos(a)).toFixed(2),+(cy+r*Math.sin(a)).toFixed(2)];}

function leaf(cx,cy,len,wid,deg=0){const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),rot=(x,y)=>[+(cx+x*c-y*s).toFixed(2),+(cy+x*s+y*c).toFixed(2)].join(",");return `M ${rot(0,-len*.56)} C ${rot(wid*.72,-len*.24)} ${rot(wid*.64,len*.22)} ${rot(0,len*.44)} C ${rot(-wid*.64,len*.22)} ${rot(-wid*.72,-len*.24)} ${rot(0,-len*.56)} Z`;}

function veins(cx,cy,len,wid,color,opacity){const line=(x1,y1,x2,y2,w)=>`<line x1="${+(cx+x1).toFixed(2)}" y1="${+(cy+y1).toFixed(2)}" x2="${+(cx+x2).toFixed(2)}" y2="${+(cy+y2).toFixed(2)}" stroke-width="${w}"/>`;return `<g stroke="${color}" stroke-linecap="round" fill="none" opacity="${opacity}">${line(0,len*.42,0,-len*.48,.95)}${line(0,-len*.14,-wid*.34,-len*.28,.65)}${line(0,-len*.14,wid*.34,-len*.28,.65)}${line(0,len*.10,-wid*.38,-len*.06,.65)}${line(0,len*.10,wid*.38,-len*.06,.65)}</g>`;}

export function buildPrismaticTitleSvg(pathId,rank){const attr=({strength:"strength",vitality:"vital",dexterity:"dexterity",spirit:"spiritual"})[pathId];if(!Object.hasOwn(palettes,attr)||!Number.isInteger(rank)||rank<1||rank>12)return null;const [base,prism,metal]=palettes[attr];const defs=gradient("base",base,"12% 8% 88% 92%")+gradient("prism",prism)+gradient("metal",metal)+gradient("glaze",["#ffffff",.78,0,"#ffffff",.22,28,"#ffffff",0,52,"#ffffff",.14,78,"#ffffff",.52,100],"10% 5% 90% 95%")+gradient("sheen",["#ffffff",.72,0,"#67e8f9",.28,25,"#f472b6",.34,50,"#fde047",.28,75,"#ffffff",.65,100])+`<filter id="ink" x="-15%" y="-15%" width="130%" height="130%"><feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="2" seed="7" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G"/></filter>`;
const b="url(#base)",p="url(#prism)",e="url(#metal)",g="url(#glaze)",ink=rank>=10?' filter="url(#ink)"':"",layers=[];
const add=(d,fill,stroke="",width=0,opacity=1,other="")=>layers.push(`<path d="${d}" fill="${fill}"${stroke?` stroke="${stroke}" stroke-width="${width}"`:""} opacity="${opacity}"${other}/>`);
if(rank>=7)layers.push(`<circle cx="50" cy="50" r="${37+(rank-7)*1.4}" fill="none" stroke="${e}" stroke-width="${rank>=10?1.4:.95}" stroke-dasharray="${rank>=11?"none":rank>=9?"10 3":"5 4"}" opacity="${.45+(rank-7)*.08}"/>`);
if(rank>=9){const count=attr==="strength"||attr==="dexterity"?6:8,len=28+(rank-9)*3.2;for(let i=0;i<count;i++){const deg=360/count*i,[x,y]=polar(50,50,27+(rank-9)*1.5,deg);add(leaf(x,y,len,len*.42,deg),p,e,.65,.34+(rank-9)*.08,ink);}}
const scale=(attr==="dexterity"?.75:.74)+rank/12*(attr==="dexterity"?.25:.26);
let len,wid,y=50,glaze,innerL,innerW,innerColor,innerOpacity,veinL,veinW,veinColor,veinOpacity;
const pair=(x,y,len,wid,deg,fill,stroke,width,opacity,glazeOpacity=0)=>{const a=leaf(x,y,len,wid,-deg),z=leaf(100-x,y,len,wid,deg);add(a,fill,stroke,width,opacity);add(z,fill,stroke,width,opacity);if(glazeOpacity){add(a,g,"",0,glazeOpacity);add(z,g,"",0,glazeOpacity);}};
if(attr==="strength"){len=78*scale;wid=56*scale;y=51;glaze=.85;innerL=.76;innerW=.68;innerColor="#ffffff";innerOpacity=.52;veinL=.86;veinW=.82;veinColor="#fffbeb";veinOpacity=.72;if(rank>=4){const l=48+(rank-4)*2.2;pair(28,54,l,l*.44,42,b,e,1.1,.88,.7);}if(rank>=7)pair(36,26,32,14,24,p,"#ffffff",.8,.85);}
else if(attr==="vital"){len=76*scale;wid=60*scale;glaze=.88;innerL=.76;innerW=.72;innerColor="#ecfdf5";innerOpacity=.54;veinL=.86;veinW=.84;veinColor="#ecfdf5";veinOpacity=.76;if(rank>=3){const l=46+(rank-3)*2.1;pair(30,52,l,l*.56,48,b,e,1.05,.88,.72);}if(rank>=6)pair(34,68,34,18,125,p,"#ffffff",.75,.82);}
else if(attr==="dexterity"){len=82*scale;wid=42*scale;glaze=.9;innerL=.78;innerW=.66;innerColor="#ffffff";innerOpacity=.58;veinL=.88;veinW=.80;veinColor="#ffffff";veinOpacity=.8;if(rank>=4){const l=52+(rank-4)*2.2;pair(27,46,l,l*.34,56,p,"#ffffff",.95,.86,.75);}if(rank>=7)pair(34,68,34,12,142,b,"#e0f2fe",.8,.84);}
else{len=76*scale;wid=52*scale;glaze=.88;innerL=.76;innerW=.68;innerColor="#fdf4ff";innerOpacity=.56;veinL=.86;veinW=.82;veinColor="#fdf4ff";veinOpacity=.78;if(rank>=4){const l=50+(rank-4)*2.2;pair(28,44,l,l*.42,38,p,"#ffffff",.95,.86,.76);}if(rank>=5)add("M 24,42 A 27,27 0 1,0 76,42 A 21.5,21.5 0 1,1 24,42 Z",p,"#ffffff",.85,.85);}
const main=leaf(50,y,len,wid);add(main,b,e,rank>=6?1.8:1.25,1,ink);add(main,g,"",0,glaze);if(rank>=2)add(leaf(50,y,len*innerL,wid*innerW),p,innerColor,.6,innerOpacity);if(rank>=3)layers.push(veins(50,y,len*veinL,wid*veinW,veinColor,veinOpacity));
if(rank>=6)add(leaf(50,50,62+(rank-6)*2.2,42+(rank-6)*1.6),"url(#sheen)","",0,.28+(rank-6)*.05,' style="mix-blend-mode: screen;"');
if(rank>=10)layers.push('<circle cx="50" cy="50" r="44.5" fill="none" stroke="#090a0f" stroke-width="2.8" stroke-dasharray="68 18 14 12" opacity="0.72" filter="url(#ink)"/><circle cx="50" cy="50" r="44.5" fill="none" stroke="#ffffff" stroke-width="0.95" stroke-dasharray="42 36 10 24" opacity="0.7"/>');
layers.push(`<circle cx="50" cy="51" r="11" fill="rgba(12, 16, 26, 0.58)" stroke="#ffffff" stroke-opacity="0.75" stroke-width="1.25"/><circle cx="47.5" cy="48" r="3.2" fill="#ffffff" opacity="0.28"/><text x="50" y="51.6" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-family="Cinzel, serif" font-weight="800" font-size="${rank>=10?10.5:11.5}">${rank}</text>`);
return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 104 104"><defs>${defs}</defs>${layers.join("")}</svg>`;}

const imageCache = new Map();
export function getPrismaticTitleImage(pathId, rank) {
  if (!['strength', 'vitality', 'dexterity', 'spirit'].includes(pathId) ||
      !Number.isInteger(rank) || rank < 1 || rank > 12) return null;
  const key = pathId + ':' + rank;
  if (!imageCache.has(key)) {
    imageCache.set(key, 'data:image/svg+xml,' + encodeURIComponent(buildPrismaticTitleSvg(pathId, rank)));
  }
  return imageCache.get(key);
}
