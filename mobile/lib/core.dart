import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

// Filled in from env.json when the app is built. See env.example.json.
const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
const supabaseKey = String.fromEnvironment('SUPABASE_KEY');
const siteUrl = String.fromEnvironment('SITE_URL');

typedef Json = Map<String, dynamic>;

SupabaseClient get db => Supabase.instance.client;
String get myId => db.auth.currentUser!.id;

const minPasswordLength = 8;
const maxFileSize = 10 * 1024 * 1024;
const fileTypes = {
  'pdf': 'application/pdf',
  'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'jpg': 'image/jpeg',
  'jpeg': 'image/jpeg',
  'png': 'image/png',
};

// ------------------------------------------------------------ app-wide state

final navigatorKey = GlobalKey<NavigatorState>();

/// Goes up whenever something was saved, so visible lists load again.
final dataChanged = ValueNotifier(0);

/// The tab shown at the bottom, and what the lawyer search should look for.
final currentTab = ValueNotifier(0);
final lawyerQuery = ValueNotifier('');

// ------------------------------------------------------------------ requests

/// An error whose message can be shown as it is.
class AppError implements Exception {
  const AppError(this.message);
  final String message;
}

const offlineText = 'Please check your internet connection and try again.';

String errorText(Object error, String fallback) {
  if (error is AppError) return error.message;
  if (error is SocketException || error is TimeoutException || error is http.ClientException || error is AuthRetryableFetchException) {
    return offlineText;
  }
  if (error is AuthException) return error.message;
  // Several requests at once report their errors together.
  if (error is ParallelWaitError && RegExp('SocketException|ClientException').hasMatch('$error')) return offlineText;
  return fallback;
}

/// Calls one of the website's API routes as the signed-in user.
Future<Json> postJson(String path, Json body) async {
  var session = db.auth.currentSession;
  if (session != null && session.isExpired) session = (await db.auth.refreshSession()).session;
  if (session == null) throw const AppError('Please sign in again.');

  final response = await http
      .post(
        Uri.parse('$siteUrl$path'),
        headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ${session.accessToken}'},
        body: jsonEncode(body),
      )
      .timeout(const Duration(seconds: 70));
  Object? data;
  try {
    data = jsonDecode(utf8.decode(response.bodyBytes));
  } on FormatException {
    data = null;
  }
  if (data is Json && response.statusCode == 200 && data['success'] == true) return data;
  throw AppError(data is Json && data['error'] is String ? data['error'] as String : 'Something went wrong. Please try again.');
}

Future<void> openLink(String url) async {
  if (!await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication)) {
    throw const AppError('No app on this phone can open that.');
  }
}

/// Opens a private file through a link that works for one minute.
Future<void> openFile(String bucket, String path) async =>
    openLink(await db.storage.from(bucket).createSignedUrl(path, 60));

// ---------------------------------------------------------------- formatting

DateTime _date(Object value) => DateTime.parse(value as String).toLocal();
String formatDate(Object value) => DateFormat('d MMM y').format(_date(value));
String formatDateTime(Object value) => DateFormat('d MMM, h:mm a').format(_date(value));

String formatFee(num? fee) =>
    fee == null ? 'Ask for fee' : '₹${NumberFormat.decimalPattern('en_IN').format(fee)}';

String initials(String name) =>
    name.split(' ').where((word) => word.isNotEmpty).map((word) => word.characters.first).take(2).join().toUpperCase();

String joinDots(Iterable<Object?> parts) =>
    parts.where((part) => part != null && '$part'.isNotEmpty).join(' · ');

String capitalise(String text) => text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);

String? orNull(String text) => text.trim().isEmpty ? null : text.trim();

List<String> splitCommas(String text) =>
    text.split(',').map((part) => part.trim()).where((part) => part.isNotEmpty).toList();

// --------------------------------------------------------------------- theme

const ink = Color(0xFF111111);
const muted = Color(0xFF5B6270);
const line = Color(0xFFE5E7EB);
const surface = Color(0xFFF7F7F8);
const danger = Color(0xFFB91C1C);
const star = Color(0xFFE0A100);

ThemeData appTheme() {
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(12));
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: color, width: width));
  return ThemeData(
    colorScheme: ColorScheme.fromSeed(
      seedColor: ink,
      dynamicSchemeVariant: DynamicSchemeVariant.monochrome,
      primary: ink,
      onPrimary: Colors.white,
      surface: Colors.white,
      onSurface: ink,
      error: danger,
    ),
    scaffoldBackgroundColor: surface,
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.white,
      foregroundColor: ink,
      surfaceTintColor: Colors.transparent,
      centerTitle: false,
      shape: Border(bottom: BorderSide(color: line)),
      titleTextStyle: TextStyle(color: ink, fontSize: 20, fontWeight: FontWeight.w700),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      indicatorColor: ink,
      iconTheme: WidgetStateProperty.resolveWith(
          (states) => IconThemeData(color: states.contains(WidgetState.selected) ? Colors.white : muted)),
      labelTextStyle: WidgetStateProperty.resolveWith((states) => TextStyle(
          fontSize: 12,
          color: states.contains(WidgetState.selected) ? ink : muted,
          fontWeight: states.contains(WidgetState.selected) ? FontWeight.w700 : FontWeight.w500)),
    ),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(minimumSize: const Size(64, 48), shape: shape)),
    outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(minimumSize: const Size(64, 48), shape: shape, side: const BorderSide(color: ink), foregroundColor: ink)),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      border: border(const Color(0xFFC9CDD3)),
      enabledBorder: border(const Color(0xFFC9CDD3)),
      focusedBorder: border(ink, 2),
      errorBorder: border(danger),
      focusedErrorBorder: border(danger, 2),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: Colors.white,
      selectedColor: ink,
      showCheckmark: false,
      side: const BorderSide(color: Color(0xFFC9CDD3)),
      shape: const StadiumBorder(),
    ),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}

// ------------------------------------------------------------------- widgets

void showMessage(String text) {
  final context = navigatorKey.currentContext;
  if (context == null) return;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text)));
}

Future<bool> confirm(BuildContext context, String title, {String? text, required String action, bool dangerous = false}) async =>
    await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: text == null ? null : Text(text),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          TextButton(
            onPressed: () => Navigator.pop(context, true),
            style: TextButton.styleFrom(foregroundColor: dangerous ? danger : ink),
            child: Text(action),
          ),
        ],
      ),
    ) ??
    false;

/// Opens a page, then refreshes the lists behind it.
Future<void> openPage(BuildContext context, Widget page) async {
  await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page));
  dataChanged.value++;
}

class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.onTap, this.padding = const EdgeInsets.all(16), this.dark = false});
  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsets padding;
  final bool dark;

  @override
  Widget build(BuildContext context) => Material(
        color: dark ? ink : Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: dark ? ink : line),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
      );
}

class Heading extends StatelessWidget {
  const Heading(this.text, {super.key, this.trailing});
  final String text;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 24, bottom: 12),
        child: Row(children: [
          Expanded(
            child: Semantics(header: true, child: Text(text, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
          ),
          ?trailing,
        ]),
      );
}

enum Tone { good, waiting, bad, info, plain }

class StatusBadge extends StatelessWidget {
  const StatusBadge(this.text, this.tone, {super.key});
  final String text;
  final Tone tone;

  @override
  Widget build(BuildContext context) {
    final (background, foreground) = switch (tone) {
      Tone.good => (const Color(0xFFDCFCE7), const Color(0xFF166534)),
      Tone.waiting => (const Color(0xFFFEF3C7), const Color(0xFF854D0E)),
      Tone.bad => (const Color(0xFFFEE2E2), const Color(0xFF991B1B)),
      Tone.info => (const Color(0xFFDBEAFE), const Color(0xFF1E40AF)),
      Tone.plain => (const Color(0xFFF1F2F4), const Color(0xFF374151)),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(99)),
      child: Text(text, style: TextStyle(color: foreground, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}

class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.tone = Tone.bad});
  final String text;
  final Tone tone;

  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: switch (tone) {
              Tone.bad => const Color(0xFFFEF2F2),
              Tone.good => const Color(0xFFF0FDF4),
              _ => const Color(0xFFFFFBEB),
            },
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(text,
              style: TextStyle(
                  color: switch (tone) {
                Tone.bad => const Color(0xFF991B1B),
                Tone.good => const Color(0xFF166534),
                _ => const Color(0xFF854D0E),
              })),
        ),
      );
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.title, required this.text, this.action, this.onAction});
  final IconData icon;
  final String title;
  final String text;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 40, horizontal: 24),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 44, color: muted),
          const SizedBox(height: 12),
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          Text(text, textAlign: TextAlign.center, style: const TextStyle(color: muted)),
          if (action != null) ...[
            const SizedBox(height: 16),
            FilledButton(onPressed: onAction, child: Text(action!)),
          ],
        ]),
      );
}

/// A button that shows progress and cannot be pressed twice.
class BusyButton extends StatefulWidget {
  const BusyButton({super.key, required this.label, required this.onPressed, this.outlined = false, this.dangerous = false});
  final String label;
  final Future<void> Function()? onPressed;
  final bool outlined;
  final bool dangerous;

  @override
  State<BusyButton> createState() => _BusyButtonState();
}

class _BusyButtonState extends State<BusyButton> {
  bool busy = false;

  Future<void> run() async {
    setState(() => busy = true);
    try {
      await widget.onPressed!();
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final onPressed = busy || widget.onPressed == null ? null : run;
    final child = busy
        ? SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.5, semanticsLabel: '${widget.label}, please wait'))
        : Text(widget.label, textAlign: TextAlign.center);
    return widget.outlined
        ? OutlinedButton(onPressed: onPressed, child: child)
        : FilledButton(
            onPressed: onPressed,
            style: widget.dangerous ? FilledButton.styleFrom(backgroundColor: danger) : null,
            child: child,
          );
  }
}

/// Checks a form. If something is wrong, scrolls to the first mistake.
bool isValid(GlobalKey<FormState> form) {
  final mistakes = form.currentState!.validateGranularly();
  if (mistakes.isEmpty) return true;
  Scrollable.ensureVisible(mistakes.first.context, alignment: 0.2, duration: const Duration(milliseconds: 250));
  return false;
}

class Field extends StatelessWidget {
  const Field(this.label, this.controller,
      {super.key, this.hint, this.help, this.lines = 1, this.max, this.keyboard, this.validate, this.enabled = true, this.autofill, this.caps = TextCapitalization.none});
  final String label;
  final TextEditingController controller;
  final String? hint;
  final String? help;
  final int lines;
  final int? max;
  final TextInputType? keyboard;
  final String? Function(String text)? validate;
  final bool enabled;
  final Iterable<String>? autofill;
  final TextCapitalization caps;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: TextFormField(
          controller: controller,
          autovalidateMode: AutovalidateMode.onUserInteractionIfError,
          enabled: enabled,
          minLines: lines,
          maxLines: lines == 1 ? 1 : lines + 4,
          maxLength: max,
          keyboardType: keyboard ?? (lines > 1 ? TextInputType.multiline : null),
          textCapitalization: caps,
          autofillHints: autofill,
          textInputAction: lines > 1 ? TextInputAction.newline : TextInputAction.next,
          validator: validate == null ? null : (text) => validate!((text ?? '').trim()),
          decoration: InputDecoration(labelText: label, hintText: hint, helperText: help, helperMaxLines: 3, alignLabelWithHint: true, counterText: ''),
        ),
      );
}

class PasswordField extends StatefulWidget {
  const PasswordField(this.label, this.controller, {super.key, this.isNew = false, this.validate, this.onDone});
  final String label;
  final TextEditingController controller;
  final bool isNew;
  final String? Function(String text)? validate;
  final VoidCallback? onDone;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool hidden = true;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: TextFormField(
          controller: widget.controller,
          autovalidateMode: AutovalidateMode.onUserInteractionIfError,
          obscureText: hidden,
          enableSuggestions: false,
          autocorrect: false,
          autofillHints: [widget.isNew ? AutofillHints.newPassword : AutofillHints.password],
          textInputAction: widget.onDone == null ? TextInputAction.next : TextInputAction.done,
          onFieldSubmitted: widget.onDone == null ? null : (_) => widget.onDone!(),
          validator: (text) => widget.validate?.call(text ?? '') ?? ((text ?? '').isEmpty ? 'Enter your password' : null),
          decoration: InputDecoration(
            labelText: widget.label,
            suffixIcon: IconButton(
              tooltip: hidden ? 'Show password' : 'Hide password',
              icon: Icon(hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined),
              onPressed: () => setState(() => hidden = !hidden),
            ),
          ),
        ),
      );
}

class Choice<T> extends StatelessWidget {
  const Choice(this.label, this.value, this.options, this.onChanged, {super.key, this.validate});
  final String label;
  final T? value;
  final Map<T, String> options;
  final ValueChanged<T?> onChanged;
  final String? Function(T?)? validate;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: DropdownButtonFormField<T>(
          initialValue: value,
          autovalidateMode: AutovalidateMode.onUserInteractionIfError,
          isExpanded: true,
          validator: validate,
          decoration: InputDecoration(labelText: label),
          items: [for (final option in options.entries) DropdownMenuItem(value: option.key, child: Text(option.value))],
          onChanged: onChanged,
        ),
      );
}

class Avatar extends StatefulWidget {
  const Avatar({super.key, required this.name, this.path, this.radius = 28});
  final String name;
  final String? path;
  final double radius;

  @override
  State<Avatar> createState() => _AvatarState();
}

class _AvatarState extends State<Avatar> {
  String? url;

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void didUpdateWidget(Avatar old) {
    super.didUpdateWidget(old);
    if (old.path != widget.path) {
      url = null;
      load();
    }
  }

  Future<void> load() async {
    final path = widget.path;
    if (path == null) return;
    try {
      final link = await db.storage.from('avatars').createSignedUrl(path, 3600);
      if (mounted && path == widget.path) setState(() => url = link);
    } catch (_) {
      // The initials stay in place of the photo.
    }
  }

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: CircleAvatar(
          radius: widget.radius,
          backgroundColor: ink,
          foregroundImage: url == null ? null : NetworkImage(url!),
          onForegroundImageError: url == null ? null : (_, _) {},
          child: Text(initials(widget.name),
              style: TextStyle(color: Colors.white, fontSize: widget.radius * 0.7, fontWeight: FontWeight.w700)),
        ),
      );
}

class Stars extends StatelessWidget {
  const Stars(this.rating, {super.key});
  final int rating;

  @override
  Widget build(BuildContext context) => Semantics(
        label: '$rating out of 5',
        child: ExcludeSemantics(
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            for (var i = 1; i <= 5; i++) Icon(Icons.star_rounded, size: 20, color: i <= rating ? star : const Color(0xFFD1D5DB)),
          ]),
        ),
      );
}

class StatCard extends StatelessWidget {
  const StatCard(this.label, this.value, {super.key, this.onTap});
  final String label;
  final String value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => AppCard(
        onTap: onTap,
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(value, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
          Text(label, style: const TextStyle(color: muted, fontSize: 13)),
        ]),
      );
}

/// Loads something, then shows it as a list that can be pulled to refresh.
/// Loads again when its tab is shown or when something was saved.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder, this.padding = const EdgeInsets.fromLTRB(16, 16, 16, 32)});
  final Future<T> Function() load;
  final List<Widget> Function(BuildContext context, T data) builder;
  final EdgeInsets padding;

  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  T? data;
  bool loaded = false;
  Object? error;
  bool visible = false;
  int request = 0;

  @override
  void initState() {
    super.initState();
    dataChanged.addListener(refresh);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final now = Visibility.of(context);
    if (now && !visible) load();
    visible = now;
  }

  @override
  void dispose() {
    dataChanged.removeListener(refresh);
    super.dispose();
  }

  void refresh() {
    if (visible) load();
  }

  Future<void> load() async {
    final mine = ++request;
    try {
      final result = await widget.load();
      if (!mounted || mine != request) return;
      setState(() {
        data = result;
        loaded = true;
        error = null;
      });
    } catch (cause) {
      debugPrint('Could not load: $cause');
      if (mounted && mine == request) setState(() => error = cause);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!loaded && error == null) return const Center(child: CircularProgressIndicator(semanticsLabel: 'Loading'));
    if (!loaded) {
      return Center(
        child: SingleChildScrollView(
          child: EmptyState(
            icon: Icons.cloud_off_outlined,
            title: 'Could not load this page',
            text: errorText(error!, 'Please try again.'),
            action: 'Try again',
            onAction: () {
              setState(() => error = null);
              load();
            },
          ),
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(
        padding: widget.padding,
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        children: [
          if (error != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Notice('Not up to date. $offlineText')),
          ...widget.builder(context, data as T),
        ],
      ),
    );
  }
}
