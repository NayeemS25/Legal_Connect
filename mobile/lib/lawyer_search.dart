import 'package:material_ui/material_ui.dart';

import 'consultations.dart';
import 'core.dart';
import 'lawyers.dart';

const outcomes = {
  'won': ('Won', Tone.good),
  'partly_won': ('Partly won', Tone.good),
  'settled': ('Settled', Tone.info),
  'advised': ('Advised', Tone.plain),
  'lost': ('Not successful', Tone.plain),
};

const _sorts = {'match': 'Best match', 'rating': 'Highest rated', 'experience': 'Most experienced', 'fee': 'Lowest fee'};

int _compare(String sort, Lawyer a, Lawyer b) => switch (sort) {
      'rating' => b.rating.compareTo(a.rating),
      'experience' => (b.years ?? 0) - (a.years ?? 0),
      'fee' => (a.fee ?? double.infinity).compareTo(b.fee ?? double.infinity),
      _ => 0,
    };

class LawyerSearchPage extends StatefulWidget {
  const LawyerSearchPage({super.key});

  @override
  State<LawyerSearchPage> createState() => _LawyerSearchPageState();
}

class _LawyerSearchPageState extends State<LawyerSearchPage> {
  final text = TextEditingController(text: lawyerQuery.value);
  String city = '', language = '', sort = 'match';

  @override
  void initState() {
    super.initState();
    lawyerQuery.addListener(changed);
  }

  @override
  void dispose() {
    lawyerQuery.removeListener(changed);
    text.dispose();
    super.dispose();
  }

  void changed() => setState(() => text.text = lawyerQuery.value);

  void search(String query) {
    FocusManager.instance.primaryFocus?.unfocus();
    lawyerQuery.value = query.trim();
  }

  Widget filter(String label, String value, Map<String, String> options, ValueChanged<String> onChanged) => Padding(
        padding: const EdgeInsets.only(right: 8),
        child: PopupMenuButton<String>(
          tooltip: label,
          initialValue: value,
          onSelected: (next) => setState(() => onChanged(next)),
          itemBuilder: (_) => [for (final option in options.entries) PopupMenuItem(value: option.key, child: Text(option.value))],
          child: Chip(
            label: Text(options[value] ?? label),
            avatar: const Icon(Icons.expand_more, size: 18),
          ),
        ),
      );

  Map<String, String> options(String all, Iterable<String?> values) =>
      {'': all, for (final value in (values.whereType<String>().toSet().toList()..sort())) value: value};

  @override
  Widget build(BuildContext context) => Loader<List<Lawyer>>(
        load: () async => [for (final row in await db.from('lawyer_directory').select()) Lawyer(row)],
        builder: (context, lawyers) {
          final query = lawyerQuery.value;
          final (:areas, :results) = searchLawyers(lawyers, query);
          var visible = results.where((l) => (city.isEmpty || l.city == city) && (language.isEmpty || l.languages.contains(language))).toList();
          if (sort != 'match') visible = stableSort(visible, (a, b) => _compare(sort, a, b));
          return [
            const Text('What do you need help with?', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
            const SizedBox(height: 12),
            TextField(
              controller: text,
              maxLength: 300,
              textInputAction: TextInputAction.search,
              onSubmitted: search,
              decoration: InputDecoration(counterText: '', 
                hintText: 'Divorce lawyer in Mumbai',
                prefixIcon: const Icon(Icons.search),
                suffixIcon: query.isEmpty ? null : IconButton(tooltip: 'Clear search', icon: const Icon(Icons.close), onPressed: () => search('')),
              ),
            ),
            const SizedBox(height: 12),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(children: [
                for (final need in commonNeeds)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(need),
                      selected: query == need,
                      labelStyle: TextStyle(color: query == need ? Colors.white : ink),
                      onSelected: (_) => search(query == need ? '' : need),
                    ),
                  ),
              ]),
            ),
            const Divider(height: 24, color: line),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(children: [
                filter('City', city, options('All cities', lawyers.map((l) => l.city)), (value) => city = value),
                filter('Language', language, options('All languages', lawyers.expand((l) => l.languages)), (value) => language = value),
                filter('Sort by', sort, _sorts, (value) => sort = value),
              ]),
            ),
            const SizedBox(height: 12),
            Semantics(
              liveRegion: true,
              child: Text('${visible.length} ${visible.length == 1 ? 'lawyer' : 'lawyers'}${areas.isEmpty ? '' : ' for ${areas.join(', ')}'}', style: const TextStyle(fontWeight: FontWeight.w600)),
            ),
            const SizedBox(height: 12),
            if (visible.isEmpty)
              EmptyState(
                icon: Icons.person_search_outlined,
                title: 'No lawyers found',
                text: lawyers.isEmpty ? 'No verified lawyers have joined yet. Please check back soon.' : 'Try other words or remove the filters.',
                action: lawyers.isEmpty ? null : 'Show all lawyers',
                onAction: () {
                  setState(() => city = language = '');
                  search('');
                },
              ),
            for (final lawyer in visible)
              Padding(padding: const EdgeInsets.only(bottom: 12), child: _LawyerCard(lawyer: lawyer, areas: areas)),
          ];
        },
      );
}

class _LawyerCard extends StatelessWidget {
  const _LawyerCard({required this.lawyer, required this.areas});
  final Lawyer lawyer;
  final List<String> areas;

  @override
  Widget build(BuildContext context) {
    final matched = areas.fold(0, (sum, area) => sum + (lawyer.resolved[area] ?? 0));
    return AppCard(
      onTap: () => openPage(context, LawyerProfilePage(id: lawyer.userId, area: areas.firstOrNull)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        LawyerHeader(lawyer),
        const Divider(height: 28, color: line),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _Fact('${matched > 0 ? matched : lawyer.totalResolved}', matched > 0 ? 'Similar cases' : 'Cases resolved'),
          _Fact('${lawyer.years ?? '—'}', 'Years'),
          _Fact(formatFee(lawyer.fee), 'Fee'),
        ]),
        const SizedBox(height: 14),
        Row(children: [
          Expanded(
            child: OutlinedButton(
              onPressed: () => openPage(context, LawyerProfilePage(id: lawyer.userId, area: areas.firstOrNull)),
              child: const Text('View profile'),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: FilledButton(onPressed: () => openPage(context, RequestPage(lawyer: lawyer, area: areas.firstOrNull)), child: const Text('Contact')),
          ),
        ]),
      ]),
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact(this.value, this.label);
  final String value;
  final String label;

  @override
  Widget build(BuildContext context) => Expanded(
        child: MergeSemantics(
          child: Column(children: [
            Text(value, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
            Text(label, textAlign: TextAlign.center, style: const TextStyle(color: muted, fontSize: 12)),
          ]),
        ),
      );
}

class LawyerHeader extends StatelessWidget {
  const LawyerHeader(this.lawyer, {super.key, this.large = false});
  final Lawyer lawyer;
  final bool large;

  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Avatar(name: lawyer.name, path: lawyer.photo, radius: large ? 38 : 28),
        const SizedBox(width: 14),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
              Text(lawyer.name, style: TextStyle(fontSize: large ? 21 : 17, fontWeight: FontWeight.w800)),
              lawyer.isDemo ? const StatusBadge('Demo profile', Tone.waiting) : const StatusBadge('✓ Verified', Tone.good),
            ]),
            const SizedBox(height: 2),
            Text(lawyer.headline ?? (lawyer.areas.isEmpty ? 'Lawyer' : lawyer.areas.join(', '))),
            Text(joinDots([lawyer.city, lawyer.languages.join(', ')]), style: const TextStyle(color: muted, fontSize: 13)),
            const SizedBox(height: 4),
            if (lawyer.reviews == 0)
              const Text('No reviews yet', style: TextStyle(color: muted, fontSize: 13))
            else
              Row(children: [
                const Icon(Icons.star_rounded, size: 18, color: star),
                Text(' ${lawyer.rating.toStringAsFixed(1)} ', style: const TextStyle(fontWeight: FontWeight.w700)),
                Text('(${lawyer.reviews} ${lawyer.reviews == 1 ? 'review' : 'reviews'})', style: const TextStyle(color: muted, fontSize: 13)),
              ]),
          ]),
        ),
      ]);
}

class LawyerProfilePage extends StatefulWidget {
  const LawyerProfilePage({super.key, required this.id, this.area});
  final String id;
  final String? area;

  @override
  State<LawyerProfilePage> createState() => _LawyerProfilePageState();
}

class _LawyerProfilePageState extends State<LawyerProfilePage> {
  Lawyer? lawyer;

  Future<(Lawyer?, List<Json>, List<Json>)> load() async {
    final (row, cases, reviews) = await (
      db.from('lawyer_directory').select().eq('user_id', widget.id).maybeSingle(),
      db.from('lawyer_cases').select().eq('lawyer_id', widget.id).order('year'),
      db.from('lawyer_reviews').select().eq('lawyer_id', widget.id).order('created_at').limit(50),
    ).wait;
    final found = row == null ? null : Lawyer(row);
    if (mounted) setState(() => lawyer = found);
    return (found, cases, reviews);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Lawyer profile')),
        bottomNavigationBar: lawyer == null
            ? null
            : Container(
                color: Colors.white,
                child: SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: FilledButton(
                      onPressed: () => openPage(context, RequestPage(lawyer: lawyer!, area: widget.area ?? lawyer!.areas.firstOrNull)),
                      child: const Text('Contact this lawyer'),
                    ),
                  ),
                ),
              ),
        body: Loader(
          load: load,
          builder: (context, data) {
            final (lawyer, cases, reviews) = data;
            if (lawyer == null) return const [EmptyState(icon: Icons.person_off_outlined, title: 'Lawyer not found', text: 'This profile is not available any more.')];
            final facts = {
              'Fee': lawyer.fee == null ? 'Ask for fee' : '${formatFee(lawyer.fee)} per consultation',
              'Experience': lawyer.years == null ? null : '${lawyer.years} years',
              'Cases resolved': '${lawyer.totalResolved}',
              'Completed on Legal Connect': '${lawyer.completedHere}',
              'Education': lawyer.education,
              'Bar registration': lawyer.barNumber,
            };
            return [
              AppCard(child: LawyerHeader(lawyer, large: true)),
              if (lawyer.bio != null) ...[const Heading('About'), AppCard(child: SizedBox(width: double.infinity, child: Text(lawyer.bio!, style: const TextStyle(height: 1.45))))],
              const Heading('Details'),
              AppCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  for (final MapEntry(:key, :value) in facts.entries)
                    if (value != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Expanded(child: Text(key, style: const TextStyle(color: muted))),
                          Expanded(child: Text(value, textAlign: TextAlign.right, style: const TextStyle(fontWeight: FontWeight.w600))),
                        ]),
                      ),
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    for (final area in lawyer.areas) StatusBadge((lawyer.resolved[area] ?? 0) > 0 ? '$area · ${lawyer.resolved[area]} resolved' : area, Tone.plain),
                  ]),
                ]),
              ),
              const Heading('Case history'),
              const Text("Added by the lawyer. Legal Connect does not check these, and past results don't promise the same outcome for you.", style: TextStyle(color: muted, fontSize: 13)),
              const SizedBox(height: 12),
              if (cases.isEmpty) const Text('No cases added yet.'),
              for (final item in cases) Padding(padding: const EdgeInsets.only(bottom: 10), child: AppCard(child: CaseSummary(item))),
              const Heading('Client reviews'),
              if (reviews.isEmpty) const Text('No reviews yet. Clients can review after a completed consultation.'),
              for (final review in reviews) Padding(padding: const EdgeInsets.only(bottom: 10), child: ReviewCard(review)),
            ];
          },
        ),
      );
}

class CaseSummary extends StatelessWidget {
  const CaseSummary(this.item, {super.key, this.trailing});
  final Json item;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final (label, tone) = outcomes[item['outcome']] ?? ('Other', Tone.plain);
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(item['title'] as String, style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 2),
          Text(joinDots([item['case_type'], item['court'], item['year']]), style: const TextStyle(color: muted, fontSize: 13)),
          if (item['summary'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(item['summary'] as String)),
          const SizedBox(height: 8),
          StatusBadge(label, tone),
        ]),
      ),
      ?trailing,
    ]);
  }
}

class ReviewCard extends StatelessWidget {
  const ReviewCard(this.review, {super.key});
  final Json review;

  @override
  Widget build(BuildContext context) => AppCard(
        child: SizedBox(
          width: double.infinity,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Stars(review['rating'] as int),
            if (review['review'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(review['review'] as String)),
            const SizedBox(height: 4),
            Text(formatDate(review['created_at'] as Object), style: const TextStyle(color: muted, fontSize: 12)),
          ]),
        ),
      );
}

class RequestPage extends StatefulWidget {
  const RequestPage({super.key, required this.lawyer, this.area});
  final Lawyer lawyer;
  final String? area;

  @override
  State<RequestPage> createState() => _RequestPageState();
}

class _RequestPageState extends State<RequestPage> {
  final form = GlobalKey<FormState>();
  final message = TextEditingController();
  late String area = widget.area ?? '';
  DateTime? date;
  String? error;

  @override
  void dispose() {
    message.dispose();
    super.dispose();
  }

  Future<void> pickDate() async {
    final today = DateTime.now();
    final picked = await showDatePicker(context: context, initialDate: date ?? today, firstDate: today, lastDate: today.add(const Duration(days: 365)));
    if (picked != null && mounted) setState(() => date = picked);
  }

  Future<void> send() async {
    if (!isValid(form)) return;
    setState(() => error = null);
    try {
      final row = await db
          .from('consultation_requests')
          .insert({
            'client_id': myId,
            'lawyer_id': widget.lawyer.userId,
            'case_type': orNull(area),
            'preferred_date': date?.toIso8601String().substring(0, 10),
            'message': message.text.trim(),
          })
          .select('id')
          .single();
      if (!mounted) return;
      showMessage('Request sent to ${widget.lawyer.name}');
      await Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => ConsultationPage(id: row['id'] as String, viewer: 'client')));
    } catch (cause) {
      if (mounted) setState(() => error = errorText(cause, 'Your request was not sent. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text('Contact ${widget.lawyer.name}')),
        body: Form(
          key: form,
          child: SingleChildScrollView(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('Your request is free to send. You can message each other here once it is accepted.', style: TextStyle(color: muted)),
            const SizedBox(height: 16),
            if (widget.lawyer.isDemo) ...[const Notice('This is a demo profile, not a real lawyer.', tone: Tone.waiting), const SizedBox(height: 16)],
            Choice<String>('Type of case', area, {'': 'Not sure', for (final name in practiceAreas) name: name}, (value) => area = value ?? ''),
            OutlinedButton.icon(
              onPressed: pickDate,
              icon: const Icon(Icons.event_outlined),
              label: Text(date == null ? 'Choose a preferred date (optional)' : 'Preferred date: ${formatDate(date!.toIso8601String())}'),
            ),
            if (date != null) TextButton(onPressed: () => setState(() => date = null), child: const Text('Remove date')),
            const SizedBox(height: 16),
            Field('What do you need help with?', message,
                hint: 'Briefly describe your situation', lines: 5, max: 5000, caps: TextCapitalization.sentences, validate: (text) => text.length < 10 ? 'Write at least 10 characters' : null),
            if (error != null) ...[Notice(error!), const SizedBox(height: 16)],
            BusyButton(label: 'Send request', onPressed: send),
          ])),
        ),
      );
}
