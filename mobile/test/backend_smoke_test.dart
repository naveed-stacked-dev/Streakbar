import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:streakbar_member/core/network/member_api.dart';

void main() {
  const base = String.fromEnvironment('SMOKE_API');
  test(
    'member client exercises real development routes with web reset',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      MemberApi client() => MemberApi(client: Dio(BaseOptions(baseUrl: base)));
      final api = client();
      const email = 'member@mobile.example.test',
          pass = 'Original member password!';
      await api.authenticate('/signup', {
        'email': email,
        'password': pass,
        'name': 'Member Tester',
        'zone': 'UTC',
        'city': 'Pune',
      });
      final restored = client();
      await restored.restore();
      expect(restored.me?['user']['userId'], api.me?['user']['userId']);
      final day = api.me!['day'], weekday = DateTime.parse(day).weekday % 7;
      await api.request('/account', 'PUT', {
        'name': 'Updated member',
        'city': 'Pune',
        'zone': 'UTC',
        'heightCm': 170,
        'weightKg': 70,
      });
      await api.request('/workouts/$weekday', 'PUT', {
        'items': [
          {'name': 'Cycling', 'minutes': 15},
        ],
      });
      await api.request('/templates/source', 'PUT', {'source': 'personal'});
      await api.request('/today', 'POST', {
        'name': 'Squat',
        'sets': 3,
        'reps': 8,
      });
      await api.reload();
      final item = rows(
        api.me!['session']['items'],
      ).firstWhere((i) => i['name'] == 'Squat');
      await api.request('/today/${item['id']}', 'PUT', {'done': true});
      await api.reload();
      expect(
        rows(
          api.me!['session']['items'],
        ).firstWhere((i) => i['name'] == 'Squat')['done'],
        true,
      );
      await api.request('/today/${item['id']}', 'DELETE');
      await api.request('/calendar', 'PUT', {'date': day, 'state': 'rest'});
      final gyms = rows(await api.request('/discovery'));
      final club = await api.request('/gym-profile/${gyms.first['_id']}');
      expect(club['name'], 'Member smoke club');
      final location = await api.request('/locations', 'POST', {
        'zone': 'UTC',
        'name': 'Training floor',
        'pin': {'latitude': 18.52, 'longitude': 73.85},
      });
      final visit = await api.request('/scan', 'POST', {
        'code': location['token'],
        'fix': {
          'latitude': 18.52,
          'longitude': 73.85,
          'accuracy': 5,
          'timestamp': DateTime.now().millisecondsSinceEpoch,
        },
      });
      expect(visit['date'], day);
      await api.request('/locations/${location['_id']}', 'DELETE');
      final meal = {
        'name': 'Breakfast',
        'food': 'Oats',
        'day': 'Every day',
        'quantity': 1,
        'unit': 'cup',
        'portion': '1 cup',
        'mode': 'unknown',
      };
      final data = {
        'name': 'Training meals',
        'meals': [meal],
        'notes': '',
        'dailyTargets': {'protein': 75},
      };
      final plan = await api.request('/templates/personal', 'POST', data);
      await api.request('/templates/personal/${plan['_id']}', 'PUT', {
        ...data,
        'name': 'Revised meals',
      });
      expect(
        rows(await api.request('/templates/personal')).first['content']['name'],
        'Revised meals',
      );
      await api.request('/templates/personal/${plan['_id']}', 'DELETE');
      await api.request('/requests/decline', 'POST', {'state': 'declined'});
      await api.request('/requests/accept', 'POST', {'state': 'accepted'});
      final assigned = rows(await api.request('/templates/mine'));
      expect(
        assigned.map((a) => a['content']['kind']),
        containsAll(['diet', 'workout']),
      );
      final source = assigned.firstWhere(
        (a) => a['content']['kind'] == 'workout',
      )['_id'];
      await api.request('/templates/source', 'PUT', {'source': source});
      await api.reload();
      final row = rows(
        api.me!['session']['items'],
      ).firstWhere((i) => i['name'] == 'Row');
      await api.request('/today/${row['id']}', 'PUT', {'done': true});
      await api.request('/templates/source', 'PUT', {'source': 'personal'});
      await api.request('/templates/source', 'PUT', {'source': source});
      await api.reload();
      expect(
        rows(
          api.me!['session']['items'],
        ).firstWhere((i) => i['name'] == 'Row')['done'],
        true,
      );
      final notices = rows(await api.request('/notifications'));
      await api.request('/notifications/${notices.first['_id']}', 'PUT');
      expect(
        rows(await api.request('/templates/nutrition?q=banana')),
        isNotEmpty,
      );
      expect(await api.request('/notifications'), isA<List>());
      await api.request('/notifications/all', 'PUT');
      await api.logout();
      expect(api.signedIn, false);
      await api.authenticate('/login', {'email': email, 'password': pass});
      await api.request('/forgot-password', 'POST', {'email': email});
      // Allow the companion browser to complete the emailed link.
      final changed = client();
      for (int i = 0; i < 35; i++) {
        try {
          await changed.authenticate('/login', {
            'email': email,
            'password': 'Changed mobile password!',
          });
          break;
        } on ApiError {
          await Future<void>.delayed(const Duration(seconds: 1));
        }
      }
      expect(changed.signedIn, true);
      await expectLater(api.request('/me'), throwsA(isA<ApiError>()));
      await changed.logout();
      final empty = client();
      await empty.restore();
      expect(empty.signedIn, false);
    },
    skip: base.isEmpty,
    timeout: const Timeout(Duration(minutes: 2)),
  );
}
