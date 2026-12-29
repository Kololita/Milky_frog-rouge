const emblems={
 monster:`
  <path class="crest-light" d="m20 16 10 4 19 24-6 5-22-23Z"/>
  <path class="crest-light" d="m52 16-10 4-19 24 6 5 22-23Z"/>
  <path class="crest-detail" d="m23 21 19 24m7-24L30 45"/>
  <path class="crest-dark" d="m38 48 13-11 3 4-13 11Zm-4 0L21 37l-3 4 13 11Z"/>
  <path class="crest-ink" d="m43 49 5-4 7 8-5 4Zm-14 0-5-4-7 8 5 4Z"/>
 `,
 elite:`
  <path class="crest-ink" d="M27 30 19 27l-5-7 2-7 5 7 10 3m14 7 8-3 5-7-2-7-5 7-10 3"/>
  <path class="crest-dark" d="m36 16 14 8 6 15-7 13-13 9-13-9-7-13 6-15Z"/>
  <path class="crest-light" d="m36 23 10 6 4 10-6 10-8 6-8-6-6-10 4-10Z"/>
  <path class="crest-ink" d="m26 36 8 2-3 5-5-2Zm20 0-8 2 3 5 5-2Z"/>
  <path class="crest-detail" d="m33 48 3-3 3 3"/>
 `,
 shop:`
  <path class="crest-dark" d="M18 33h36v20H18Z"/>
  <path class="crest-light" d="M16 27l7-10h26l7 10v6q-5 6-10 0-5 6-10 0-5 6-10 0-5 6-10 0Z"/>
  <path class="crest-detail" d="M16 27h40m-27-10-3 10m17-10 3 10"/>
  <path class="crest-light" d="M24 41h11v7H24Z"/>
  <path class="crest-ink" d="M41 41h7v12h-7Z"/>
  <path class="crest-light" d="M15 53h42v4H15Z"/>
 `,
 rest:`
  <path class="crest-dark" d="m19 55 32-9 2 5-32 9Zm34 0-32-9-2 5 32 9Z"/>
  <path class="crest-light" d="M36 14q0 8 8 14 8 6 8 13 0 11-16 12-16-1-16-12 0-6 7-13 0 6 4 8 5-7 5-22Z"/>
  <path class="crest-dark" d="M37 35q1 5 5 8 5 7-6 9-8-1-7-7 1-3 3-5l2 4q3-4 3-9Z"/>
  <path class="crest-detail" d="m22 21 2 3m27-2-2 3"/>
 `,
 event:`
  <path class="crest-dark" d="m36 13 20 23-20 23-20-23Z"/>
  <path class="crest-light" d="m36 18 15 18-15 18-15-18Z"/>
  <path class="crest-detail crest-question" d="M31 31q0-5 5-5t5 5q0 3-3 4-2 1-2 4m0 6v.3"/>
  <path class="crest-light" d="m15 19 1.5 3.5L20 24l-3.5 1.5L15 29l-1.5-3.5L10 24l3.5-1.5Zm42 24 1.5 3.5L62 48l-3.5 1.5L57 53l-1.5-3.5L52 48l3.5-1.5Z"/>
 `,
 boss:`
  <path class="crest-light" d="m16 25 10 8 10-13 10 13 10-8-5 23H21Z"/>
  <path class="crest-dark" d="M21 48h30v6H21Z"/>
  <path class="crest-ink" d="m36 33 4 5-4 5-4-5Z"/>
 `,
};

// Keys match the boss encounter IDs used by the map.
const bossEmblems=new Map([
 ['surge',`
  <path class="crest-dark" d="M12 46Q14 16 36 13Q57 17 60 46C60 59 12 59 12 46Z"/>
  <path class="crest-light" d="M19 39Q20 25 32 21L26 31Z M39 22 29 39H36L32 49 46 33H39L44 22Z"/>
  <path class="crest-detail" d="M17 47Q36 55 55 47"/>
 `],
 ['samurai',`
  <path class="crest-ink" d="M36 23 24 18l-9-10 2 14 10 8Zm0 0 12-5L57 8l-2 14-10 8Z"/>
  <path class="crest-dark" d="M18 33 22 23q14-10 28 0l4 10 5 16-10 7-5-14H28l-5 14-10-7Z"/>
  <path class="crest-light" d="m36 16 5 7-5 8-5-8Z"/>
  <path class="crest-ink" d="M20 33q16-7 32 0l-3 6q-13-5-26 0Z"/>
  <path class="crest-light" d="m24 38 12-3 12 3-3 16-9 9-9-9Z"/>
  <path class="crest-detail" d="m26 43 7 2m13-2-7 2m-8 9 5-3 5 3M17 44l7-4m31 4-7-4"/>
 `],
]);

export function runMapIcon({type,encounter}){
 const emblem=type==='boss'?bossEmblems.get(encounter)??emblems.boss:emblems[type];
 return `<svg viewBox="0 0 72 72" aria-hidden="true">
  <circle class="map-icon-rim" cx="36" cy="36" r="33"/>
  <circle class="map-icon-bezel" cx="36" cy="36" r="29.5"/>
  <g class="map-icon-crest">${emblem}</g>
 </svg>`;
}
