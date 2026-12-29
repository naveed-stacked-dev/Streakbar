import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'core/network/member_api.dart';
import 'features/auth/auth_screen.dart';
import 'features/auth/welcome.dart';
import 'core/theme/app_theme.dart';
import 'features/member/workspace.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: StreakBar()));
}

class StreakBar extends ConsumerStatefulWidget {
  const StreakBar({super.key});
  @override
  ConsumerState<StreakBar> createState() => _AppState();
}

class _AppState extends ConsumerState<StreakBar> {
  late final api = ref.read(memberApi);
  late final router = GoRouter(
    initialLocation: '/today',
    refreshListenable: api,
    redirect: (c, s) {
      final path = s.uri.path;
      if (!api.ready || api.startupError != null) {
        return path == '/restore' ? null : '/restore';
      }
      final auth = [
        '/welcome',
        '/login',
        '/signup',
        '/forgot-password',
      ].contains(path);
      if (!api.signedIn) return auth ? null : '/welcome';
      return auth || path == '/restore' || path == '/' ? '/today' : null;
    },
    routes: [
      GoRoute(path: '/welcome', builder: (c, s) => const Welcome()),
      GoRoute(
        path: '/restore',
        builder: (c, s) => Scaffold(
          body: SafeArea(
            child: Center(
              child: api.startupError == null
                  ? const CircularProgressIndicator()
                  : Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(api.startupError!),
                        TextButton(
                          onPressed: api.restore,
                          child: const Text('Retry connection'),
                        ),
                      ],
                    ),
            ),
          ),
        ),
      ),
      for (final mode in ['login', 'signup', 'forgot-password'])
        GoRoute(
          path: '/$mode',
          builder: (c, s) => AuthScreen(api, mode, key: ValueKey(mode)),
        ),
      for (final name in sections.keys)
        GoRoute(
          path: '/$name',
          builder: (c, s) => Workspace(api, name, key: ValueKey(name)),
        ),
      GoRoute(
        path: '/discover-gyms/:id',
        builder: (c, s) =>
            Workspace(api, 'discover-gyms', gym: s.pathParameters['id']),
      ),
    ],
  );
  @override
  void initState() {
    super.initState();
    api.restore();
  }

  @override
  void dispose() {
    router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext c) => MaterialApp.router(
    title: 'StreakBar',
    debugShowCheckedModeBanner: false,
    routerConfig: router,
    theme: memberTheme,
  );
}
