// Every place in the world: a portal in the hero landscape that flies you down to its
// section of the home page (#anchor). The order is the order of the lit path through the world.
export const PAGES = [
  { slug: 'about', anchor: 'legacy', n: '00', name: 'Who we are', sub: 'Stories into opportunities' },
  { slug: 'play', anchor: 'play', n: '01', name: 'Where we play', sub: 'Nine disciplines, one system' },
  { slug: 'formats', anchor: 'work', n: '◆', name: 'Signature formats', sub: 'Creative direction', orange: true },
  { slug: 'branding', anchor: 'branding', n: '02', name: 'Founder branding', sub: 'Who knows who you are?' },
  { slug: 'philosophy', anchor: 'audience', n: '03', name: 'Our philosophy', sub: 'Build an audience', orange: true },
  { slug: 'problem', anchor: 'one-life', n: '04', name: 'The problem', sub: "Let's solve it" },
  { slug: 'roadmap', anchor: 'roadmap', n: '05', name: 'Free roadmap', sub: 'Understand · Identify · Build', orange: true },
  { slug: 'vision', anchor: 'vision', n: 'KM', name: 'Our vision', sub: 'A letter from Kamesh' },
  { slug: 'cases', anchor: 'cases', n: '06', name: 'Case studies', sub: 'How giants became giants' },
  { slug: 'built-in-public', anchor: 'ours', n: '07', name: 'Built in public', sub: 'Zarivaa as a case study', orange: true },
  { slug: 'stories', anchor: 'stories', n: '08', name: 'Founder stories', sub: 'Yours is next' },
  { slug: 'contact', anchor: 'apply', n: '→', name: "Let's talk", sub: 'Start a project', orange: true },
];

export const pageUrl = (p) => `#${p.anchor}`;
export const pageBySlug = (slug) => PAGES.find((p) => p.slug === slug);
