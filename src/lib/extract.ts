// Finds key facts in legal text using plain rules: no AI, no cost, no guessing.

export interface ExtractedFacts {
  dates: string[];
  amounts: string[];
  provisions: string[];
  courts: string[];
  caseNumbers: string[];
  deadlines: string[];
}

const MONTHS =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const ACTS =
  '(?:IPC|BNSS|BNS|BSA|CrPC|Cr\\.P\\.C\\.?|CPC|C\\.P\\.C\\.?|I\\.P\\.C\\.?|NI Act|IT Act|POCSO(?: Act)?|(?:[A-Z][A-Za-z]+,? (?:(?:of|and|&|[A-Z][A-Za-z]+) ){0,6})?(?:Act|Code|Sanhita|Adhiniyam),? \\d{4}|(?:[A-Z][A-Za-z]+ (?:(?:of|and|&|[A-Z][A-Za-z]+) ){0,6})(?:Act|Code|Sanhita)|Constitution(?: of India)?)';
const NUMBERS = '\\d+[A-Z]{0,2}(?:\\(\\d+[a-z]?\\))*(?:\\([a-z]\\))?';

const PATTERNS: Record<Exclude<keyof ExtractedFacts, 'deadlines'>, RegExp[]> = {
  dates: [
    /\b\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2})\b/g,
    new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?(?: day of)? ${MONTHS},? \\d{4}\\b`, 'gi'),
    new RegExp(`\\b${MONTHS} \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}\\b`, 'gi'),
  ],
  amounts: [
    /(?:₹|\bRs\.?|\bINR)\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?\/-)?(?:\s?(?:lakhs?|lacs?|crores?|thousand))?/gi,
  ],
  provisions: [
    new RegExp(
      `\\b(?:[Ss]ections?|[Ss]ec\\.|[Uu]/[Ss]|[Aa]rticles?|[Oo]rder|[Rr]ule) ${NUMBERS}(?:(?:, | and | & |, and |/| r/w | read with (?:[Ss]ection )?)${NUMBERS})*(?: (?:of the |of )?${ACTS})?`,
      'g',
    ),
    new RegExp(`\\b${NUMBERS} (?:of the )?(?:IPC|BNSS|BNS|CrPC|CPC)\\b`, 'g'),
  ],
  courts: [
    /\bSupreme Court(?: of India)?\b/gi,
    /\bHigh Court (?:of|at) (?:Judicature at )?[A-Z][a-z]+(?: (?:Pradesh|Nadu|Bengal|and Haryana|& Haryana))?/g,
    /\b(?:[A-Z][a-z]+ )?(?:High|District|Sessions|Family|Consumer|Labour|Magistrate(?:'s)?) Court\b/g,
    /\b(?:National|State|District) Consumer Disputes Redressal (?:Commission|Forum)\b/g,
  ],
  caseNumbers: [
    /\b(?:Civil|Criminal|Writ|Special Leave|Company|Bail)?\s?(?:Appeal|Petition|Suit|Application|Complaint|Case|FIR)(?: \([A-Za-z]+\))? ?(?:Nos?\.?|Number) ?\d+(?:\s?(?:\/|of)\s?\d{2,4})?/g,
  ],
};

const DEADLINE = /\b(?:within (?:a period of )?\w+(?:[ -]\w+)? ?(?:\(\d+\) )?(?:days?|weeks?|months?)|on or before|not later than|no later than|failing which|last date)\b/i;

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();

function unique(values: string[], limit: number) {
  const seen = new Map<string, string>();
  for (const value of values.map(clean)) {
    const key = value.toLowerCase();
    if (value && !seen.has(key)) seen.set(key, value);
  }
  return [...seen.values()].slice(0, limit);
}

export function extractFacts(input: string): ExtractedFacts {
  const text = clean(input.slice(0, 200_000));
  const find = (patterns: RegExp[]) => {
    const found = unique(patterns.flatMap((pattern) => text.match(pattern) ?? []), 40);
    // "302 IPC" adds nothing next to "Section 302 IPC".
    return found
      .filter((item) => !found.some((other) => other !== item && other.toLowerCase().includes(item.toLowerCase())))
      .slice(0, 15);
  };
  // Protect common abbreviations so sentences aren't split at "Rs." or "No.".
  const sentences = text
    .replace(/\b(Rs|No|Nos|Sec|Mr|Mrs|Ms|Dr|Shri|Smt|vs|v|Ltd|Pvt)\./gi, '$1\u0001')
    .split(/(?<=[.!?;])\s+/)
    .map((sentence) => sentence.replace(/\u0001/g, '.'));

  return {
    dates: find(PATTERNS.dates),
    amounts: find(PATTERNS.amounts),
    provisions: find(PATTERNS.provisions),
    courts: find(PATTERNS.courts),
    caseNumbers: find(PATTERNS.caseNumbers),
    deadlines: unique(
      sentences.filter((s) => DEADLINE.test(s)).map((s) => (s.length > 300 ? `${s.slice(0, 300)}…` : s)),
      8,
    ),
  };
}

export const FACT_LABELS: Record<keyof ExtractedFacts, string> = {
  deadlines: 'Possible deadline',
  dates: 'Dates',
  amounts: 'Amounts',
  provisions: 'Laws and sections',
  courts: 'Courts',
  caseNumbers: 'Case numbers',
};

export function factsToList(facts: ExtractedFacts): string[] {
  const lists = (['dates', 'amounts', 'provisions', 'courts', 'caseNumbers'] as const)
    .filter((key) => facts[key].length)
    .map((key) => `${FACT_LABELS[key]}: ${facts[key].join('; ')}`);
  return [...facts.deadlines.map((d) => `${FACT_LABELS.deadlines}: ${d}`), ...lists];
}
