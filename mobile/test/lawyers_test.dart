import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:legal_connect/client.dart' show newId, reportText;
import 'package:legal_connect/core.dart';
import 'package:legal_connect/lawyers.dart';

void main() {
  // website_search.json holds answers from the website's own search code.
  final website = jsonDecode(File('test/website_search.json').readAsStringSync()) as Json;

  test('uses the same practice areas and suggestions as the website', () {
    expect(practiceAreas, website['practiceAreas']);
    expect(commonNeeds, website['commonNeeds']);
  });

  test('search gives the same lawyers in the same order as the website', () {
    final lawyers = [for (final row in website['lawyers'] as List) Lawyer(row as Json)];
    for (final expected in (website['cases'] as List).cast<Json>()) {
      final query = expected['query'] as String;
      final found = searchLawyers(lawyers, query);
      expect(found.areas, expected['areas'], reason: 'areas for "$query"');
      expect([for (final lawyer in found.results) lawyer.name], expected['names'], reason: 'order for "$query"');
    }
  });

  test('new ids are valid random UUIDs', () {
    expect(newId(), matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')));
    expect({for (var i = 0; i < 100; i++) newId()}, hasLength(100));
  });

  test('formats fees, names and reports', () {
    expect(formatFee(150000), '₹1,50,000');
    expect(formatFee(null), 'Ask for fee');
    expect(initials('  asha   rao kumar '), 'AR');
    expect(splitCommas('Hindi, , English '), ['Hindi', 'English']);
    expect(reportText({'created_at': '2026-01-05T10:00:00Z', 'analysis_summary': 'Text', 'key_findings': ['A fact']}), contains('- A fact'));
  });
}
