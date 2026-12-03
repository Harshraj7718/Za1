// Every place in the world. Each one is a page at /<slug>/ and a portal in
// the hero landscape. The order is the order of the lit path through the world.
// (scripts/pages.mjs reads this list too; rerun it after changing names.)
export const PAGES = [
  { slug: 'about', n: '00', name: 'Who we are', sub: 'Stories into opportunities' },
  { slug: 'play', n: '01', name: 'Where we play', sub: 'Nine disciplines, one system' },
  { slug: 'formats', n: '◆', name: 'Signature formats', sub: 'Creative direction', orange: true },
  { slug: 'branding', n: '02', name: 'Founder branding', sub: 'Who knows who you are?' },
  { slug: 'philosophy', n: '03', name: 'Our philosophy', sub: 'Build an audience', orange: true },
  { slug: 'problem', n: '04', name: 'The problem', sub: "Let's solve it" },
  { slug: 'roadmap', n: '05', name: 'Free roadmap', sub: 'Understand · Identify · Build', orange: true },
  { slug: 'vision', n: 'KM', name: 'Our vision', sub: 'A letter from Kamesh' },
  { slug: 'cases', n: '06', name: 'Case studies', sub: 'How giants became giants' },
  { slug: 'built-in-public', n: '07', name: 'Built in public', sub: 'Zarivaa as a case study', orange: true },
  { slug: 'stories', n: '08', name: 'Founder stories', sub: 'Yours is next' },
  { slug: 'contact', n: '→', name: "Let's talk", sub: 'Start a project', orange: true },
];

export const pageUrl = (p) => `/${p.slug}/`;
export const pageBySlug = (slug) => PAGES.find((p) => p.slug === slug);
