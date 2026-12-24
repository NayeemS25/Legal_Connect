import 'dart:convert';
import 'dart:math';

import 'package:file_picker/file_picker.dart';
import 'package:intl/intl.dart' show DateFormat;
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show FileOptions;

import 'consultations.dart';
import 'core.dart';
import 'lawyers.dart';

String newId() {
  final random = Random.secure();
  final bytes = List.generate(16, (_) => random.nextInt(256));
  bytes[6] = bytes[6] & 0x0f | 0x40;
  bytes[8] = bytes[8] & 0x3f | 0x80;
  final hex = bytes.map((byte) => byte.toRadixString(16).padLeft(2, '0')).join();
  return [hex.substring(0, 8), hex.substring(8, 12), hex.substring(12, 16), hex.substring(16, 20), hex.substring(20)].join('-');
}

// ---------------------------------------------------------------------- home

class ClientHome extends StatelessWidget {
  const ClientHome({super.key});

  @override
  Widget build(BuildContext context) => Loader(
        load: () => (
          db.from('profiles').select('full_name, profile_picture').eq('id', myId).maybeSingle(),
          db.from('documents').select().eq('uploaded_by', myId).order('created_at'),
          db.from('consultation_details').select().eq('client_id', myId).order('created_at'),
          db.from('case_insights').select('id').eq('user_id', myId),
        ).wait,
        builder: (context, data) {
          final (profile, documents, requests, insights) = data;
          final name = profile?['full_name'] as String? ?? 'there';
          final active = requests.where((item) => item['status'] == 'accepted' || item['status'] == 'pending').take(3).toList();
          return [
            Row(children: [
              Expanded(child: Text('Hello, $name', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800))),
              Avatar(name: name, path: profile?['profile_picture'] as String?, radius: 24),
            ]),
            const SizedBox(height: 16),
            AppCard(
              dark: true,
              onTap: () => currentTab.value = 1,
              child: const Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('Find a lawyer', style: TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w700)),
                    SizedBox(height: 2),
                    Text('Search by your problem, such as divorce or unpaid salary', style: TextStyle(color: Colors.white70)),
                  ]),
                ),
                SizedBox(width: 12),
                Icon(Icons.arrow_forward, color: Colors.white),
              ]),
            ),
            const SizedBox(height: 12),
            IntrinsicHeight(
              child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Expanded(child: _Action(Icons.chat_bubble_outline, 'Ask a question', () => currentTab.value = 2)),
                const SizedBox(width: 12),
                Expanded(child: _Action(Icons.description_outlined, 'My documents', () => openPage(context, const DocumentsPage()))),
              ]),
            ),
            const SizedBox(height: 12),
            IntrinsicHeight(
              child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Expanded(child: StatCard('Documents', '${documents.length}', onTap: () => openPage(context, const DocumentsPage()))),
                const SizedBox(width: 12),
                Expanded(child: StatCard('Analysed', '${insights.length}', onTap: () => openPage(context, const DocumentsPage()))),
                const SizedBox(width: 12),
                Expanded(child: StatCard('Requests', '${requests.length}', onTap: () => currentTab.value = 3)),
              ]),
            ),
            const Heading('Your requests'),
            if (active.isEmpty) const Text('No open requests. When you contact a lawyer, you can follow it here.', style: TextStyle(color: muted)),
            for (final item in active) Padding(padding: const EdgeInsets.only(bottom: 10), child: ConsultationCard(item, viewer: 'client')),
            Heading('Recent documents', trailing: TextButton(onPressed: () => openPage(context, const DocumentsPage()), child: const Text('View all'))),
            if (documents.isEmpty) const Text('No documents yet. Upload a notice or contract to pull out the key facts.', style: TextStyle(color: muted)),
            for (final doc in documents.take(3))
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AppCard(onTap: () => openPage(context, DocumentPage(id: doc['id'] as String)), child: DocumentRow(doc)),
              ),
          ];
        },
      );
}

class _Action extends StatelessWidget {
  const _Action(this.icon, this.label, this.onTap);
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AppCard(
        onTap: onTap,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 28),
          const SizedBox(height: 12),
          Text(label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
        ]),
      );
}

// ----------------------------------------------------------------- documents

const _statuses = {
  'pending': ('Not analysed', Tone.plain),
  'processing': ('Analysing', Tone.waiting),
  'completed': ('Analysed', Tone.good),
  'failed': ('Failed', Tone.bad),
};

String _typeOf(String name) {
  final lower = name.toLowerCase();
  if (lower.contains('notice')) return 'legal_notice';
  if (lower.contains('judgment') || lower.contains('court')) return 'judgment';
  if (lower.contains('contract') || lower.contains('agreement')) return 'contract';
  if (lower.contains('property')) return 'property';
  return 'other';
}

bool _canAnalyse(Json doc) => RegExp(r'\.(pdf|docx)$').hasMatch(doc['file_path'] as String);

/// Uploads a file into the user's own folder, then saves its row.
Future<void> uploadFile(PlatformFile file, String bucket, List<String> allowed, Future<void> Function(String path, String type, int size) saveRow) async {
  final extension = file.extension?.toLowerCase() ?? '';
  final type = fileTypes[extension];
  if (type == null || !allowed.contains(extension)) throw AppError('Please choose a ${allowed.join(', ').toUpperCase()} file.');
  final size = await file.length();
  if (size != null && size > maxFileSize) throw const AppError('Please choose a file smaller than 10MB.');
  final bytes = await file.readAsBytes();
  if (bytes.length > maxFileSize) throw const AppError('Please choose a file smaller than 10MB.');

  final path = '$myId/${newId()}.$extension';
  final storage = db.storage.from(bucket);
  await storage.uploadBinary(path, bytes, fileOptions: FileOptions(contentType: type));
  try {
    await saveRow(path, type, bytes.length);
  } catch (_) {
    await storage.remove([path]); // don't leave a file that no row points to
    rethrow;
  }
}

class DocumentRow extends StatelessWidget {
  const DocumentRow(this.doc, {super.key});
  final Json doc;

  @override
  Widget build(BuildContext context) {
    final (label, tone) = _statuses[doc['analysis_status']] ?? _statuses['pending']!;
    return Row(children: [
      Icon(_canAnalyse(doc) ? Icons.description_outlined : Icons.image_outlined, color: muted, size: 28),
      const SizedBox(width: 12),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(doc['document_name'] as String, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
          Text(formatDate(doc['created_at'] as Object), style: const TextStyle(color: muted, fontSize: 13)),
        ]),
      ),
      const SizedBox(width: 8),
      StatusBadge(label, tone),
    ]);
  }
}

class DocumentsPage extends StatefulWidget {
  const DocumentsPage({super.key});

  @override
  State<DocumentsPage> createState() => _DocumentsPageState();
}

class _DocumentsPageState extends State<DocumentsPage> {
  String? uploading;

  Future<void> upload() async {
    var done = 0;
    try {
      final files = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: fileTypes.keys.toList());
      for (final file in files) {
        if (!mounted) return;
        setState(() => uploading = file.name);
        await uploadFile(
          file,
          'documents',
          fileTypes.keys.toList(),
          (path, type, size) => db.from('documents').insert({
            'uploaded_by': myId,
            'document_name': file.name,
            'document_type': _typeOf(file.name),
            'file_path': path,
            'file_type': type,
            'file_size': size,
          }),
        );
        done++;
      }
      if (done > 0) showMessage(done == 1 ? 'Document uploaded' : '$done documents uploaded');
    } catch (error) {
      showMessage('${uploading ?? 'File'}: ${errorText(error, 'Upload failed. Please try again.')}');
    } finally {
      if (mounted) setState(() => uploading = null);
      dataChanged.value++;
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('My documents')),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: uploading == null ? upload : null,
          backgroundColor: ink,
          foregroundColor: Colors.white,
          icon: uploading == null ? const Icon(Icons.upload_file) : const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)),
          label: Text(uploading == null ? 'Upload' : 'Uploading'),
        ),
        body: Loader<List<Json>>(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
          load: () => db.from('documents').select().eq('uploaded_by', myId).order('created_at'),
          builder: (context, documents) => [
            if (documents.isEmpty)
              const EmptyState(icon: Icons.upload_file, title: 'No documents yet', text: 'Upload a legal notice, judgment or contract. PDF, DOCX, JPG or PNG, up to 10MB.'),
            for (final doc in documents)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AppCard(onTap: () => openPage(context, DocumentPage(id: doc['id'] as String)), child: DocumentRow(doc)),
              ),
          ],
        ),
      );
}

String reportText(Json insight) => [
      insight['case_title'] ?? 'Document analysis',
      'Analysed: ${formatDate(insight['created_at'] as Object)}',
      '\nSUMMARY\n${insight['analysis_summary'] ?? ''}',
      '\nKEY FACTS FOUND\n${(insight['key_findings'] as List? ?? []).isEmpty ? 'None' : (insight['key_findings'] as List).map((fact) => '- $fact').join('\n')}',
      '\nGenerated automatically by Legal Connect. Not legal advice. Check the original document.',
    ].join('\n');

class DocumentPage extends StatelessWidget {
  const DocumentPage({super.key, required this.id});
  final String id;

  Future<void> guarded(Future<void> Function() action, String fallback) async {
    try {
      await action();
    } catch (error) {
      showMessage(errorText(error, fallback));
    }
  }

  Future<void> analyse() => guarded(() async {
        try {
          await postJson('/api/analyze', {'documentId': id});
          showMessage('Analysis ready');
        } finally {
          dataChanged.value++;
        }
      }, 'The document could not be analysed.');

  Future<void> saveReport(Json insight) => guarded(() async {
        final saved = await FilePicker.saveFile(fileName: 'legal-connect-report.txt', mimeType: 'text/plain', bytes: utf8.encode(reportText(insight)));
        if (saved != null) showMessage('Report saved');
      }, 'The report could not be saved.');

  Future<void> remove(BuildContext context, Json doc) async {
    if (!await confirm(context, 'Delete this document?', text: '"${doc['document_name']}" and its analysis will be removed.', action: 'Delete', dangerous: true)) return;
    await guarded(() async {
      await db.from('documents').delete().eq('id', id);
      if (context.mounted) Navigator.pop(context);
      await db.storage.from('documents').remove([doc['file_path'] as String]);
    }, 'The document was not deleted. Please try again.');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Document')),
        body: Loader(
          load: () => (
            db.from('documents').select().eq('id', id).maybeSingle(),
            db.from('case_insights').select().eq('document_id', id).order('created_at').limit(1).maybeSingle(),
          ).wait,
          builder: (context, data) {
            final (doc, insight) = data;
            if (doc == null) return const [EmptyState(icon: Icons.search_off, title: 'Not found', text: 'This document was deleted.')];
            final facts = insight?['key_findings'] as List? ?? [];
            return [
              AppCard(child: DocumentRow(doc)),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(child: BusyButton(label: 'Open file', outlined: true, onPressed: () => guarded(() => openFile('documents', doc['file_path'] as String), 'The file could not be opened.'))),
                const SizedBox(width: 12),
                Expanded(child: OutlinedButton(onPressed: () => remove(context, doc), style: OutlinedButton.styleFrom(foregroundColor: danger, side: const BorderSide(color: danger)), child: const Text('Delete'))),
              ]),
              const SizedBox(height: 12),
              if (_canAnalyse(doc)) ...[
                BusyButton(label: insight == null ? 'Analyse document' : 'Analyse again', onPressed: analyse),
                const SizedBox(height: 8),
                const Text("This may send the document's text to our AI provider for a summary.", style: TextStyle(color: muted, fontSize: 13)),
              ] else
                const Notice("Images are stored but can't be analysed. Upload a PDF or DOCX for that.", tone: Tone.waiting),
              if (insight != null) ...[
                const Heading('Summary'),
                AppCard(child: SizedBox(width: double.infinity, child: SelectableText(insight['analysis_summary'] as String? ?? '', style: const TextStyle(height: 1.45)))),
                const Heading('Key facts found'),
                AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    if (facts.isEmpty) const Text('No key facts were recognised.'),
                    for (final fact in facts)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('•  '), Expanded(child: SelectableText('$fact'))]),
                      ),
                  ]),
                ),
                const SizedBox(height: 12),
                BusyButton(label: 'Save report', outlined: true, onPressed: () => saveReport(insight)),
                const SizedBox(height: 8),
                const Text('Found automatically and may miss things. Not legal advice.', style: TextStyle(color: muted, fontSize: 13)),
              ],
            ];
          },
        ),
      );
}

// ---------------------------------------------------------------------- chat

typedef _Turn = ({bool mine, String text, String? document, DateTime time});

class ChatPage extends StatefulWidget {
  const ChatPage({super.key});

  @override
  State<ChatPage> createState() => _ChatPageState();
}

class _ChatPageState extends State<ChatPage> {
  final input = TextEditingController();
  final scroll = ScrollController();
  String session = newId();
  List<_Turn> turns = [];
  Json? attached;
  bool loading = true;
  bool sending = false;

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    input.dispose();
    scroll.dispose();
    super.dispose();
  }

  Future<void> load() async {
    try {
      final rows = await db.from('legal_questions').select('question, ai_answer, created_at, documents(document_name)').eq('user_id', myId).order('created_at').limit(50);
      if (!mounted) return;
      setState(() => turns = [
            for (final row in rows.reversed) ...[
              (mine: true, text: row['question'] as String, document: (row['documents'] as Map?)?['document_name'] as String?, time: DateTime.parse(row['created_at'] as String).toLocal()),
              if (row['ai_answer'] != null) (mine: false, text: row['ai_answer'] as String, document: null, time: DateTime.parse(row['created_at'] as String).toLocal()),
            ],
          ]);
    } catch (error) {
      showMessage(errorText(error, 'Could not load your earlier questions.'));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<List<Json>> documents() => db.from('documents').select('id, document_name, created_at').eq('uploaded_by', myId).order('created_at');

  Future<void> attach() async {
    try {
      final docs = await documents();
      if (!mounted) return;
      final chosen = await showModalBottomSheet<Json>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        builder: (context) => SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.7),
            child: ListView(shrinkWrap: true, children: [
              const Padding(padding: EdgeInsets.fromLTRB(16, 0, 16, 8), child: Text('Attach a document', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
              for (final doc in docs)
                ListTile(
                  leading: const Icon(Icons.description_outlined),
                  title: Text(doc['document_name'] as String),
                  subtitle: Text(formatDate(doc['created_at'] as Object)),
                  onTap: () => Navigator.pop(context, doc),
                ),
              ListTile(leading: const Icon(Icons.upload_file), title: Text(docs.isEmpty ? 'No documents yet. Upload one' : 'Upload another document'), onTap: () => Navigator.pop(context, <String, dynamic>{})),
            ]),
          ),
        ),
      );
      if (!mounted || chosen == null) return;
      if (chosen.isEmpty) {
        await openPage(context, const DocumentsPage());
      } else {
        setState(() => attached = chosen);
      }
    } catch (error) {
      showMessage(errorText(error, 'Could not load your documents.'));
    }
  }

  Future<void> send() async {
    final question = input.text.trim();
    if (question.isEmpty || sending) return;
    setState(() => sending = true);
    final before = turns;
    final mySession = session;
    try {
      // Typing the name of an uploaded document attaches it, like the paperclip does.
      final document = attached ??
          (await documents()).where((doc) => question.toLowerCase().contains((doc['document_name'] as String).toLowerCase())).firstOrNull;
      if (!mounted) return;
      setState(() {
        turns = [...before, (mine: true, text: question, document: document?['document_name'] as String?, time: DateTime.now())];
        input.clear();
      });
      final reply = await postJson('/api/chat', {'question': question, 'sessionId': mySession, 'documentId': document?['id']});
      if (!mounted || session != mySession) return;
      setState(() {
        turns = [...turns, (mine: false, text: reply['answer'] as String, document: null, time: DateTime.now())];
        attached = null;
      });
    } catch (error) {
      showMessage(errorText(error, 'Your question was not sent. Please try again.'));
      if (mounted && session == mySession) {
        setState(() {
          turns = before;
          input.text = question;
        });
      }
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  void newChat() => setState(() {
        turns = [];
        session = newId();
        attached = null;
        input.clear();
      });

  void findLawyer() {
    final last = turns.where((turn) => turn.mine).lastOrNull?.text ?? '';
    final text = last.length > 300 ? last.substring(0, 300) : last;
    lawyerQuery.value = findAreas(text).isEmpty ? '' : text;
    currentTab.value = 1;
  }

  Widget bubble(_Turn turn) => Align(
        alignment: turn.mine ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.86),
          decoration: BoxDecoration(color: turn.mine ? ink : Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: turn.mine ? ink : line)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (turn.document != null)
              Row(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.attach_file, size: 14, color: Colors.white70),
                Flexible(child: Text(turn.document!, style: const TextStyle(color: Colors.white70, fontSize: 12))),
              ]),
            SelectableText(turn.text, style: TextStyle(color: turn.mine ? Colors.white : ink, height: 1.4)),
            const SizedBox(height: 2),
            Text(DateFormat('d MMM, h:mm a').format(turn.time), style: TextStyle(color: turn.mine ? Colors.white70 : muted, fontSize: 11)),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) => Column(children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
          child: Row(children: [
            const Expanded(child: Text('AI answers can be wrong and are not legal advice.', style: TextStyle(color: muted, fontSize: 13))),
            if (turns.isNotEmpty) TextButton(onPressed: sending ? null : newChat, child: const Text('New chat')),
          ]),
        ),
        const Divider(height: 1, color: line),
        Expanded(
          child: loading
              ? const Center(child: CircularProgressIndicator(semanticsLabel: 'Loading'))
              : turns.isEmpty
                  ? ListView(padding: const EdgeInsets.all(16), children: [
                      const SizedBox(height: 12),
                      const Text('How can I help you today?', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                      const SizedBox(height: 4),
                      const Text('Ask about laws, procedures and your rights in India.', style: TextStyle(color: muted)),
                      const SizedBox(height: 16),
                      for (final question in const ['What are my rights as a tenant?', 'How do I file a consumer complaint?', 'What is the process for registering a property?', 'How can I get bail?'])
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: AppCard(
                            onTap: () => setState(() => input.text = question),
                            child: Row(children: [Expanded(child: Text(question)), const Icon(Icons.north_west, size: 18, color: muted)]),
                          ),
                        ),
                    ])
                  // Reversed, so the newest message is always in view.
                  : ListView(controller: scroll, reverse: true, padding: const EdgeInsets.all(16), children: [
                      if (!sending && !turns.last.mine)
                        Align(alignment: Alignment.centerLeft, child: OutlinedButton.icon(onPressed: findLawyer, icon: const Icon(Icons.search), label: const Text('Find a lawyer for this'))),
                      if (sending) const Padding(padding: EdgeInsets.all(8), child: Text('Writing an answer...', style: TextStyle(color: muted))),
                      const SizedBox(height: 6),
                      for (final turn in turns.reversed) bubble(turn),
                    ]),
        ),
        Container(
          decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: line))),
          padding: const EdgeInsets.fromLTRB(8, 8, 12, 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (attached != null)
              Padding(
                padding: const EdgeInsets.only(left: 8, bottom: 8),
                child: InputChip(avatar: const Icon(Icons.attach_file, size: 18), label: Text(attached!['document_name'] as String), onDeleted: () => setState(() => attached = null)),
              ),
            Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              IconButton(tooltip: 'Attach a document', onPressed: sending ? null : attach, icon: const Icon(Icons.attach_file)),
              Expanded(
                child: TextField(controller: input, enabled: !sending, minLines: 1, maxLines: 5, maxLength: 5000, textCapitalization: TextCapitalization.sentences, decoration: const InputDecoration(counterText: '', hintText: 'Ask a question')),
              ),
              const SizedBox(width: 8),
              IconButton.filled(tooltip: 'Send question', onPressed: sending ? null : send, style: IconButton.styleFrom(minimumSize: const Size(48, 48)), icon: const Icon(Icons.send_rounded)),
            ]),
            const Padding(
              padding: EdgeInsets.fromLTRB(8, 6, 8, 0),
              child: Text('Sent to our AI provider. Leave out names and ID numbers.', style: TextStyle(color: muted, fontSize: 12)),
            ),
          ]),
        ),
      ]);
}
