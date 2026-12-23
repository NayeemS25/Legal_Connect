import type { LawyerDirectoryEntry } from '@/types/database';

// Turns everyday words into practice areas, so "divorce" finds family lawyers.
// Each word matches from its start: "tenan" covers tenant, tenants and tenancy.
const AREA_WORDS = {
  'Family Law': ['divorc', 'custody', 'alimony', 'maintenance', 'marriage', 'marital', 'husband', 'wife', 'spouse', 'dowry', 'domestic violence', 'adopt', 'family', 'separation', 'talaq', 'khula', 'talak'],
  'Property Law': ['propert', 'land', 'tenan', 'rent', 'evict', 'flat', 'apartment', 'house', 'builder', 'rera', 'sale deed', 'inherit', 'ancestral', 'disputed will', 'last will', 'succession', 'possession', 'plot'],
  'Criminal Law': ['crim', 'bail', 'fir', 'police', 'arrest', 'theft', 'assault', 'murder', 'cheating', 'jail', 'harass'],
  'Employment Law': ['employ', 'job', 'salary', 'terminat', 'fired', 'labour', 'labor', 'gratuity', 'workplace', 'layoff', 'resign', 'pf'],
  'Consumer Law': ['consumer', 'refund', 'defective', 'faulty', 'warranty', 'insurance', 'medical negligence', 'online shopping', 'service provider'],
  'Civil Law': ['civil', 'contract', 'recover', 'cheque', 'check bounce', 'loan', 'injunction', 'notice', 'defam', 'money', 'debt'],
  'Corporate Law': ['compan', 'corporate', 'startup', 'shareholder', 'founder', 'merger', 'incorporat', 'business', 'insolvency', 'partnership'],
  'Tax Law': ['tax', 'gst', 'income tax', 'tds'],
  'Cyber Law': ['cyber', 'online fraud', 'upi', 'hack', 'phishing', 'otp', 'data leak', 'social media', 'blackmail', 'fake profile'],
  'Intellectual Property': ['trademark', 'copyright', 'patent', 'brand', 'intellectual', 'logo'],
} as const;

export const PRACTICE_AREAS = Object.keys(AREA_WORDS);

export const COMMON_NEEDS = [
  'Divorce', 'Child custody', 'Property dispute', 'Tenant problem', 'Bail', 'Unpaid salary',
  'Consumer refund', 'Cheque bounce', 'Online fraud', 'Tax notice',
];

// Words that turn up in all kinds of problems. They count only when nothing
// more specific was said: "GST notice" is about tax, not civil law.
const VAGUE = new Set(['family', 'maintenance', 'land', 'house', 'plot', 'flat', 'job', 'workplace', 'cheating', 'harass', 'contract', 'notice', 'money', 'loan', 'recover', 'compan', 'business', 'brand', 'police']);

// Short words must match whole, or "fir" would match "first" and "land" "landlord".
const matcher = (word: string) => new RegExp(`\\b${word}${word.length <= 4 ? '\\b' : ''}`, 'i');
const AREA_MATCHERS = Object.entries(AREA_WORDS).map(([area, words]) => ({ area, tests: words.map(word => ({ test: matcher(word), vague: VAGUE.has(word) })) }));

/** Practice areas mentioned in a description, strongest first. */
export function findAreas(text: string): string[] {
  const found = AREA_MATCHERS
    .map(({ area, tests }) => {
      const matched = tests.filter(({ test }) => test.test(text));
      return { area, hits: matched.length, specific: matched.some(({ vague }) => !vague) };
    })
    .filter(({ hits }) => hits > 0);
  const anySpecific = found.some(({ specific }) => specific);
  return found
    .filter(({ specific }) => specific || !anySpecific)
    .sort((a, b) => b.hits - a.hits)
    .map(({ area }) => area);
}

export const totalResolved = (lawyer: LawyerDirectoryEntry) =>
  Object.values(lawyer.resolved_cases).reduce((sum, count) => sum + count, 0);

const handles = (lawyer: LawyerDirectoryEntry, area: string) =>
  lawyer.specialization.includes(area) || (lawyer.resolved_cases[area] ?? 0) > 0;

/**
 * Lawyers for a described problem, best match first. `areas` is empty when the
 * text names no known area; the text is then looked up in names and profiles.
 */
export function searchLawyers(lawyers: LawyerDirectoryEntry[], query: string) {
  const text = query.trim();
  const areas = findAreas(text);
  const inTheirCity = (lawyer: LawyerDirectoryEntry) =>
    Boolean(lawyer.location && text.toLowerCase().includes(lawyer.location.toLowerCase()));

  let results = lawyers;
  if (areas.length) {
    results = lawyers.filter(lawyer => areas.some(area => handles(lawyer, area)));
  } else if (text) {
    const words = text.toLowerCase().split(/\s+/);
    results = lawyers.filter(lawyer => {
      const profile = [lawyer.full_name, lawyer.headline, lawyer.bio, lawyer.location, ...lawyer.specialization, ...lawyer.languages]
        .join(' ').toLowerCase();
      return words.every(word => profile.includes(word));
    });
  }

  const score = (lawyer: LawyerDirectoryEntry) => {
    // The first area is the main one; others count for less.
    const fit = areas.reduce((sum, area, i) =>
      sum + ((lawyer.specialization.includes(area) ? 10 : 0) + 3 * (lawyer.resolved_cases[area] ?? 0)) / (i + 1), 0);
    return fit
      + (inTheirCity(lawyer) ? 15 : 0)
      + (areas.length ? 0 : totalResolved(lawyer))
      + 2 * lawyer.average_rating
      + Math.min(lawyer.years_of_experience ?? 0, 20) / 5;
  };
  return { areas, results: [...results].sort((a, b) => score(b) - score(a)) };
}
