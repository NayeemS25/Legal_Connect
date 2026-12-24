import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';

import 'client.dart' show uploadFile;
import 'core.dart';

const _types = ['Judgment', 'Statute', 'Article', 'Report', 'Other'];

class ResearcherHome extends StatelessWidget {
  const ResearcherHome({super.key});

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        load: () => db.from('research_documents').select().order('created_at').limit(1000),
        builder: (context, docs) => [
          IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Expanded(child: StatCard('In the library', '${docs.length}', onTap: () => currentTab.value = 1)),
              const SizedBox(width: 12),
              Expanded(child: StatCard('Added by you', '${docs.where((doc) => doc['uploaded_by'] == myId).length}', onTap: () => currentTab.value = 1)),
            ]),
          ),
          const SizedBox(height: 12),
          AppCard(
            dark: true,
            onTap: () => currentTab.value = 2,
            child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Text analyser', style: TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w700)),
              SizedBox(height: 2),
              Text('Pull dates, sections, courts and amounts out of any text', style: TextStyle(color: Colors.white70)),
            ]),
          ),
          const Heading('Recently added'),
          if (docs.isEmpty) const EmptyState(icon: Icons.menu_book_outlined, title: 'The library is empty', text: 'Add the first document.'),
          for (final doc in docs.take(5)) Padding(padding: const EdgeInsets.only(bottom: 10), child: _DocCard(doc)),
        ],
      );
}

class _DocCard extends StatelessWidget {
  const _DocCard(this.doc);
  final Json doc;

  Future<void> remove(BuildContext context) async {
    if (!await confirm(context, 'Delete this document?', text: '"${doc['title']}" will be removed from the library for everyone.', action: 'Delete', dangerous: true)) return;
    try {
      await db.from('research_documents').delete().eq('id', doc['id'] as Object);
      dataChanged.value++;
      await db.storage.from('research').remove([doc['file_path'] as String]);
    } catch (cause) {
      showMessage(errorText(cause, 'The document was not deleted. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final tags = List<String>.from(doc['tags'] as List? ?? []);
    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(doc['title'] as String, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
        Text(joinDots([doc['document_type'], doc['category'], formatDate(doc['created_at'] as Object)]), style: const TextStyle(color: muted, fontSize: 13)),
        if (doc['summary'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(doc['summary'] as String)),
        if (tags.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(tags.map((tag) => '#$tag').join(' '), style: const TextStyle(color: muted, fontSize: 13))),
        Row(children: [
          TextButton(
            onPressed: () => openFile('research', doc['file_path'] as String).catchError((Object cause) => showMessage(errorText(cause, 'The file could not be opened.'))),
            child: const Text('Open'),
          ),
          if (doc['uploaded_by'] == myId) TextButton(onPressed: () => remove(context), style: TextButton.styleFrom(foregroundColor: danger), child: const Text('Delete')),
        ]),
      ]),
    );
  }
}

class LibraryPage extends StatefulWidget {
  const LibraryPage({super.key});

  @override
  State<LibraryPage> createState() => _LibraryPageState();
}

class _LibraryPageState extends State<LibraryPage> {
  final query = TextEditingController();
  String type = '';

  @override
  void dispose() {
    query.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        load: () => db.from('research_documents').select().order('created_at').limit(1000),
        builder: (context, docs) {
          final words = query.text.toLowerCase().split(RegExp(r'\s+')).where((word) => word.isNotEmpty);
          final visible = docs.where((doc) {
            final text = [doc['title'], doc['category'], doc['summary'], ...(doc['tags'] as List? ?? [])].join(' ').toLowerCase();
            return (type.isEmpty || doc['document_type'] == type) && words.every(text.contains);
          }).toList();
          return [
            TextField(controller: query, onChanged: (_) => setState(() {}), textInputAction: TextInputAction.search, decoration: const InputDecoration(hintText: 'Search title, topic or tags', prefixIcon: Icon(Icons.search))),
            const SizedBox(height: 12),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(children: [
                for (final option in ['', ..._types])
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(label: Text(option.isEmpty ? 'All types' : option), selected: type == option, labelStyle: TextStyle(color: type == option ? Colors.white : ink), onSelected: (_) => setState(() => type = option)),
                  ),
              ]),
            ),
            const SizedBox(height: 12),
            FilledButton.icon(onPressed: () => openPage(context, const AddResearchPage()), icon: const Icon(Icons.add), label: const Text('Add document')),
            const SizedBox(height: 16),
            if (visible.isEmpty) EmptyState(icon: Icons.menu_book_outlined, title: 'No documents found', text: docs.isEmpty ? 'Add the first document to start the library.' : 'Try a different search.'),
            for (final doc in visible) Padding(padding: const EdgeInsets.only(bottom: 10), child: _DocCard(doc)),
          ];
        },
      );
}

class AddResearchPage extends StatefulWidget {
  const AddResearchPage({super.key});

  @override
  State<AddResearchPage> createState() => _AddResearchPageState();
}

class _AddResearchPageState extends State<AddResearchPage> {
  final form = GlobalKey<FormState>();
  final title = TextEditingController();
  final topic = TextEditingController();
  final tags = TextEditingController();
  final summary = TextEditingController();
  String type = _types.first;
  PlatformFile? file;

  @override
  void dispose() {
    for (final field in [title, topic, tags, summary]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> pick() async {
    try {
      final picked = await FilePicker.pickFile(type: FileType.custom, allowedExtensions: ['pdf', 'docx']);
      if (picked != null && mounted) setState(() => file = picked);
    } catch (cause) {
      showMessage(errorText(cause, 'The file could not be opened.'));
    }
  }

  Future<void> save() async {
    if (!isValid(form)) return;
    if (file == null) return showMessage('Choose a PDF or DOCX file first.');
    try {
      await uploadFile(
        file!,
        'research',
        ['pdf', 'docx'],
        (path, _, _) => db.from('research_documents').insert({
          'uploaded_by': myId,
          'title': title.text.trim(),
          'document_type': type,
          'category': orNull(topic.text),
          'tags': splitCommas(tags.text),
          'summary': orNull(summary.text),
          'file_path': path,
        }),
      );
      if (mounted) Navigator.pop(context);
    } catch (cause) {
      showMessage(errorText(cause, 'The document was not added. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Add document')),
        body: Form(
          key: form,
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Notice("Every researcher can read this file. Don't upload confidential client papers.", tone: Tone.waiting),
              const SizedBox(height: 16),
              OutlinedButton.icon(onPressed: pick, icon: const Icon(Icons.upload_file), label: Text(file?.name ?? 'Choose a PDF or DOCX (up to 10MB)', overflow: TextOverflow.ellipsis)),
              const SizedBox(height: 16),
              Field('Title', title, max: 300, caps: TextCapitalization.sentences, validate: (text) => text.isEmpty ? 'Enter a title' : null),
              Choice<String>('Type', type, {for (final option in _types) option: option}, (value) => type = value!),
              Field('Topic (optional)', topic, max: 100, caps: TextCapitalization.sentences),
              Field('Tags, separated by commas (optional)', tags, max: 300),
              Field('Summary (optional)', summary, lines: 3, max: 5000, caps: TextCapitalization.sentences),
              BusyButton(label: 'Add to library', onPressed: save),
            ]),
          ),
        ),
      );
}

const _factLabels = {
  'deadlines': 'Possible deadline',
  'dates': 'Dates',
  'amounts': 'Amounts',
  'provisions': 'Laws and sections',
  'courts': 'Courts',
  'caseNumbers': 'Case numbers',
};

class TextAnalyser extends StatefulWidget {
  const TextAnalyser({super.key});

  @override
  State<TextAnalyser> createState() => _TextAnalyserState();
}

class _TextAnalyserState extends State<TextAnalyser> {
  final text = TextEditingController();
  Json? result;
  String? error;

  @override
  void dispose() {
    text.dispose();
    super.dispose();
  }

  Future<void> analyse() async {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() => error = result = null);
    try {
      final data = await postJson('/api/analyze', {'text': text.text});
      if (mounted) setState(() => result = data);
    } catch (cause) {
      if (mounted) setState(() => error = errorText(cause, 'The text could not be analysed.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final facts = result?['facts'] as Json? ?? {};
    final found = _factLabels.entries.where((entry) => (facts[entry.key] as List? ?? []).isNotEmpty).toList();
    return ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 32), children: [
      const Text('Paste a judgment, notice or contract to pull out the key facts.', style: TextStyle(color: muted)),
      const SizedBox(height: 12),
      TextField(controller: text, onChanged: (_) => setState(() {}), minLines: 8, maxLines: 14, maxLength: 100000, decoration: const InputDecoration(counterText: '', hintText: 'Paste text here')),
      const SizedBox(height: 12),
      BusyButton(label: 'Analyse text', onPressed: text.text.trim().length < 20 ? null : analyse),
      if (error != null) Padding(padding: const EdgeInsets.only(top: 16), child: Notice(error!)),
      if (result != null) ...[
        if (result!['summary'] != null) ...[const Heading('AI summary'), AppCard(child: SelectableText(result!['summary'] as String, style: const TextStyle(height: 1.45)))],
        if (found.isEmpty) const Padding(padding: EdgeInsets.only(top: 16), child: Text('No dates, amounts, sections or courts were recognised.')),
        for (final entry in found) ...[
          Heading(entry.value),
          AppCard(
            child: SizedBox(
              width: double.infinity,
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [for (final fact in facts[entry.key] as List) Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: SelectableText('$fact'))]),
            ),
          ),
        ],
        const SizedBox(height: 12),
        const Text('Found automatically and may miss things. Check against the original text.', style: TextStyle(color: muted, fontSize: 13)),
      ],
    ]);
  }
}
