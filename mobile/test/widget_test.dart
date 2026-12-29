import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:streakbar_member/features/workouts/muscle_map.dart';
import 'package:streakbar_member/features/attendance/attendance.dart';
import 'package:streakbar_member/features/workouts/workouts.dart';
import 'package:streakbar_member/features/activity/activity.dart';
import 'package:streakbar_member/shared/widgets/forms.dart';

void main() {
  testWidgets('long forms save off-screen fields on a small phone', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 480);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    Map<String, dynamic>? result;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () async {
                result = await inputForm(context, 'Plan details', [
                  const Entry('name', 'Plan name'),
                  for (int i = 0; i < 12; i++)
                    Entry('item$i', 'Field $i', required: false),
                ]);
              },
              child: const Text('Edit'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Edit'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).first, 'Training days');
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pumpAndSettle();
    await tester.drag(
      find.byType(SingleChildScrollView),
      const Offset(0, -900),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(result?['name'], 'Training days');
  });
  test('reads both web QR links and printed codes', () {
    expect(attendanceCode('https://club.test/?scan=ABC'), 'ABC');
    expect(attendanceCode(' gym-code '), 'gym-code');
  });
  testWidgets(
    'body map selects anatomical regions by touch and reconciles the rear view',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(360, 800);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(body: SingleChildScrollView(child: MuscleMap())),
        ),
      );
      final body = find.byWidgetPredicate(
        (w) => w is CustomPaint && w.size == const Size(216, 459),
      );
      final figure = tester.renderObject<RenderBox>(body);
      expect(
        tester.getBottomLeft(body).dy - tester.getTopLeft(body).dy,
        greaterThan(459),
      );
      await tester.tapAt(figure.localToGlobal(const Offset(128, 102)));
      await tester.pump();
      expect(find.text('Chest'), findsNWidgets(2));
      await tester.tap(find.text('Female'));
      await tester.pump();
      expect(find.text('Chest'), findsNWidgets(2));
      await tester.tap(find.text('Back').first);
      await tester.pump();
      expect(find.text('Select a muscle'), findsOneWidget);
      await tester.ensureVisible(find.text('Glutes'));
      await tester.tap(find.text('Glutes'));
      await tester.pump();
      expect(find.text('Glutes'), findsNWidgets(2));
    },
  );
  testWidgets('Today toggles completion using the server item ID', (
    tester,
  ) async {
    String? called;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: TodayList(
            {
              'session': {
                'items': [
                  {'id': 'a', 'name': 'Walking', 'minutes': 15, 'done': false},
                ],
              },
            },
            (path, method, data) async {
              called = '$method $path ${data?['done']}';
              return true;
            },
          ),
        ),
      ),
    );
    await tester.tap(find.byType(Checkbox));
    expect(called, 'PUT /today/a true');
  });
  testWidgets('calendar navigates months and saves a date in member time', (
    tester,
  ) async {
    String? day;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: VisitCalendar({'day': '2026-12-31'}, (p, m, d) async {
              day = d?['date'];
              return true;
            }),
          ),
        ),
      ),
    );
    await tester.tap(find.byTooltip('Next month'));
    await tester.pump();
    await tester.tap(find.text('1'));
    await tester.pump();
    await tester.ensureVisible(find.text('rest'));
    await tester.tap(find.text('rest'));
    expect(day, '2027-01-01');
  });
  test('formats local calendar dates', () {
    expect(dateKey(DateTime(2026, 1, 3)), '2026-01-03');
  });
}
