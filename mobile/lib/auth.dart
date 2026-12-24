import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'core.dart';

String? checkEmail(String text) => RegExp(r'^\S+@\S+\.\S+$').hasMatch(text) ? null : 'Enter a valid email address';
String? checkNewPassword(String text) => text.length < minPasswordLength ? 'Use at least $minPasswordLength characters' : null;

class _AuthPage extends StatelessWidget {
  const _AuthPage({required this.title, required this.text, required this.children, this.showBack = false});
  final String title;
  final String text;
  final List<Widget> children;
  final bool showBack;

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: Colors.white,
        appBar: showBack ? AppBar(shape: const Border()) : null,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: AutofillGroup(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Align(
                      alignment: Alignment.centerLeft,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(16),
                        child: Image.asset('assets/icon.png', width: 64, height: 64, excludeFromSemantics: true),
                      ),
                    ),
                    const SizedBox(height: 20),
                    Text(title, style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 4),
                    Text(text, style: const TextStyle(color: muted, fontSize: 16)),
                    const SizedBox(height: 28),
                    ...children,
                  ]),
                ),
              ),
            ),
          ),
        ),
      );
}

class SignInPage extends StatefulWidget {
  const SignInPage({super.key});

  @override
  State<SignInPage> createState() => _SignInPageState();
}

class _SignInPageState extends State<SignInPage> {
  final form = GlobalKey<FormState>();
  final email = TextEditingController();
  final password = TextEditingController();
  String? error;

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> signIn() async {
    if (!isValid(form)) return;
    setState(() => error = null);
    try {
      // main.dart notices the new session and opens the dashboard.
      await db.auth.signInWithPassword(email: email.text.trim(), password: password.text);
    } catch (cause) {
      if (mounted) setState(() => error = errorText(cause, 'Could not sign in. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => _AuthPage(
        title: 'Legal Connect',
        text: 'Find the right lawyer and understand your legal papers.',
        children: [
          Form(
            key: form,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              if (error != null) Padding(padding: const EdgeInsets.only(bottom: 16), child: Notice(error!)),
              Field('Email address', email, keyboard: TextInputType.emailAddress, autofill: const [AutofillHints.email], validate: checkEmail),
              PasswordField('Password', password, onDone: signIn),
              BusyButton(label: 'Sign in', onPressed: signIn),
            ]),
          ),
          const SizedBox(height: 8),
          TextButton(
            // The reset link only works in the browser that asked for it.
            onPressed: () => openLink('$siteUrl/forgot-password').catchError((Object e) => showMessage(errorText(e, 'Could not open the page.'))),
            child: const Text('Forgot your password?'),
          ),
          const Divider(height: 32, color: line),
          OutlinedButton(
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const SignUpPage())),
            child: const Text('Create a new account'),
          ),
        ],
      );
}

class SignUpPage extends StatefulWidget {
  const SignUpPage({super.key});

  @override
  State<SignUpPage> createState() => _SignUpPageState();
}

class _SignUpPageState extends State<SignUpPage> {
  final form = GlobalKey<FormState>();
  final name = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  final repeat = TextEditingController();
  String? role;
  bool agreed = false;
  String? error;
  bool checkInbox = false;

  @override
  void dispose() {
    for (final field in [name, email, password, repeat]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> signUp() async {
    setState(() => error = null);
    if (!isValid(form)) return;
    if (!agreed) {
      setState(() => error = 'Please agree to the Terms and Privacy Policy first.');
      return;
    }
    try {
      final result = await db.auth.signUp(
        email: email.text.trim(),
        password: password.text,
        data: {'full_name': name.text.trim(), 'role': role},
      );
      // With a session, main.dart opens the dashboard. Without one, the email must be confirmed.
      if (mounted && result.session == null) setState(() => checkInbox = true);
    } catch (cause) {
      if (mounted) setState(() => error = errorText(cause, 'Could not create the account. Please try again.'));
    }
  }

  Widget link(String text, String path) => TextButton(
        style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 8)),
        onPressed: () => openLink('$siteUrl$path').catchError((Object e) => showMessage(errorText(e, 'Could not open the page.'))),
        child: Text(text, style: const TextStyle(decoration: TextDecoration.underline)),
      );

  @override
  Widget build(BuildContext context) => _AuthPage(
        showBack: true,
        title: 'Create your account',
        text: 'It is free and takes a minute.',
        children: checkInbox
            ? [
                const Notice('Account created! Open the link in the email we sent you, then sign in.', tone: Tone.good),
                const SizedBox(height: 16),
                FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Back to sign in')),
              ]
            : [
                Form(
                  key: form,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Field('Full name', name, max: 120, caps: TextCapitalization.words, autofill: const [AutofillHints.name], validate: (text) => text.isEmpty ? 'Enter your name' : null),
                    Field('Email address', email, keyboard: TextInputType.emailAddress, autofill: const [AutofillHints.email], validate: checkEmail),
                    Choice<String>(
                      'I am a',
                      role,
                      const {'client': 'Client / General public', 'lawyer': 'Lawyer / Advocate', 'researcher': 'Legal researcher / Paralegal'},
                      (value) => role = value,
                      validate: (value) => value == null ? 'Choose one' : null,
                    ),
                    PasswordField('Password', password, isNew: true, validate: checkNewPassword),
                    PasswordField('Repeat password', repeat, isNew: true, validate: (text) => text != password.text ? 'The passwords do not match' : null),
                    CheckboxListTile(
                      value: agreed,
                      onChanged: (value) => setState(() => agreed = value ?? false),
                      contentPadding: EdgeInsets.zero,
                      controlAffinity: ListTileControlAffinity.leading,
                      title: const Text('I agree to the Terms and Privacy Policy'),
                    ),
                    Wrap(children: [link('Read Terms', '/terms'), link('Read Privacy Policy', '/privacy')]),
                    const SizedBox(height: 12),
                    if (error != null) Padding(padding: const EdgeInsets.only(bottom: 16), child: Notice(error!)),
                    BusyButton(label: 'Create account', onPressed: signUp),
                  ]),
                ),
              ],
      );
}

/// Signing in again is how Supabase checks a password.
Future<void> checkMyPassword(String password) async {
  try {
    await db.auth.signInWithPassword(email: db.auth.currentUser!.email!, password: password);
  } on AuthApiException catch (error) {
    throw AppError(error.code == 'invalid_credentials' ? 'Your current password is incorrect.' : error.message);
  }
}
