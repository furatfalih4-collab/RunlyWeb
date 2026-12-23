// Regenerate the self-contained hero artwork after refreshing the native captures.
// The timeline and grade are drawn in the same coordinate system as the window.
import { readFileSync, writeFileSync } from 'node:fs';
const folder = new URL('../public/studios/', import.meta.url);
const art = (name) =>
  'data:image/webp;base64,' + readFileSync(new URL(name + '.webp', folder)).toString('base64');
const waveform = Array.from({ length: 84 }, (_, i) => {
  const half = Math.round(1 + Math.abs(Math.sin(i * 13.1) * Math.sin(i * 0.23)) * 9);
  return 'M' + (33 + i * 2.12).toFixed(2) + ' ' + (387 - half) + 'v' + half * 2;
}).join(' ');
const scenes = ['runtime', 'prism', 'afterburn'];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="2190" height="1335" viewBox="0 0 730 445">
<title>Runly workspace with timeline and image preview</title>
<defs>
 <linearGradient id="temp"><stop stop-color="#528cf5"/><stop offset=".52" stop-color="#c2d5f3"/><stop offset="1" stop-color="#ffbd50"/></linearGradient>
 <clipPath id="screen"><rect x="71" y="21" width="589" height="368" rx="10"/></clipPath>
 <clipPath id="scene"><rect x="550" y="131" width="154" height="89" rx="10"/></clipPath>
 <filter id="shade" x="-30%" width="160%" y="-30%" height="170%" color-interpolation-filters="sRGB">
  <feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#1e355c" flood-opacity=".14"/>
 </filter>
 ${scenes
   .map(
     (
       scene,
       i,
     ) => `<clipPath id="clip${i}"><rect x="${32 + i * 61}" y="332" width="58" height="38" rx="4"/></clipPath>
 <image id="${scene}" xlink:href="${art(scene)}" width="1000" height="400"/>`,
   )
   .join('')}
</defs>
<rect x="65" y="15" width="601" height="380" rx="16" fill="white" fill-opacity=".65"/>
<image xlink:href="${art('runtime-chat-window')}" x="70.7" y="20.7" width="589.6" height="368.7" clip-path="url(#screen)"/>
<g fill="#fcfdff" filter="url(#shade)">
 <rect x="17" y="272" width="210" height="141" rx="20"/>
 <rect x="541" y="122" width="172" height="149" rx="20"/>
</g>
<g fill="#121d30"><circle cx="45" cy="297" r="13"/><path d="M42 292l8 5-8 5z" fill="white"/>
 <text x="66" y="301" font-family="Arial,sans-serif" font-size="12" font-weight="600">Timeline</text>
 <text x="161" y="301" font-family="monospace" font-size="10" fill="#41536d">00:05:06</text>
</g>
<path d="M33 322h177" stroke="#74859b" stroke-width="4" stroke-dasharray="1 7"/>
${scenes.map((scene, i) => `<g clip-path="url(#clip${i})"><use xlink:href="#${scene}" transform="translate(${14 + 61 * i} 332) scale(.095)"/></g>`).join('')}
<rect x="32" y="375" width="180" height="23" fill="#dfedff" rx="4"/>
<path d="${waveform}" stroke="#528ef6" stroke-width="1.3"/>
<path d="M110 324V402" stroke="#fa5036" stroke-width="2"/><path d="M105 318h10v6l-5 4-5-4z" fill="#fa5036"/>
<g clip-path="url(#scene)"><use xlink:href="#prism" transform="translate(507 131) scale(.24)"/></g>
<rect x="578" y="244.5" width="98" height="5" rx="1" fill="url(#temp)"/>
<circle cx="627" cy="247" r="7" fill="white" stroke="#d1deec" filter="url(#shade)"/>
<g fill="none" stroke="#53637b" stroke-width="1.1" stroke-linecap="round">
<circle cx="562" cy="247" r="3"/><path d="M562 240v2m0 10v2m-7-7h2m10 0h2m-12-5l1.5 1.5m7 7 1.5 1.5m-10 0 1.5-1.5m7-7 1.5-1.5"/>
<path d="M686 252h12m-11-3h10m-8-2a3 3 0 016 0m-3-7v2m-5 1 1 1m8 0 1-1m-6-2 1 1 1-1"/>
</g></svg>`;
writeFileSync(new URL('workspace.svg', folder), svg);
