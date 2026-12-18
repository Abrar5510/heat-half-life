// "Do this now": the steps for each situation, most urgent first. A step with a `move` also changes
// the model when ticked, so the clock shows what it bought (CDC winter weather safety).

import { dur, esc } from './format.js';

export const ACTIONS = {
  home: [
    { id: 'oneRoom', move: 'oneRoom', text: 'Get everyone into one room and shut the doors' },
    { id: 'layers', text: 'Put on dry layers, a hat, gloves and socks' },
    { id: 'blankets', move: 'blankets', text: 'Cover the windows with blankets' },
    { id: 'food', text: 'Eat and have a warm or sweet drink. No alcohol' },
    { id: 'phone', text: 'Save your battery and tell someone where you are' },
    { id: 'leave', text: 'Know where the nearest warm place is, and go before the roads get worse' },
  ],
  car: [
    { id: 'call', text: 'Call for help and say exactly where you are. Stay with the car' },
    { id: 'exhaust', text: 'Clear snow from the exhaust pipe' },
    { id: 'engine', move: 'engine', text: 'Run the engine 10 minutes each hour, window open a crack' },
    { id: 'addLayer', move: 'addLayer', text: 'Put on every layer: blankets, spare clothes, floor mats' },
    { id: 'move', text: 'Keep moving your arms, legs, fingers and toes' },
  ],
  outdoors: [
    { id: 'call', text: 'Call for help early and say exactly where you are' },
    { id: 'outOfWind', move: 'outOfWind', text: 'Get out of the wind, behind anything solid' },
    { id: 'addLayer', move: 'addLayer', text: 'Add a layer and cover your head, face and hands' },
    { id: 'dry', text: 'Change anything wet. Sit on something, not on snow' },
    { id: 'keepMoving', move: 'keepMoving', text: 'If you know the way to shelter, keep walking. If lost, stay put' },
  ],
  tent: [
    { id: 'layers', text: 'Put on dry layers and a hat' },
    { id: 'bag', text: 'Get into your sleeping bag, with the pad under you' },
    { id: 'food', text: 'Eat something and drink water' },
    { id: 'leave', text: 'If you cannot get warm, move to a car or building now' },
  ],
};

/** How much a ticked or unticked step changes the clock, in words. Empty when it makes no real difference. */
function gainText(gain, windowHours) {
  if (!gain) return '';
  const hours = Math.abs(gain.gainH) >= 0.1 ? gain.gainH : gain.bestGainH; // under 6 min worst case: quote the best case
  if (hours === Infinity) return `safe for all ${windowHours} h`;
  return Math.abs(hours) >= 0.1 ? `${hours > 0 ? '+' : '−'}${dur(Math.abs(hours), true)}` : '';
}

export function todoHtml({ situation, done, gains, windowHours }) {
  return ACTIONS[situation].map(a => {
    const gain = gainText(gains.find(g => g.id === a.move), windowHours);
    return `<li><label><input type="checkbox" data-step="${a.id}" ${done.includes(a.id) ? 'checked' : ''}>
      <span>${esc(a.text)}</span>${gain ? `<span class="gain">${gain}</span>` : ''}</label></li>`;
  }).join('');
}
