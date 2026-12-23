import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findAreas, searchLawyers } from '../src/lib/lawyers.ts';

const lawyer = (full_name, specialization, resolved_cases = {}, extra = {}) => ({
  full_name, specialization, resolved_cases, languages: ['English'], location: 'Delhi',
  headline: null, bio: null, average_rating: 0, years_of_experience: 5, ...extra,
});

test('everyday words map to practice areas', () => {
  for (const [text, area] of [
    ['I want a divorce', 'Family Law'], ['my landlord will not return my rent deposit', 'Property Law'],
    ['need bail for my brother', 'Criminal Law'], ['company has not paid my salary', 'Employment Law'],
    ['UPI fraud', 'Cyber Law'], ['GST notice', 'Tax Law'], ['cheque bounce', 'Civil Law'],
    ['someone copied my brand logo', 'Intellectual Property'], ['refund for faulty phone', 'Consumer Law'],
  ]) assert.ok(findAreas(text).includes(area), `${text} -> ${findAreas(text)}`);
  assert.deepEqual(findAreas('my first question'), []);
  assert.deepEqual(findAreas('I will divorce my husband'), ['Family Law']);
  assert.deepEqual(findAreas('GST notice'), ['Tax Law']);
  assert.deepEqual(findAreas('company has not paid my salary'), ['Employment Law']);
});

test('ranks lawyers with more matching cases first and hides unrelated ones', () => {
  const all = [
    lawyer('Tax', ['Tax Law'], { 'Tax Law': 30 }), lawyer('Few', ['Family Law'], { 'Family Law': 1 }),
    lawyer('Many', ['Family Law'], { 'Family Law': 6 }),
  ];
  assert.deepEqual(searchLawyers(all, 'divorce').results.map(l => l.full_name), ['Many', 'Few']);
  assert.equal(searchLawyers(all, '').results.length, 3);
});

test('prefers the city that was mentioned', () => {
  const all = [lawyer('Far', ['Family Law'], { 'Family Law': 3 }), lawyer('Near', ['Family Law'], { 'Family Law': 2 }, { location: 'Mumbai' })];
  assert.equal(searchLawyers(all, 'divorce lawyer in mumbai').results[0].full_name, 'Near');
});

test('finds lawyers by name', () => {
  assert.equal(searchLawyers([lawyer('Asha Rao', []), lawyer('Someone Else', [])], 'asha').results.length, 1);
});
