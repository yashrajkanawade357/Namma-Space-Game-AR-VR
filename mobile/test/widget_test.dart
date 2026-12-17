import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:doorway/main.dart';

void main() {
  testWidgets('the home screen offers every way into the venue', (tester) async {
    await tester.pumpWidget(const DoorwayApp());
    await tester.pump();
    expect(find.text('Auditorium and outer area'), findsOneWidget);
    for (final title in ['Walk', 'AR guide', 'VR walk', 'Arena', 'Play the intro']) {
      await tester.scrollUntilVisible(find.text(title), 200, scrollable: find.byType(Scrollable).first);
      expect(find.text(title), findsOneWidget);
    }
  });

  test('every way in opens the auditorium and outer area model, and only that, in the app\'s colours', () {
    expect(venueId, 'third-floor');
    for (final m in [...modes, intro]) {
      expect(m.address, startsWith('https://namma-space-three.vercel.app/experience/?venue=third-floor'));
      expect(m.address, endsWith('&skin=ember'));
    }
    expect([...modes, intro].map((m) => m.query), ['', '&ar=1', '&vr', '&play', '&intro']);
  });
}
