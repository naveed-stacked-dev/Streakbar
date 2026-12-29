import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:streakbar_member/main.dart' as app;

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets(
    'development member signs in, visits all sections, uses map, signs out',
    (t) async {
      app.main();
      Future<void> waitFor(Finder f) async {
        final end = DateTime.now().add(const Duration(seconds: 45));
        while (f.evaluate().isEmpty && DateTime.now().isBefore(end)) {
          await t.pump(const Duration(milliseconds: 250));
        }
        expect(f, findsWidgets);
      }

      Future<void> press(Finder f) async {
        await waitFor(f);
        await Scrollable.ensureVisible(t.element(f.first), alignment: 0.5);
        await t.pumpAndSettle();
        await waitFor(f.hitTestable());
        await t.tap(f.hitTestable().first);
        await t.pumpAndSettle();
      }

      Future<void> menu(String section) async {
        await press(find.byTooltip('Member menu'));
        final tile = find.descendant(
          of: find.byType(Drawer),
          matching: find.text(section),
        );
        if (tile.evaluate().isEmpty) {
          await t.scrollUntilVisible(
            tile,
            200,
            scrollable: find
                .descendant(
                  of: find.byType(Drawer),
                  matching: find.byType(Scrollable),
                )
                .first,
          );
        }
        await press(tile);
        await waitFor(
          find.descendant(
            of: find.byType(AppBar),
            matching: find.text(section),
          ),
        );
      }

      await t.pumpAndSettle();
      if (find.text('Sign in').evaluate().isNotEmpty) {
        await press(find.text('Sign in'));
        await waitFor(find.byType(TextFormField));
        await t.enterText(
          find.byType(TextFormField).at(0),
          'member@streakbar.test',
        );
        await t.enterText(find.byType(TextFormField).at(1), 'StreakbarDemo1!');
        await t.testTextInput.receiveAction(TextInputAction.done);
        FocusManager.instance.primaryFocus?.unfocus();
        await t.pumpAndSettle();
        for (var i = 0; i < 50 && t.view.viewInsets.bottom > 0; i++) {
          await t.pump(const Duration(milliseconds: 100));
        }
        await press(find.widgetWithText(FilledButton, 'Sign in'));
      }
      await waitFor(find.text("Today's workout"));
      await press(find.widgetWithText(ActionChip, 'Muscle Map'));
      await press(find.text('Female'));
      await press(find.text('Back').first);
      await press(find.text('Glutes'));
      expect(find.text('Glutes'), findsNWidgets(2));
      for (final section in [
        'Workouts',
        'Visit calendar',
        'My Analytics',
        'My gym',
        'Discover gyms',
        'Diet plans',
        'Personal QR',
        'Check in',
        'Notifications',
        'Account',
      ]) {
        await menu(section);
      }
      await press(find.text('Sign out'));
      await waitFor(find.text('Sign in'));
      await t.pumpWidget(const SizedBox.shrink());
      await t.pumpAndSettle();
    },
  );
}
