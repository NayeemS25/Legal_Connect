import 'dart:math';

import 'core.dart';

// Same rules as src/lib/lawyers.ts on the website. Keep the two in step;
// test/lawyers_test.dart checks that they give the same answers.

const _areaWords = {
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
};

final practiceAreas = _areaWords.keys.toList();

const commonNeeds = ['Divorce', 'Child custody', 'Property dispute', 'Tenant problem', 'Bail', 'Unpaid salary', 'Consumer refund', 'Cheque bounce', 'Online fraud', 'Tax notice'];

// Words that turn up in all kinds of problems. They count only when nothing
// more specific was said: "GST notice" is about tax, not civil law.
const _vague = {'family', 'maintenance', 'land', 'house', 'plot', 'flat', 'job', 'workplace', 'cheating', 'harass', 'contract', 'notice', 'money', 'loan', 'recover', 'compan', 'business', 'brand', 'police'};

// Short words must match whole, or "fir" would match "first".
final _tests = {
  for (final MapEntry(key: area, value: words) in _areaWords.entries)
    area: [
      for (final word in words) (test: RegExp('\\b$word${word.length <= 4 ? '\\b' : ''}', caseSensitive: false), vague: _vague.contains(word)),
    ],
};

/// Sorts without changing the order of equal items, which List.sort may do.
List<T> stableSort<T>(Iterable<T> items, int Function(T a, T b) compare) {
  final indexed = items.indexed.toList()
    ..sort((a, b) {
      final order = compare(a.$2, b.$2);
      return order != 0 ? order : a.$1.compareTo(b.$1);
    });
  return [for (final (_, item) in indexed) item];
}

/// Practice areas mentioned in a description, strongest first.
List<String> findAreas(String text) {
  final found = <({String area, int hits, bool specific})>[];
  for (final MapEntry(key: area, value: tests) in _tests.entries) {
    final matched = tests.where((entry) => entry.test.hasMatch(text)).toList();
    if (matched.isNotEmpty) found.add((area: area, hits: matched.length, specific: matched.any((entry) => !entry.vague)));
  }
  final anySpecific = found.any((entry) => entry.specific);
  return stableSort(found.where((entry) => entry.specific || !anySpecific), (a, b) => b.hits - a.hits).map((entry) => entry.area).toList();
}

/// A row of the lawyer_directory view.
class Lawyer {
  Lawyer(Json row)
      : userId = row['user_id'] as String,
        name = row['full_name'] as String,
        areas = List<String>.from(row['specialization'] as List? ?? []),
        languages = List<String>.from(row['languages'] as List? ?? []),
        resolved = Map<String, int>.from(row['resolved_cases'] as Map? ?? {}),
        years = row['years_of_experience'] as int?,
        fee = row['consultation_fee'] as num?,
        city = row['location'] as String?,
        bio = row['bio'] as String?,
        headline = row['headline'] as String?,
        education = row['education'] as String?,
        barNumber = row['bar_registration_number'] as String?,
        photo = row['profile_picture'] as String?,
        rating = (row['average_rating'] as num? ?? 0).toDouble(),
        reviews = row['total_reviews'] as int? ?? 0,
        completedHere = row['completed_here'] as int? ?? 0,
        isDemo = row['is_demo'] as bool? ?? false;

  final String userId, name;
  final List<String> areas, languages;
  final Map<String, int> resolved;
  final int? years;
  final num? fee;
  final String? city, bio, headline, education, barNumber, photo;
  final double rating;
  final int reviews, completedHere;
  final bool isDemo;

  int get totalResolved => resolved.values.fold(0, (sum, count) => sum + count);
  bool _handles(String area) => areas.contains(area) || (resolved[area] ?? 0) > 0;
}

/// Lawyers for a described problem, best match first. `areas` is empty when the
/// text names no known area; the text is then looked up in names and profiles.
({List<String> areas, List<Lawyer> results}) searchLawyers(List<Lawyer> lawyers, String query) {
  final text = query.trim();
  final lower = text.toLowerCase();
  final areas = findAreas(text);

  Iterable<Lawyer> results = lawyers;
  if (areas.isNotEmpty) {
    results = lawyers.where((lawyer) => areas.any(lawyer._handles));
  } else if (text.isNotEmpty) {
    final words = lower.split(RegExp(r'\s+'));
    results = lawyers.where((lawyer) {
      final profile = [lawyer.name, lawyer.headline, lawyer.bio, lawyer.city, ...lawyer.areas, ...lawyer.languages].map((part) => part ?? '').join(' ').toLowerCase();
      return words.every(profile.contains);
    });
  }

  double score(Lawyer lawyer) {
    // The first area is the main one; others count for less.
    var fit = 0.0;
    for (final (i, area) in areas.indexed) {
      fit += ((lawyer.areas.contains(area) ? 10 : 0) + 3 * (lawyer.resolved[area] ?? 0)) / (i + 1);
    }
    final city = lawyer.city?.toLowerCase() ?? '';
    return fit +
        (city.isNotEmpty && lower.contains(city) ? 15 : 0) +
        (areas.isNotEmpty ? 0 : lawyer.totalResolved) +
        2 * lawyer.rating +
        min(lawyer.years ?? 0, 20) / 5;
  }

  return (areas: areas, results: stableSort(results, (a, b) => score(b).compareTo(score(a))));
}
