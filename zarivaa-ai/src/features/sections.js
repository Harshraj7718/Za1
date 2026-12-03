// Brings the section content to life wherever it appears (home page or a place page).
import { $, ScrollTrigger, scenes, watch, webglOK } from '../core/common.js';
import { initNetwork } from './network.js';
import { initRing } from './ring.js';
import { initApplyForm } from './forms.js';

async function buildTower() {
  const { Tower } = await import('../tower/Tower.js');
  scenes.tower = new Tower($('#tower'), $('#towerLabels'));
  watch($('.philosophy__pin'), 'tower');
  ScrollTrigger.create({
    trigger: '.philosophy__pin', start: 'top top', end: '+=230%', pin: true, scrub: 0.6,
    onUpdate: (st) => scenes.tower.setProgress(st.progress),
  });
  ScrollTrigger.refresh();
}

export function initSections() {
  if ($('.network')) initNetwork($('.network'));
  if ($('#ring')) initRing($('#ringStage'), $('#ring'));
  if ($('#applyForm')) initApplyForm($('#applyForm'));
  if (webglOK && $('#tower')) buildTower();
}
