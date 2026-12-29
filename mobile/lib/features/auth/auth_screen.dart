import '../../core/config/env.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../../core/network/member_api.dart';

class AuthScreen extends StatefulWidget {
  final MemberApi api;
  final String mode;
  const AuthScreen(this.api, this.mode, {super.key});
  @override
  State<AuthScreen> createState() => _AuthState();
}

class _AuthState extends State<AuthScreen> {
  final form = GlobalKey<FormState>();
  final data = <String, dynamic>{};
  String message = '';
  bool busy = false, visible = false;
  static const key = String.fromEnvironment('FIREBASE_API_KEY'),
      client = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID'),
      ios = String.fromEnvironment('GOOGLE_IOS_CLIENT_ID');
  static Future<void>? googleInit;
  Future<void> execute(Future<void> Function() job) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = '';
    });
    try {
      await job();
    } on DioException {
      if (mounted) {
        setState(
          () => message =
              'Could not exchange Google credentials. Check your Firebase configuration.',
        );
      }
    } catch (e) {
      if (mounted) setState(() => message = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> google() async {
    final g = GoogleSignIn.instance;
    await (googleInit ??= g.initialize(
      clientId: ios.isEmpty ? null : ios,
      serverClientId: client,
    ));
    final account = await g.authenticate();
    try {
      final idToken = account.authentication.idToken;
      if (idToken == null) {
        throw ApiError('Google sign-in did not return an ID token.');
      }
      final exchange = await Dio().post(
        'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp',
        queryParameters: {'key': key},
        data: {
          'requestUri': 'http://localhost',
          'postBody': Uri(
            queryParameters: {'id_token': idToken, 'providerId': 'google.com'},
          ).query,
          'returnSecureToken': true,
        },
      );
      await widget.api.authenticate('/login/google', {
        'idToken': exchange.data['idToken'],
        'zone': Env.defaultZone,
      });
    } finally {
      await g.signOut();
    }
  }

  @override
  Widget build(BuildContext c) {
    final signup = widget.mode == 'signup',
        forgot = widget.mode == 'forgot-password';
    Widget field(
      String name,
      String label, {
      String? initial,
      bool password = false,
    }) => Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: TextFormField(
        initialValue: initial,
        enabled: !busy,
        obscureText: password && !visible,
        autocorrect: !password,
        keyboardType: name == 'email' ? TextInputType.emailAddress : null,
        decoration: InputDecoration(
          labelText: label,
          suffixIcon: password
              ? IconButton(
                  tooltip: 'Show or hide password',
                  onPressed: () => setState(() => visible = !visible),
                  icon: Icon(visible ? Icons.visibility_off : Icons.visibility),
                )
              : null,
        ),
        validator: (v) => (v ?? '').trim().isEmpty
            ? 'Required'
            : name == 'email' && !v!.contains('@')
            ? 'Enter an email address'
            : signup && password && v!.length < 10
            ? 'Use at least 10 characters'
            : null,
        onSaved: (v) => data[name] = password ? v : v?.trim(),
      ),
    );
    return Scaffold(
      appBar: AppBar(title: const Text('StreakBar')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(16),
                    child: Image.asset(
                      'assets/training-floor.jpg',
                      height: 150,
                      fit: BoxFit.cover,
                    ),
                  ),
                  const SizedBox(height: 20),
                  Text(
                    signup
                        ? 'Create your member account'
                        : forgot
                        ? 'Reset your password'
                        : 'Member sign in',
                    style: Theme.of(c).textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 18),
                  Form(
                    key: form,
                    child: Column(
                      children: [
                        if (signup) field('name', 'Full name'),
                        field('email', 'Email'),
                        if (!forgot)
                          field('password', 'Password', password: true),
                        if (signup) ...[
                          field('city', 'City'),
                          field('zone', 'Time zone', initial: Env.defaultZone),
                        ],
                      ],
                    ),
                  ),
                  if (message.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.all(8),
                      child: Semantics(liveRegion: true, child: Text(message)),
                    ),
                  if (busy) const LinearProgressIndicator(),
                  FilledButton(
                    onPressed: busy
                        ? null
                        : () => execute(() async {
                            if (!form.currentState!.validate()) return;
                            form.currentState!.save();
                            if (forgot) {
                              await widget.api.request(
                                '/forgot-password',
                                'POST',
                                {'email': data['email']},
                              );
                              if (mounted) {
                                setState(
                                  () => message =
                                      'If your member account is eligible, check your email. Open the link in your browser, choose a password, then sign in here.',
                                );
                              }
                            } else {
                              await widget.api.authenticate(
                                signup ? '/signup' : '/login',
                                data,
                              );
                            }
                          }),
                    child: Text(
                      signup
                          ? 'Create account'
                          : forgot
                          ? 'Send reset email'
                          : 'Sign in',
                    ),
                  ),
                  if (!forgot) ...[
                    OutlinedButton(
                      onPressed: busy || key.isEmpty || client.isEmpty
                          ? null
                          : () => execute(google),
                      child: const Text('Continue with Google'),
                    ),
                    if (key.isEmpty || client.isEmpty)
                      const Text(
                        'Google sign-in is unconfigured for this build.',
                      ),
                  ],
                  if (!signup && !forgot)
                    TextButton(
                      onPressed: busy ? null : () => c.push('/forgot-password'),
                      child: const Text('Forgot password?'),
                    ),
                  TextButton(
                    onPressed: busy
                        ? null
                        : () => signup || forgot
                              ? c.go('/login')
                              : c.push('/signup'),
                    child: Text(
                      signup || forgot
                          ? 'Back to sign in'
                          : 'Create a member account',
                    ),
                  ),
                  if (!signup && !forgot && const bool.fromEnvironment('DEMO'))
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => execute(
                              () => widget.api.authenticate('/login', {
                                'email': 'member@streakbar.test',
                                'password': 'StreakbarDemo1!',
                              }),
                            ),
                      child: const Text('Try member demo'),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
