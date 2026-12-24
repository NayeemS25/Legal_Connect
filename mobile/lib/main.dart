import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'account.dart';
import 'auth.dart';
import 'client.dart';
import 'consultations.dart';
import 'core.dart';
import 'lawyer.dart';
import 'lawyer_search.dart';
import 'researcher.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (supabaseUrl.isEmpty || supabaseKey.isEmpty || siteUrl.isEmpty) {
    runApp(const MaterialApp(home: Scaffold(body: Center(child: Text('Build with --dart-define-from-file=env.json')))));
    return;
  }
  await Supabase.initialize(url: supabaseUrl, publishableKey: supabaseKey);
  runApp(const LegalConnectApp());
}

class LegalConnectApp extends StatelessWidget {
  const LegalConnectApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Legal Connect',
        debugShowCheckedModeBanner: false,
        navigatorKey: navigatorKey,
        theme: appTheme(),
        // Keeps every page clear of the phone's own navigation bar.
        builder: (context, child) => ColoredBox(color: Colors.white, child: SafeArea(top: false, child: child!)),
        home: const AuthGate(),
      );
}

/// Shows sign-in or the dashboard, depending on whether someone is signed in.
class AuthGate extends StatefulWidget {
  const AuthGate({super.key});

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  String? userId = db.auth.currentUser?.id;
  late final StreamSubscription<AuthState> subscription;

  @override
  void initState() {
    super.initState();
    subscription = db.auth.onAuthStateChange.listen((state) {
      final id = state.session?.user.id;
      if (id == userId) return; // a refreshed token or a password check
      navigatorKey.currentState?.popUntil((route) => route.isFirst);
      currentTab.value = 0;
      lawyerQuery.value = '';
      setState(() => userId = id);
    }, onError: (Object error) => debugPrint('Sign-in state: $error'));
  }

  @override
  void dispose() {
    subscription.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => userId == null ? const SignInPage() : RoleGate(key: ValueKey(userId));
}

/// Finds out who signed in, then opens the right set of tabs.
class RoleGate extends StatefulWidget {
  const RoleGate({super.key});

  @override
  State<RoleGate> createState() => _RoleGateState();
}

class _RoleGateState extends State<RoleGate> {
  String? role;
  Object? error;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final profile = await db.from('profiles').select('role').eq('id', myId).maybeSingle();
      if (mounted) setState(() => role = profile?['role'] as String? ?? 'client');
    } catch (cause) {
      if (mounted) setState(() => error = cause);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (role != null) return AppShell(role: role!);
    if (error == null) return const Scaffold(body: Center(child: CircularProgressIndicator(semanticsLabel: 'Loading')));
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            child: Column(children: [
              EmptyState(
                icon: Icons.cloud_off_outlined,
                title: "Can't reach Legal Connect",
                text: errorText(error!, 'Please try again.'),
                action: 'Try again',
                onAction: () {
                  setState(() => error = null);
                  load();
                },
              ),
              TextButton(onPressed: () => db.auth.signOut(scope: SignOutScope.local), child: const Text('Sign out')),
            ]),
          ),
        ),
      ),
    );
  }
}

typedef _Tab = ({String label, IconData icon, IconData active, Widget page});

class AppShell extends StatefulWidget {
  const AppShell({super.key, required this.role});
  final String role;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  late final List<_Tab> tabs = switch (widget.role) {
    'lawyer' => [
        (label: 'Home', icon: Icons.home_outlined, active: Icons.home, page: const LawyerHome()),
        (label: 'Cases', icon: Icons.work_outline, active: Icons.work, page: const ConsultationList(viewer: 'lawyer')),
        (label: 'Clients', icon: Icons.people_outline, active: Icons.people, page: const LawyerClients()),
        (label: 'Ratings', icon: Icons.star_outline, active: Icons.star, page: const LawyerRatings()),
        (label: 'Profile', icon: Icons.person_outline, active: Icons.person, page: const AccountPage(role: 'lawyer')),
      ],
    'researcher' => [
        (label: 'Home', icon: Icons.home_outlined, active: Icons.home, page: const ResearcherHome()),
        (label: 'Library', icon: Icons.menu_book_outlined, active: Icons.menu_book, page: const LibraryPage()),
        (label: 'Analyser', icon: Icons.manage_search_outlined, active: Icons.manage_search, page: const TextAnalyser()),
        (label: 'Profile', icon: Icons.person_outline, active: Icons.person, page: const AccountPage(role: 'researcher')),
      ],
    _ => [
        (label: 'Home', icon: Icons.home_outlined, active: Icons.home, page: const ClientHome()),
        (label: 'Lawyers', icon: Icons.search, active: Icons.saved_search, page: const LawyerSearchPage()),
        (label: 'Ask', icon: Icons.chat_bubble_outline, active: Icons.chat_bubble, page: const ChatPage()),
        (label: 'Requests', icon: Icons.forum_outlined, active: Icons.forum, page: const ConsultationList(viewer: 'client')),
        (label: 'Profile', icon: Icons.person_outline, active: Icons.person, page: const AccountPage(role: 'client')),
      ],
  };
  final opened = <int>{0};

  @override
  void initState() {
    super.initState();
    currentTab.addListener(changed);
  }

  @override
  void dispose() {
    currentTab.removeListener(changed);
    super.dispose();
  }

  void changed() {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() => opened.add(currentTab.value));
  }

  @override
  Widget build(BuildContext context) {
    final index = currentTab.value;
    return PopScope(
      canPop: index == 0, // Back returns to Home first, then leaves the app.
      onPopInvokedWithResult: (popped, _) {
        if (!popped) currentTab.value = 0;
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(index == 0 ? 'Legal Connect' : tabs[index].label),
          actions: [NotificationBell(role: widget.role), const SizedBox(width: 8)],
        ),
        body: IndexedStack(
          index: index,
          children: [for (final (i, tab) in tabs.indexed) opened.contains(i) ? tab.page : const SizedBox.shrink()],
        ),
        bottomNavigationBar: DecoratedBox(
          decoration: const BoxDecoration(border: Border(top: BorderSide(color: line))),
          child: NavigationBar(
            height: 68,
            selectedIndex: index,
            onDestinationSelected: (i) => currentTab.value = i,
            destinations: [
              for (final tab in tabs) NavigationDestination(icon: Icon(tab.icon), selectedIcon: Icon(tab.active), label: tab.label),
            ],
          ),
        ),
      ),
    );
  }
}

class NotificationBell extends StatefulWidget {
  const NotificationBell({super.key, required this.role});
  final String role;

  @override
  State<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends State<NotificationBell> {
  int unread = 0;
  late final Timer timer;
  late final AppLifecycleListener lifecycle;

  @override
  void initState() {
    super.initState();
    load();
    timer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed) load();
    });
    lifecycle = AppLifecycleListener(onResume: () {
      load();
      dataChanged.value++;
    });
  }

  @override
  void dispose() {
    timer.cancel();
    lifecycle.dispose();
    super.dispose();
  }

  Future<void> load() async {
    try {
      final rows = await db.from('notifications').select('id').eq('read', false).limit(100);
      if (mounted) setState(() => unread = rows.length);
    } catch (_) {
      // Tried again in 30 seconds.
    }
  }

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: unread == 0 ? 'Notifications' : 'Notifications, $unread unread',
        icon: Badge(isLabelVisible: unread > 0, label: Text(unread > 99 ? '99+' : '$unread'), backgroundColor: danger, child: const Icon(Icons.notifications_outlined)),
        onPressed: () async {
          await openPage(context, NotificationsPage(role: widget.role));
          load();
        },
      );
}

class NotificationsPage extends StatelessWidget {
  const NotificationsPage({super.key, required this.role});
  final String role;

  Future<void> markRead(List<String> ids) async {
    if (ids.isEmpty) return;
    try {
      await db.from('notifications').update({'read': true}).inFilter('id', ids);
      dataChanged.value++;
    } catch (error) {
      showMessage(errorText(error, 'Could not update your notifications.'));
    }
  }

  void open(BuildContext context, Json item) {
    if (item['read'] != true) markRead([item['id'] as String]);
    // Links are website addresses, for example /lawyer/cases?id=...
    final link = Uri.tryParse(item['link'] as String? ?? '');
    final id = link?.queryParameters['id'];
    if (id != null && role != 'researcher') {
      openPage(context, ConsultationPage(id: id, viewer: role));
      return;
    }
    final tab = switch (link?.path) { '/lawyer/ratings' => 3, '/lawyer/profile' => 4, _ => null };
    if (tab != null && role == 'lawyer') {
      Navigator.pop(context);
      currentTab.value = tab;
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Notifications')),
        body: Loader<List<Json>>(
          load: () => db.from('notifications').select().order('created_at').limit(50),
          builder: (context, items) {
            final unread = [for (final item in items) if (item['read'] != true) item['id'] as String];
            return [
              if (items.isEmpty) const EmptyState(icon: Icons.notifications_none, title: "You're all caught up", text: 'News about your requests appears here.'),
              if (unread.isNotEmpty)
                Align(alignment: Alignment.centerRight, child: TextButton(onPressed: () => markRead(unread), child: const Text('Mark all as read'))),
              for (final item in items)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: AppCard(
                    onTap: () => open(context, item),
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(item['title'] as String, style: TextStyle(fontWeight: item['read'] == true ? FontWeight.w500 : FontWeight.w700)),
                          Text(item['message'] as String, style: const TextStyle(color: muted)),
                          const SizedBox(height: 4),
                          Text(formatDateTime(item['created_at'] as Object), style: const TextStyle(color: muted, fontSize: 12)),
                        ]),
                      ),
                      if (item['read'] != true) const Icon(Icons.circle, size: 10, color: danger, semanticLabel: 'Unread'),
                    ]),
                  ),
                ),
            ];
          },
        ),
      );
}
