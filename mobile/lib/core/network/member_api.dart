import 'package:dio/dio.dart';
import '../config/env.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

typedef Json = Map<String, dynamic>;
List<Json> rows(dynamic value) => (value as List? ?? []).cast<Json>();
final memberApi = Provider((ref) => MemberApi());

class ApiError implements Exception {
  final String message;
  ApiError(this.message);
  @override
  String toString() => message;
}

class MemberApi extends ChangeNotifier {
  MemberApi({Dio? client, FlutterSecureStorage? store})
    : http =
          client ??
          Dio(
            BaseOptions(
              baseUrl: Env.apiUrl,
              connectTimeout: const Duration(seconds: 12),
              receiveTimeout: const Duration(seconds: 25),
            ),
          ),
      storage = store ?? const FlutterSecureStorage();
  final Dio http;
  final FlutterSecureStorage storage;
  String get key => 'streakbar.member.refresh.${http.options.baseUrl}';
  String? _cookie, _token;
  Future<void>? _renewal;
  bool ready = false;
  String? startupError;
  Json? me;
  bool get signedIn => me != null;
  Future<Response<dynamic>> _send(
    String path,
    String method,
    dynamic body, {
    bool session = false,
  }) async {
    try {
      return await http.request(
        path,
        data: body,
        options: Options(
          method: method,
          followRedirects: false,
          headers: {
            'X-Streakbar-Portal': 'users',
            if (session && _cookie != null) 'Cookie': _cookie,
            if (!session && _token != null) 'Authorization': 'Bearer $_token',
          },
        ),
      );
    } on DioException catch (e) {
      if (e.response == null) {
        throw ApiError(
          'Could not reach StreakBar. Check your connection and retry.',
        );
      }
      rethrow;
    }
  }

  ApiError _error(DioException e) {
    final data = e.response?.data;
    return ApiError(
      data is Map && data['error'] is String
          ? data['error']
          : 'Request failed (${e.response?.statusCode}). Please retry.',
    );
  }

  Future<void> restore() async {
    ready = false;
    startupError = null;
    notifyListeners();
    try {
      _cookie = await storage.read(key: key);
      if (_cookie != null) {
        await _refresh();
        if (_token != null) await reload();
      }
    } catch (e) {
      startupError = e.toString();
    } finally {
      ready = true;
      notifyListeners();
    }
  }

  Future<void> authenticate(String path, Json data) async {
    try {
      final res = await _send(path, 'POST', data);
      final cookie = res.headers['set-cookie']
          ?.map((s) => s.split(';').first)
          .where((s) => s.startsWith('sb_refresh_users='))
          .firstOrNull;
      if (cookie == null) {
        throw ApiError('Member session cookie missing. Check the API address.');
      }
      await storage.write(key: key, value: cookie);
      _cookie = cookie;
      _token = res.data['token'];
      await reload();
    } on DioException catch (e) {
      throw _error(e);
    }
  }

  Future<void> _refresh() async {
    final previous = _cookie;
    try {
      final res = await _send('/session/refresh', 'POST', null, session: true);
      if (_cookie == previous) _token = res.data['token'];
    } on DioException catch (e) {
      if (e.response?.statusCode == 401 && _cookie == previous) {
        await _clear();
        return;
      }
      throw _error(e);
    }
  }

  Future<dynamic> request(
    String path, [
    String method = 'GET',
    dynamic body,
  ]) async {
    final used = _token, cookie = _cookie;
    try {
      return (await _send(path, method, body)).data;
    } on DioException catch (e) {
      if (e.response?.statusCode != 401 || used == null || cookie != _cookie) {
        throw _error(e);
      }
      if (used == _token) {
        await (_renewal ??= _refresh().whenComplete(() => _renewal = null));
      }
      if (_token == null || _cookie != cookie) {
        throw ApiError('Session ended. Sign in again.');
      }
      try {
        return (await _send(path, method, body)).data;
      } on DioException catch (e) {
        throw _error(e);
      }
    }
  }

  Future<void> reload() async {
    final cookie = _cookie;
    final profile = await request('/me');
    if (cookie != null && cookie == _cookie) {
      me = profile;
      notifyListeners();
    }
  }

  Future<void> logout() async {
    try {
      await _send('/session/logout', 'POST', null, session: true);
    } on DioException catch (e) {
      throw _error(e);
    }
    await _clear();
  }

  Future<void> _clear() async {
    await storage.delete(key: key);
    _token = null;
    _cookie = null;
    me = null;
    notifyListeners();
  }
}
