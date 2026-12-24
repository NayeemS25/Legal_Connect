import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'core.dart';
import 'lawyer_search.dart';

const _tones = {'pending': Tone.waiting, 'accepted': Tone.good, 'rejected': Tone.bad, 'completed': Tone.plain};

StatusBadge consultationBadge(Json item) => StatusBadge(capitalise(item['status'] as String), _tones[item['status']] ?? Tone.plain);

/// All requests of a client, or all cases of a lawyer.
class ConsultationList extends StatefulWidget {
  const ConsultationList({super.key, required this.viewer});
  final String viewer;

  @override
  State<ConsultationList> createState() => _ConsultationListState();
}

class _ConsultationListState extends State<ConsultationList> {
  String status = '';

  @override
  Widget build(BuildContext context) {
    final isClient = widget.viewer == 'client';
    return Loader<List<Json>>(
      load: () => db.from('consultation_details').select().eq('${widget.viewer}_id', myId).order('created_at'),
      builder: (context, items) {
        final visible = items.where((item) => status.isEmpty || item['status'] == status).toList();
        return [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(children: [
              for (final option in ['', ..._tones.keys])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(option.isEmpty ? 'All' : capitalise(option)),
                    selected: status == option,
                    labelStyle: TextStyle(color: status == option ? Colors.white : ink),
                    onSelected: (_) => setState(() => status = option),
                  ),
                ),
            ]),
          ),
          const SizedBox(height: 16),
          if (visible.isEmpty)
            EmptyState(
              icon: Icons.forum_outlined,
              title: 'Nothing here yet',
              text: isClient ? 'Requests you send to lawyers appear here.' : 'Client requests will appear here. You must be verified before clients can find you.',
              action: isClient ? 'Find a lawyer' : null,
              onAction: () => currentTab.value = 1,
            ),
          for (final item in visible) Padding(padding: const EdgeInsets.only(bottom: 10), child: ConsultationCard(item, viewer: widget.viewer)),
        ];
      },
    );
  }
}

class ConsultationCard extends StatelessWidget {
  const ConsultationCard(this.item, {super.key, required this.viewer});
  final Json item;
  final String viewer;

  @override
  Widget build(BuildContext context) {
    final name = item[viewer == 'client' ? 'lawyer_name' : 'client_name'] as String;
    return AppCard(
      onTap: () => openPage(context, ConsultationPage(id: item['id'] as String, viewer: viewer)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Avatar(name: name, radius: 22),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            Text(joinDots([item['case_type'] ?? 'Consultation', formatDate(item['created_at'] as Object)]), style: const TextStyle(color: muted, fontSize: 13)),
            if (item['message'] != null) Text(item['message'] as String, maxLines: 1, overflow: TextOverflow.ellipsis),
          ]),
        ),
        const SizedBox(width: 8),
        consultationBadge(item),
      ]),
    );
  }
}

/// One consultation: the request, the answer, messages and the rating.
class ConsultationPage extends StatefulWidget {
  const ConsultationPage({super.key, required this.id, required this.viewer});
  final String id;
  final String viewer;

  @override
  State<ConsultationPage> createState() => _ConsultationPageState();
}

class _ConsultationPageState extends State<ConsultationPage> {
  final draft = TextEditingController();
  final scroll = ScrollController();
  Json? item;
  List<Json> messages = [];
  Json? rating;
  bool loaded = false;
  Object? error;
  bool sending = false;
  bool loading = false;
  bool loadAgain = false;
  bool live = false;
  DateTime lastLoad = DateTime.now();
  late final Timer timer;
  late final RealtimeChannel channel;

  bool get isClient => widget.viewer == 'client';
  String get status => item!['status'] as String;
  String get otherName => item![isClient ? 'lawyer_name' : 'client_name'] as String;

  @override
  void initState() {
    super.initState();
    load();
    // Supabase Realtime (a WebSocket) says when a new message arrives.
    channel = db
        .channel('messages:${widget.id}')
        .onPostgresChanges(
          event: PostgresChangeEvent.insert,
          schema: 'public',
          table: 'messages',
          filter: PostgresChangeFilter(type: PostgresChangeFilterType.eq, column: 'consultation_id', value: widget.id),
          callback: (_) => load(),
        )
        .onSystemEvents((payload) {
          if (payload is! Map || payload['extension'] != 'postgres_changes') return;
          live = payload['status'] == 'ok';
          if (live) load(); // catches anything sent while disconnected
        })
        .subscribe((status, _) {
          if (status != RealtimeSubscribeStatus.subscribed) live = false;
        });
    // Backup: check every 5 seconds without Realtime, every 30 with it.
    // A waiting request is always checked every 5 seconds for the answer.
    timer = Timer.periodic(const Duration(seconds: 5), (_) {
      final active = WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed;
      if (!active || loading || !loaded || error != null || item == null) return;
      final wait = status == 'accepted' && live ? 30 : 4;
      if ((status == 'accepted' || status == 'pending') && DateTime.now().difference(lastLoad).inSeconds >= wait) load();
    });
  }

  @override
  void dispose() {
    timer.cancel();
    db.removeChannel(channel);
    draft.dispose();
    scroll.dispose();
    super.dispose();
  }

  Future<void> load() async {
    // A message that arrives during a load is picked up by one more load.
    loadAgain = true;
    if (loading) return;
    loading = true;
    while (loadAgain && mounted) {
      loadAgain = false;
      lastLoad = DateTime.now();
      await loadOnce();
    }
    loading = false;
  }

  Future<void> loadOnce() async {
    try {
      final row = await db.from('consultation_details').select().eq('id', widget.id).maybeSingle();
      final rows = row == null ? <Json>[] : await db.from('messages').select().eq('consultation_id', widget.id).order('created_at').limit(200);
      final rated = row != null && row['status'] == 'completed' ? await db.from('ratings').select().eq('consultation_id', widget.id).maybeSingle() : null;
      if (!mounted) return;
      final isNew = rows.length != messages.length;
      setState(() {
        item = row;
        messages = rows.reversed.toList();
        rating = rated;
        loaded = true;
        error = null;
      });
      if (isNew) scrollToEnd();
      final unread = [for (final message in rows) if (message['receiver_id'] == myId && message['read'] != true) message['id'] as String];
      if (unread.isNotEmpty) await db.from('messages').update({'read': true}).inFilter('id', unread);
    } catch (cause) {
      if (mounted && !loaded) setState(() => error = cause);
    }
  }

  void scrollToEnd() => WidgetsBinding.instance.addPostFrameCallback((_) {
        if (scroll.hasClients && status == 'accepted') {
          scroll.animateTo(scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 200), curve: Curves.easeOut);
        }
      });

  Future<void> setStatus(String next) async {
    try {
      await db
          .from('consultation_requests')
          .update({'status': next, if (status == 'pending') 'lawyer_response': ?orNull(draft.text)})
          .eq('id', widget.id)
          .select('id')
          .single();
      draft.clear();
      await load();
    } catch (cause) {
      showMessage(errorText(cause, 'Could not update the request. Please try again.'));
    }
  }

  Future<void> complete() async {
    if (await confirm(context, 'Mark as completed?', text: 'Messaging will close and the client can rate you.', action: 'Mark as completed')) {
      await setStatus('completed');
    }
  }

  Future<void> send() async {
    final text = draft.text.trim();
    if (text.isEmpty || sending) return;
    setState(() => sending = true);
    try {
      await db.from('messages').insert({
        'consultation_id': widget.id,
        'sender_id': myId,
        'receiver_id': item![isClient ? 'lawyer_id' : 'client_id'],
        'message': text,
      });
      draft.clear();
      await load();
    } catch (cause) {
      showMessage(errorText(cause, 'Your message was not sent. Please try again.'));
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  Widget quote(String title, Object? text) => text == null
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(top: 14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(color: muted, fontSize: 13)),
            Text('$text', style: const TextStyle(height: 1.4)),
          ]),
        );

  Widget details() => AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(item!['case_type'] as String? ?? 'Consultation', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700))),
            consultationBadge(item!),
          ]),
          Text('Requested ${formatDate(item!['created_at'] as Object)}', style: const TextStyle(color: muted, fontSize: 13)),
          if (item!['preferred_date'] != null) Text('Preferred date: ${formatDate(item!['preferred_date'] as Object)}', style: const TextStyle(color: muted, fontSize: 13)),
          quote(isClient ? 'Your request' : "Client's request", item!['message']),
          quote(isClient ? "Lawyer's response" : 'Your response', item!['lawyer_response']),
        ]),
      );

  Widget bubble(Json message) {
    final mine = message['sender_id'] == myId;
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.78),
        decoration: BoxDecoration(color: mine ? ink : Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: mine ? ink : line)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(message['message'] as String, style: TextStyle(color: mine ? Colors.white : ink, height: 1.35)),
          const SizedBox(height: 2),
          Text(formatDateTime(message['created_at'] as Object), style: TextStyle(color: mine ? Colors.white70 : muted, fontSize: 11)),
        ]),
      ),
    );
  }

  Widget? bottomBar() {
    if (!isClient && status == 'pending') {
      return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        TextField(controller: draft, maxLength: 5000, minLines: 1, maxLines: 4, textCapitalization: TextCapitalization.sentences, decoration: const InputDecoration(counterText: '', labelText: 'Response to the client (optional)')),
        const SizedBox(height: 10),
        Row(children: [
          Expanded(child: BusyButton(label: 'Decline', outlined: true, onPressed: () => setStatus('rejected'))),
          const SizedBox(width: 12),
          Expanded(child: BusyButton(label: 'Accept', onPressed: () => setStatus('accepted'))),
        ]),
      ]);
    }
    if (status != 'accepted') return null;
    return Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
      Expanded(
        child: TextField(controller: draft, maxLength: 5000, minLines: 1, maxLines: 5, textCapitalization: TextCapitalization.sentences, decoration: const InputDecoration(counterText: '', hintText: 'Type a message')),
      ),
      const SizedBox(width: 8),
      IconButton.filled(
        tooltip: 'Send message',
        onPressed: sending ? null : send,
        style: IconButton.styleFrom(minimumSize: const Size(48, 48)),
        icon: const Icon(Icons.send_rounded),
      ),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final bar = item == null ? null : bottomBar();
    return Scaffold(
      appBar: AppBar(
        title: Text(item == null ? 'Consultation' : otherName),
        actions: [
          if (item != null && isClient)
            IconButton(tooltip: 'View lawyer profile', icon: const Icon(Icons.account_circle_outlined), onPressed: () => openPage(context, LawyerProfilePage(id: item!['lawyer_id'] as String))),
          if (item != null && !isClient && status == 'accepted') TextButton(onPressed: complete, child: const Text('Complete')),
        ],
      ),
      body: !loaded
          ? Center(
              child: error == null
                  ? const CircularProgressIndicator(semanticsLabel: 'Loading')
                  : EmptyState(
                      icon: Icons.cloud_off_outlined,
                      title: 'Could not load this page',
                      text: errorText(error!, 'Please try again.'),
                      action: 'Try again',
                      onAction: () {
                        setState(() => error = null);
                        load();
                      }))
          : item == null
              ? const Center(child: EmptyState(icon: Icons.search_off, title: 'Not found', text: 'This consultation is not available any more.'))
              : SafeArea(
                  top: false,
                  child: Column(children: [
                    Expanded(
                      child: ListView(controller: scroll, padding: const EdgeInsets.all(16), children: [
                        details(),
                        if (status == 'pending' && isClient)
                          const Padding(padding: EdgeInsets.only(top: 16), child: Text('You can message each other here once the lawyer accepts.', textAlign: TextAlign.center, style: TextStyle(color: muted))),
                        if (status == 'accepted' || status == 'completed') ...[
                          const Heading('Messages'),
                          if (messages.isEmpty) const Text('No messages yet', style: TextStyle(color: muted)),
                          for (final message in messages) bubble(message),
                        ],
                        if (status == 'completed' && isClient) _RatingForm(item: item!, rating: rating, onSaved: load),
                      ]),
                    ),
                    if (bar != null)
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: line))),
                        child: bar,
                      ),
                  ]),
                ),
    );
  }
}

class _RatingForm extends StatefulWidget {
  const _RatingForm({required this.item, required this.rating, required this.onSaved});
  final Json item;
  final Json? rating;
  final Future<void> Function() onSaved;

  @override
  State<_RatingForm> createState() => _RatingFormState();
}

class _RatingFormState extends State<_RatingForm> {
  final review = TextEditingController();
  int stars = 0;

  @override
  void dispose() {
    review.dispose();
    super.dispose();
  }

  Future<void> save() async {
    try {
      await db.from('ratings').insert({
        'consultation_id': widget.item['id'],
        'lawyer_id': widget.item['lawyer_id'],
        'client_id': widget.item['client_id'],
        'rating': stars,
        'review': orNull(review.text),
      });
      await widget.onSaved();
    } catch (cause) {
      showMessage(errorText(cause, 'Your rating was not saved. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.rating != null) {
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Heading('Your rating'), ReviewCard(widget.rating!)]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Heading('Rate ${widget.item['lawyer_name']}'),
      Row(children: [
        for (var i = 1; i <= 5; i++)
          IconButton(
            tooltip: '$i out of 5',
            isSelected: stars == i,
            iconSize: 36,
            icon: Icon(i <= stars ? Icons.star_rounded : Icons.star_outline_rounded, color: i <= stars ? star : muted),
            onPressed: () => setState(() => stars = i),
          ),
      ]),
      const SizedBox(height: 8),
      Field('What went well? (optional)', review, lines: 3, max: 2000, caps: TextCapitalization.sentences, help: "This appears on the lawyer's profile without your name. Leave out private details."),
      BusyButton(label: 'Submit rating', onPressed: stars == 0 ? null : save),
    ]);
  }
}
