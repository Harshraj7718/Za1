// Entry for every place page (/about/, /roadmap/, ...).
import './styles.css';
import './core/layout.js';
import { ScrollTrigger, buildFooter, resumeSoundOnGesture } from './core/common.js';
import { initSections } from './features/sections.js';
import { initSmokeVeil } from './fx/smokeVeil.js';

resumeSoundOnGesture();
initSections();
initSmokeVeil();
buildFooter();
addEventListener('load', () => ScrollTrigger.refresh());
