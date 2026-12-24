import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show FileOptions, SignOutScope, UserAttributes;

import 'auth.dart';
import 'client.dart' show newId;
import 'core.dart';
import 'lawyer.dart';

class AccountPage extends StatefulWidget {
  const AccountPage({super.key, required this.role});
  final String role;

  @override
  State<AccountPage> createState() => _AccountPageState();
}

class _AccountPageState extends State<AccountPage> {
  bool uploading = false;

  Future<void> changePhoto(Json profile) async {
    try {
      // Made smaller on the phone, so any photo fits the 2MB limit.
      final photo = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 800, maxHeight: 800, imageQuality: 85);
      if (photo == null || !mounted) return;
      setState(() => uploading = true);
      final bytes = await photo.readAsBytes();
      // The first bytes say what kind of image it really is.
      final (extension, type) = switch (bytes) {
        [0xFF, 0xD8, ...] => ('jpg', 'image/jpeg'),
        [0x89, 0x50, 0x4E, 0x47, ...] => ('png', 'image/png'),
        [0x52, 0x49, 0x46, 0x46, _, _, _, _, 0x57, 0x45, 0x42, 0x50, ...] => ('webp', 'image/webp'),
        _ => throw const AppError('Please choose a JPG, PNG or WebP image.'),
      };
      if (bytes.length > 2 * 1024 * 1024) throw const AppError('Please choose an image smaller than 2MB.');
      final bucket = db.storage.from('avatars');
      final path = '$myId/${newId()}.$extension';
      await bucket.uploadBinary(path, bytes, fileOptions: FileOptions(contentType: type));
      try {
        await db.from('profiles').update({'profile_picture': path}).eq('id', myId).select('id').single();
      } catch (_) {
        await bucket.remove([path]);
        rethrow;
      }
      dataChanged.value++;
      final old = profile['profile_picture'] as String?;
      if (old != null) await bucket.remove([old]);
    } catch (cause) {
      showMessage(errorText(cause, 'The photo was not changed. Please try again.'));
    } finally {
      if (mounted) setState(() => uploading = false);
    }
  }

  Future<void> signOut() async {
    if (!await confirm(context, 'Sign out?', action: 'Sign out')) return;
    try {
      await db.auth.signOut(scope: SignOutScope.local);
    } catch (cause) {
      showMessage(errorText(cause, 'Could not sign out. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => Loader<Json>(
        load: () => db.from('profiles').select().eq('id', myId).single(),
        builder: (context, profile) {
          final name = profile['full_name'] as String;
          Widget item(IconData icon, String title, String text, Widget page) => ListTile(
                leading: Icon(icon),
                title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
                subtitle: Text(text, style: const TextStyle(color: muted)),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => openPage(context, page),
              );
          return [
            Column(children: [
              Avatar(name: name, path: profile['profile_picture'] as String?, radius: 46),
              const SizedBox(height: 10),
              Text(name, textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
              Text(profile['email'] as String, textAlign: TextAlign.center, style: const TextStyle(color: muted)),
              TextButton(onPressed: uploading ? null : () => changePhoto(profile), child: Text(uploading ? 'Uploading...' : 'Change photo')),
            ]),
            const SizedBox(height: 12),
            AppCard(
              padding: EdgeInsets.zero,
              child: Column(children: [
                if (widget.role == 'lawyer') ...[
                  item(Icons.badge_outlined, 'Professional details', 'What clients see on your profile', const ProfessionalDetailsPage()),
                  item(Icons.gavel_outlined, 'Case history', 'Past cases you have handled', const CaseHistoryPage()),
                ],
                item(Icons.person_outline, 'Personal details', 'Name and phone number', PersonalDetailsPage(profile: profile)),
                item(Icons.tune, 'Preferences', widget.role == 'client' ? 'Assistant language and notifications' : 'Notifications', PreferencesPage(profile: profile, role: widget.role)),
                item(Icons.lock_outline, 'Password and account', 'Change password or delete account', SecurityPage(role: widget.role)),
              ]),
            ),
            const SizedBox(height: 16),
            OutlinedButton.icon(onPressed: signOut, icon: const Icon(Icons.logout), label: const Text('Sign out')),
          ];
        },
      );
}

class _FormPage extends StatelessWidget {
  const _FormPage({required this.title, required this.children});
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(title)),
        body: SingleChildScrollView(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)),
      );
}

class PersonalDetailsPage extends StatefulWidget {
  const PersonalDetailsPage({super.key, required this.profile});
  final Json profile;

  @override
  State<PersonalDetailsPage> createState() => _PersonalDetailsPageState();
}

class _PersonalDetailsPageState extends State<PersonalDetailsPage> {
  final form = GlobalKey<FormState>();
  late final name = TextEditingController(text: widget.profile['full_name'] as String);
  late final phone = TextEditingController(text: widget.profile['phone'] as String? ?? '');
  late final email = TextEditingController(text: widget.profile['email'] as String);

  @override
  void dispose() {
    name.dispose();
    phone.dispose();
    email.dispose();
    super.dispose();
  }

  Future<void> save() async {
    if (!isValid(form)) return;
    try {
      await db.from('profiles').update({'full_name': name.text.trim(), 'phone': orNull(phone.text)}).eq('id', myId).select('id').single();
      if (mounted) Navigator.pop(context);
      showMessage('Details saved');
    } catch (cause) {
      showMessage(errorText(cause, 'Your details were not saved. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => _FormPage(title: 'Personal details', children: [
        Form(
          key: form,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Field('Full name', name, max: 120, caps: TextCapitalization.words, validate: (text) => text.isEmpty ? 'Enter your name' : null),
            Field('Email', email, enabled: false, help: 'Email cannot be changed'),
            Field('Phone number', phone, max: 30, keyboard: TextInputType.phone),
            BusyButton(label: 'Save', onPressed: save),
          ]),
        ),
      ]);
}

class PreferencesPage extends StatefulWidget {
  const PreferencesPage({super.key, required this.profile, required this.role});
  final Json profile;
  final String role;

  @override
  State<PreferencesPage> createState() => _PreferencesPageState();
}

class _PreferencesPageState extends State<PreferencesPage> {
  static const languages = {'english': 'English', 'hindi': 'Hindi', 'marathi': 'Marathi', 'gujarati': 'Gujarati'};
  late final preferences = {'language': 'english', 'inAppNotifications': true, ...?(widget.profile['preferences'] as Json?)};

  Future<void> save() async {
    try {
      await db.from('profiles').update({'preferences': preferences}).eq('id', myId).select('id').single();
      if (mounted) Navigator.pop(context);
      showMessage('Preferences saved');
    } catch (cause) {
      showMessage(errorText(cause, 'Your preferences were not saved. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => _FormPage(title: 'Preferences', children: [
        if (widget.role == 'client') ...[
          Choice<String>('Assistant language', languages.containsKey(preferences['language']) ? preferences['language'] as String : 'english', languages, (value) => preferences['language'] = value!),
          const Text('The assistant replies in this language. The rest of the app is in English.', style: TextStyle(color: muted, fontSize: 13)),
          const SizedBox(height: 12),
        ],
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('Notifications in the app'),
          subtitle: const Text('News about requests and messages'),
          value: preferences['inAppNotifications'] != false,
          onChanged: (value) => setState(() => preferences['inAppNotifications'] = value),
        ),
        const SizedBox(height: 16),
        BusyButton(label: 'Save', onPressed: save),
      ]);
}

class SecurityPage extends StatefulWidget {
  const SecurityPage({super.key, required this.role});
  final String role;

  @override
  State<SecurityPage> createState() => _SecurityPageState();
}

class _SecurityPageState extends State<SecurityPage> {
  final form = GlobalKey<FormState>();
  final current = TextEditingController();
  final next = TextEditingController();
  final repeat = TextEditingController();

  @override
  void dispose() {
    current.dispose();
    next.dispose();
    repeat.dispose();
    super.dispose();
  }

  Future<void> change() async {
    if (!isValid(form)) return;
    try {
      await checkMyPassword(current.text);
      await db.auth.updateUser(UserAttributes(password: next.text));
      if (mounted) Navigator.pop(context);
      showMessage('Password changed');
    } catch (cause) {
      showMessage(errorText(cause, 'Your password was not changed. Please try again.'));
    }
  }

  @override
  Widget build(BuildContext context) => _FormPage(title: 'Password and account', children: [
        Form(
          key: form,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            PasswordField('Current password', current),
            PasswordField('New password', next, isNew: true, validate: checkNewPassword),
            PasswordField('Repeat new password', repeat, isNew: true, validate: (text) => text != next.text ? 'The passwords do not match' : null),
            BusyButton(label: 'Change password', onPressed: change),
          ]),
        ),
        const Divider(height: 48, color: line),
        const Text('Delete account', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
        const SizedBox(height: 4),
        const Text('This permanently removes your account, documents and consultations.', style: TextStyle(color: muted)),
        const SizedBox(height: 12),
        OutlinedButton(
          onPressed: () => showDialog<void>(context: context, barrierDismissible: false, builder: (_) => _DeleteDialog(role: widget.role)),
          style: OutlinedButton.styleFrom(foregroundColor: danger, side: const BorderSide(color: danger)),
          child: const Text('Delete my account'),
        ),
      ]);
}

class _DeleteDialog extends StatefulWidget {
  const _DeleteDialog({required this.role});
  final String role;

  @override
  State<_DeleteDialog> createState() => _DeleteDialogState();
}

class _DeleteDialogState extends State<_DeleteDialog> {
  final password = TextEditingController();
  String? error;
  bool busy = false;

  @override
  void dispose() {
    password.dispose();
    super.dispose();
  }

  // Files are not removed by the database when an account is deleted.
  Future<void> deleteFiles(String bucketName) async {
    final bucket = db.storage.from(bucketName);
    final folder = myId;
    while (true) {
      final files = await bucket.list(path: folder);
      if (files.isEmpty) return;
      final removed = await bucket.remove([for (final file in files) '$folder/${file.name}']);
      if (removed.isEmpty) throw const AppError('Could not delete your files. Please try again.');
    }
  }

  Future<void> delete() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await checkMyPassword(password.text);
      for (final bucket in ['documents', 'avatars', if (widget.role == 'researcher') 'research']) {
        await deleteFiles(bucket);
      }
      await db.rpc<void>('delete_my_account');
      // The account is gone, so only this phone's copy of the session is left.
      await db.auth.signOut(scope: SignOutScope.local);
    } catch (cause) {
      if (mounted) {
        setState(() {
          busy = false;
          error = errorText(cause, 'Your account was not deleted. Please try again.');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Delete your account?'),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text('This cannot be undone. All your data will be permanently removed.'),
            const SizedBox(height: 16),
            PasswordField('Your password', password),
            if (error != null) Notice(error!),
          ]),
        ),
        actions: [
          TextButton(onPressed: busy ? null : () => Navigator.pop(context), child: const Text('Cancel')),
          TextButton(onPressed: busy ? null : delete, style: TextButton.styleFrom(foregroundColor: danger), child: Text(busy ? 'Deleting...' : 'Delete account')),
        ],
      );
}
