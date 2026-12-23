import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractFacts, factsToList } from '../src/lib/extract.ts';

const notice = `LEGAL NOTICE dated 12.03.2025. Under Section 138 of the Negotiable Instruments Act, 1881 read with Section 420 IPC,
my client Mr. Sharma states that cheque of Rs. 2,50,000/- dated 5th January 2025 was dishonoured.
You are called upon to pay ₹2,50,000 within fifteen (15) days of receipt, failing which my client will approach the Delhi High Court.
See also Criminal Appeal No. 123 of 2019, Article 21 of the Constitution of India and Sections 302, 304B and 34 IPC.`;

test('finds the key facts in a legal notice', () => {
  const facts = extractFacts(notice);
  assert.deepEqual(facts.dates, ['12.03.2025', '5th January 2025']);
  assert.deepEqual(facts.amounts, ['Rs. 2,50,000/-', '₹2,50,000']);
  assert.ok(facts.provisions.some((p) => p.startsWith('Section 138 of the Negotiable Instruments Act, 1881')), String(facts.provisions));
  assert.ok(facts.provisions.includes('Sections 302, 304B and 34 IPC'), String(facts.provisions));
  assert.ok(facts.provisions.some((p) => p.startsWith('Article 21 of the Constitution')), String(facts.provisions));
  assert.deepEqual(facts.courts, ['Delhi High Court']);
  assert.deepEqual(facts.caseNumbers, ['Criminal Appeal No. 123 of 2019']);
  assert.equal(facts.deadlines.length, 1);
  assert.match(facts.deadlines[0], /within fifteen \(15\) days/);
});

test('finds nothing in ordinary text', () => {
  assert.deepEqual(factsToList(extractFacts('The weather was pleasant and we walked home in May.')), []);
});

test('stays fast on very large or awkward input', () => {
  const started = Date.now();
  for (const s of ['Section 1, ', 'Act and Act and ', '1,1,1,', 'within a b ', 'A ']) extractFacts(s.repeat(40_000));
  assert.ok(Date.now() - started < 5_000, `took ${Date.now() - started}ms`);
});
