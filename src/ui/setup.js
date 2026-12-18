// HTML for the setup forms: the people (with gear for the tent) and the clothing checklist.

import { esc, toDisp, fmtTemp } from './format.js';
import { PERSON_TYPES } from '../engine/scenario.js';
import { BAG_EXAMPLES, PAD_EXAMPLES, CLOTHING } from '../engine/gear.js';

const option = (value, label, selected) => `<option value="${esc(value)}" ${selected ? 'selected' : ''}>${esc(label)}</option>`;

function tentGearHtml(person, i, unit) {
  const ratings = b => `${b.label} (${b.guess ? 'rough guess: ' : ''}comfort ${fmtTemp(b.comfortC, unit)}, limit ${fmtTemp(b.limitC, unit)})`;
  const bags = [...BAG_EXAMPLES.map(b => ({ id: b.id, label: ratings(b) })), { id: 'custom', label: 'My own bag (type its label ratings)' }]
    .map(b => option(b.id, b.label, b.id === person.bagId)).join('');
  const pads = PAD_EXAMPLES.map(p => option(p.id, p.label, p.id === person.padId)).join('');
  const custom = person.bagId === 'custom' ? `
    <div class="inline-fields">
      <label>Comfort rating <span class="with-unit"><input type="number" step="1" data-i="${i}" data-f="comfort" value="${Math.round(toDisp(person.bag.comfortC, unit))}"><span>°${unit}</span></span></label>
      <label>Limit rating <span class="with-unit"><input type="number" step="1" data-i="${i}" data-f="limit" value="${Math.round(toDisp(person.bag.limitC, unit))}"><span>°${unit}</span></span></label>
    </div>` : '';
  return `<div class="gear">
    <label>Sleeping bag <select data-i="${i}" data-f="bagId">${bags}</select></label>${custom}
    <label>Sleeping pad <select data-i="${i}" data-f="padId">${pads}</select></label>
  </div>`;
}

const SHORT_TYPE = { adult: 'Adult or teen', older: 'Older adult', child: 'Child', chronic: 'Ill' };

export function peopleHtml(state) {
  const types = type => Object.keys(PERSON_TYPES).map(id => option(id, SHORT_TYPE[id], id === type)).join('');
  return state.people.map((p, i) => `
    <li>
      <div class="person-row">
        <input aria-label="Name" data-i="${i}" data-f="name" value="${esc(p.name)}" maxlength="20">
        <select aria-label="Who is this" data-i="${i}" data-f="type">${types(p.type)}</select>
        <button class="ghost" data-remove="${i}" aria-label="Remove ${esc(p.name)}" ${state.people.length === 1 ? 'disabled' : ''}>✕</button>
      </div>
      ${state.situation === 'tent' ? tentGearHtml(p, i, state.unit) : ''}
    </li>`).join('');
}

export const clothingHtml = state => CLOTHING.map(g => `
  <label class="check"><input type="checkbox" data-cloth="${g.id}" ${state.clothing.includes(g.id) ? 'checked' : ''}> ${esc(g.label)}</label>`).join('');
