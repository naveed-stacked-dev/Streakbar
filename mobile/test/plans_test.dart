import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:streakbar_member/core/network/member_api.dart';
import 'package:streakbar_member/features/nutrition/diet_plans.dart';
import 'package:streakbar_member/features/gyms/discovery.dart';

class _Fixture extends MemberApi {
  Json? saved;
  @override
  Future<dynamic> request(
    String path, [
    String method = 'GET',
    dynamic body,
  ]) async {
    if (path == '/templates/mine') return <Json>[];
    if (path == '/discovery') {
      return <Json>[
        {
          'name': 'Studio One',
          'city': 'Pune',
          'amenities': ['Pool'],
        },
        {
          'name': 'Studio Two',
          'city': 'Delhi',
          'amenities': ['Sauna'],
        },
      ];
    }
    if (path == '/templates/personal') {
      return <Json>[
        {
          '_id': 'plan',
          'content': {
            'name': 'Training',
            'meals': [
              {
                'day': 'Every day',
                'name': 'Lunch',
                'food': 'Oats',
                'quantity': 1,
                'unit': 'cup',
                'portion': '1 cup',
                'mode': 'unknown',
              },
            ],
          },
        },
      ];
    }
    if (path == '/templates/personal/plan' && method == 'PUT') {
      saved = body;
      return {};
    }
    throw StateError('Unexpected request $method $path');
  }
}

void main() {
  testWidgets('adds another food to an existing meal and saves both rows', (
    t,
  ) async {
    final api = _Fixture();
    await t.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: DietPlans(api, {'day': '2026-12-28'}),
          ),
        ),
      ),
    );
    await t.pumpAndSettle();
    Future<void> press(String label) async {
      FocusManager.instance.primaryFocus?.unfocus();
      await t.pumpAndSettle();
      if (find.text(label).evaluate().isEmpty) {
        await t.scrollUntilVisible(
          find.text(label),
          180,
          scrollable: find.byType(Scrollable).first,
        );
      }
      final target = find.text(label).last;
      await Scrollable.ensureVisible(t.element(target), alignment: 0.5);
      await t.pumpAndSettle();
      await t.tap(target);
      await t.pumpAndSettle();
    }

    await press('Training');
    await press('Edit');
    await press('Add food');
    await press('Continue');
    await t.enterText(find.byType(TextFormField), 'Apple');
    await press('Save');
    await press('Save diet plan');
    expect(rows(api.saved!['meals']).map((m) => m['food']), ['Oats', 'Apple']);
    expect(rows(api.saved!['meals']).last['name'], 'Lunch');
  });
  testWidgets('discovery filters by city and resets empty results', (t) async {
    await t.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(child: Discovery(_Fixture())),
        ),
      ),
    );
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField), 'Pune');
    await t.pump();
    expect(find.text('Studio Two'), findsNothing);
    await t.enterText(find.byType(TextField), 'Mumbai');
    await t.pump();
    expect(find.text('No gyms match your filters.'), findsOneWidget);
    await t.tap(find.text('Reset filters'));
    await t.pump();
    expect(find.text('Studio Two'), findsOneWidget);
  });
}
