import 'package:flutter_test/flutter_test.dart';

import 'package:doorway/main.dart';

void main() {
  testWidgets('the home screen offers every way into the venue', (tester) async {
    await tester.pumpWidget(const DoorwayApp());
    await tester.pump();
    expect(find.text('Auditorium and outer area'), findsOneWidget);
    for (final title in ['Walk', 'AR guide', 'VR walk', 'Arena', 'Intro']) {
      await tester.scrollUntilVisible(find.text(title), 200);
      expect(find.text(title), findsOneWidget);
    }
  });

  test('every mode opens the auditorium and outer area model, and only that', () {
    expect(venueId, 'third-floor');
    for (final m in modes) {
      expect(m.address, startsWith('https://namma-space-three.vercel.app/experience/?venue=third-floor'));
    }
    expect(modes.map((m) => m.query), ['', '&ar=1', '&vr', '&play', '&intro']);
  });
}
