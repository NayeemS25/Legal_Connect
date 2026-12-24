import 'package:material_ui/material_ui.dart';

import 'consultations.dart';
import 'core.dart';
import 'lawyer_search.dart';
import 'lawyers.dart';

const _verification = {
  'verified': ('You are verified. Clients can find you and send requests.', Tone.good),
  'pending': ('Your bar registration is waiting to be checked. Clients cannot find you yet.', Tone.waiting),
  'rejected': ('Your bar registration could not be verified. Please check your details.', Tone.bad),
};

class LawyerHome extends StatelessWidget {
  const LawyerHome({super.key});

  @override
  Widget build(BuildContext context) => Loader(
        load: () => (
          db.from('consultation_details').select().eq('lawyer_id', myId).order('created_at'),
          db.from('lawyer_profiles').select('verification_status').eq('user_id', myId).maybeSingle(),
          db.from('ratings').select('rating').eq('lawyer_id', myId),
        ).wait,
        builder: (context, data) {
          final (items, profile, ratings) = data;
          int count(String status) => items.where((item) => item['status'] == status).length;
          final pending = items.where((item) => item['status'] == 'pending').take(5).toList();
          final average = ratings.isEmpty ? '—' : (ratings.fold(0, (sum, row) => sum + (row['rating'] as int)) / ratings.length).toStringAsFixed(1);
          final (text, tone) = _verification[profile?['verification_status']] ?? _verification['pending']!;
          Widget pair(Widget a, Widget b) => IntrinsicHeight(
                child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Expanded(child: a), const SizedBox(width: 12), Expanded(child: b)]),
              );
          return [
            Notice(text, tone: tone),
            const SizedBox(height: 12),
            pair(StatCard('New requests', '${count('pending')}', onTap: () => currentTab.value = 1), StatCard('Active cases', '${count('accepted')}', onTap: () => currentTab.value = 1)),
            const SizedBox(height: 12),
            pair(StatCard('Completed', '${count('completed')}', onTap: () => currentTab.value = 1), StatCard('Average rating', average, onTap: () => currentTab.value = 3)),
            const Heading('Requests waiting for you'),
            if (pending.isEmpty) const EmptyState(icon: Icons.inbox_outlined, title: 'No new requests', text: 'New client requests will appear here.'),
            for (final item in pending) Padding(padding: const EdgeInsets.only(bottom: 10), child: ConsultationCard(item, viewer: 'lawyer')),
          ];
        },
      );
}

class LawyerClients extends StatelessWidget {
  const LawyerClients({super.key});

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        load: () => db.from('consultation_details').select().eq('lawyer_id', myId).inFilter('status', ['accepted', 'completed']).order('created_at'),
        builder: (context, items) {
          final clients = <String, List<Json>>{};
          for (final item in items) {
            clients.putIfAbsent(item['client_id'] as String, () => []).add(item);
          }
          return [
            if (clients.isEmpty) const EmptyState(icon: Icons.people_outline, title: 'No clients yet', text: 'Accept a request to see the client here.'),
            for (final cases in clients.values) ...[
              Heading(cases.first['client_name'] as String),
              for (final item in cases) Padding(padding: const EdgeInsets.only(bottom: 10), child: ConsultationCard(item, viewer: 'lawyer')),
            ],
          ];
        },
      );
}

class LawyerRatings extends StatelessWidget {
  const LawyerRatings({super.key});

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        load: () => db.from('ratings').select().eq('lawyer_id', myId).order('created_at'),
        builder: (context, ratings) => [
          if (ratings.isEmpty)
            const EmptyState(icon: Icons.star_outline, title: 'No ratings yet', text: 'Clients can rate you once a consultation is completed.')
          else ...[
            Text((ratings.fold(0, (sum, row) => sum + (row['rating'] as int)) / ratings.length).toStringAsFixed(1), style: const TextStyle(fontSize: 44, fontWeight: FontWeight.w800)),
            Text('out of 5, from ${ratings.length} ${ratings.length == 1 ? 'rating' : 'ratings'}', style: const TextStyle(color: muted)),
            const SizedBox(height: 16),
          ],
          for (final row in ratings) Padding(padding: const EdgeInsets.only(bottom: 10), child: ReviewCard(row)),
        ],
      );
}

/// What clients see on the lawyer's public profile.
class ProfessionalDetailsPage extends StatefulWidget {
  const ProfessionalDetailsPage({super.key});

  @override
  State<ProfessionalDetailsPage> createState() => _ProfessionalDetailsPageState();
}

class _ProfessionalDetailsPageState extends State<ProfessionalDetailsPage> {
  final form = GlobalKey<FormState>();
  final fields = {for (final key in ['headline', 'bar_registration_number', 'years_of_experience', 'consultation_fee', 'location', 'languages', 'education', 'bio']) key: TextEditingController()};
  final areas = <String>{};
  String status = 'pending';
  bool loaded = false;
  Object? error;

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    for (final field in fields.values) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> load() async {
    try {
      final row = await db.from('lawyer_profiles').select().eq('user_id', myId).single();
      if (!mounted) return;
      setState(() {
        for (final MapEntry(:key, value: field) in fields.entries) {
          final value = row[key];
          field.text = value is List ? value.join(', ') : '${value ?? ''}';
        }
        areas.addAll(List<String>.from(row['specialization'] as List));
        status = row['verification_status'] as String;
        loaded = true;
      });
    } catch (cause) {
      if (mounted) setState(() => error = cause);
    }
  }

  String text(String key) => fields[key]!.text;

  String? number(String text, num max) {
    if (text.isEmpty) return null;
    final value = num.tryParse(text);
    return value == null || value < 0 || value > max ? 'Enter a number from 0 to $max' : null;
  }

  Future<void> save() async {
    if (!isValid(form)) return;
    try {
      final row = await db
          .from('lawyer_profiles')
          .update({
            for (final key in ['headline', 'bar_registration_number', 'location', 'education', 'bio']) key: orNull(text(key)),
            'specialization': practiceAreas.where(areas.contains).toList(),
            'years_of_experience': int.tryParse(text('years_of_experience').trim()),
            'consultation_fee': num.tryParse(text('consultation_fee').trim()),
            'languages': splitCommas(text('languages')),
          })
          .eq('user_id', myId)
          .select('verification_status')
          .single();
      if (mounted) setState(() => status = row['verification_status'] as String);
      showMessage('Professional details saved');
    } catch (cause) {
      showMessage(errorText(cause, 'Could not save. Please check the details and try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Professional details')),
        body: !loaded
            ? Center(
                child: error == null
                    ? const CircularProgressIndicator(semanticsLabel: 'Loading')
                    : EmptyState(
                        icon: Icons.cloud_off_outlined,
                        title: 'Could not load your details',
                        text: errorText(error!, 'Please try again.'),
                        action: 'Try again',
                        onAction: () {
                          setState(() => error = null);
                          load();
                        }))
            : Form(
                key: form,
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 40),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Notice(_verification[status]!.$1, tone: _verification[status]!.$2),
                    const SizedBox(height: 20),
                    Field('Headline', fields['headline']!, hint: 'Divorce and child custody lawyer', max: 160, caps: TextCapitalization.sentences),
                    Field('Bar Council registration number', fields['bar_registration_number']!, max: 50, help: 'Changing this number means you must be verified again.'),
                    const Text('Practice areas', style: TextStyle(fontWeight: FontWeight.w600)),
                    const SizedBox(height: 8),
                    Wrap(spacing: 8, children: [
                      for (final area in practiceAreas)
                        FilterChip(
                          label: Text(area),
                          selected: areas.contains(area),
                          labelStyle: TextStyle(color: areas.contains(area) ? Colors.white : ink),
                          onSelected: (on) => setState(() => on ? areas.add(area) : areas.remove(area)),
                        ),
                    ]),
                    const SizedBox(height: 16),
                    Field('Years of experience', fields['years_of_experience']!, keyboard: TextInputType.number, validate: (text) => number(text, 80) ?? (text.contains('.') ? 'Enter a whole number' : null)),
                    Field('Consultation fee (₹)', fields['consultation_fee']!, keyboard: TextInputType.number, validate: (text) => number(text, 9999999)),
                    Field('City', fields['location']!, max: 100, caps: TextCapitalization.words),
                    Field('Languages, separated by commas', fields['languages']!, caps: TextCapitalization.words),
                    Field('Education', fields['education']!, max: 300, caps: TextCapitalization.sentences),
                    Field('About you', fields['bio']!, lines: 4, max: 5000, caps: TextCapitalization.sentences),
                    BusyButton(label: 'Save', onPressed: save),
                  ]),
                ),
              ),
      );
}

class CaseHistoryPage extends StatelessWidget {
  const CaseHistoryPage({super.key});

  Future<void> remove(BuildContext context, Json item) async {
    if (!await confirm(context, 'Remove this case?', text: '"${item['title']}" will no longer show on your profile.', action: 'Remove', dangerous: true)) return;
    try {
      await db.from('lawyer_cases').delete().eq('id', item['id'] as Object);
      dataChanged.value++;
    } catch (cause) {
      showMessage(errorText(cause, 'The case was not removed. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Case history')),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: () => openPage(context, const AddCasePage()),
          backgroundColor: ink,
          foregroundColor: Colors.white,
          icon: const Icon(Icons.add),
          label: const Text('Add case'),
        ),
        body: Loader<List<Json>>(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
          load: () => db.from('lawyer_cases').select().eq('lawyer_id', myId).order('year'),
          builder: (context, cases) => [
            const Text('Clients see this on your profile, and it helps them find you. List only real cases, and never include client names or confidential details.', style: TextStyle(color: muted)),
            const SizedBox(height: 16),
            if (cases.isEmpty) const EmptyState(icon: Icons.gavel_outlined, title: 'No cases yet', text: 'Add your first past case.'),
            for (final item in cases)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AppCard(child: CaseSummary(item, trailing: IconButton(tooltip: 'Remove ${item['title']}', icon: const Icon(Icons.delete_outline, color: danger), onPressed: () => remove(context, item)))),
              ),
          ],
        ),
      );
}

class AddCasePage extends StatefulWidget {
  const AddCasePage({super.key});

  @override
  State<AddCasePage> createState() => _AddCasePageState();
}

class _AddCasePageState extends State<AddCasePage> {
  final form = GlobalKey<FormState>();
  final title = TextEditingController();
  final court = TextEditingController();
  final year = TextEditingController(text: '${DateTime.now().year}');
  final summary = TextEditingController();
  String type = practiceAreas.first;
  String outcome = 'won';

  @override
  void dispose() {
    for (final field in [title, court, year, summary]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> save() async {
    if (!isValid(form)) return;
    try {
      await db.from('lawyer_cases').insert({
        'lawyer_id': myId,
        'title': title.text.trim(),
        'case_type': type,
        'outcome': outcome,
        'court': orNull(court.text),
        'year': int.parse(year.text.trim()),
        'summary': orNull(summary.text),
      });
      if (mounted) Navigator.pop(context);
    } catch (cause) {
      showMessage(errorText(cause, 'The case was not saved. Please check the details and try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Add case')),
        body: Form(
          key: form,
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Field('Case, in a few words', title, hint: 'Mutual consent divorce with shared custody', max: 160, caps: TextCapitalization.sentences, validate: (text) => text.length < 5 ? 'Write at least 5 characters' : null),
              Choice<String>('Type', type, {for (final area in practiceAreas) area: area}, (value) => type = value!),
              Choice<String>('Result', outcome, {for (final entry in outcomes.entries) entry.key: entry.value.$1}, (value) => outcome = value!),
              Field('Court (optional)', court, max: 120, caps: TextCapitalization.words),
              Field('Year', year, keyboard: TextInputType.number, validate: (text) {
                final value = int.tryParse(text);
                return value == null || value < 1950 || value > DateTime.now().year ? 'Enter a year from 1950 to ${DateTime.now().year}' : null;
              }),
              Field('What you did (optional)', summary, lines: 3, max: 1000, caps: TextCapitalization.sentences),
              BusyButton(label: 'Save case', onPressed: save),
            ]),
          ),
        ),
      );
}
