import 'package:flutter_test/flutter_test.dart';
import 'package:legal_connect/core.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('a long form jumps to the first mistake and clears it once fixed', (tester) async {
    final form = GlobalKey<FormState>();
    final years = TextEditingController();
    await tester.pumpWidget(MaterialApp(
      theme: appTheme(),
      home: Scaffold(
        body: Form(
          key: form,
          child: SingleChildScrollView(
            child: Column(children: [
              const SizedBox(height: 300),
              Field('Years', years, validate: (text) => (int.tryParse(text) ?? 0) > 80 ? 'Too many' : null),
              const SizedBox(height: 1500),
              FilledButton(onPressed: () => isValid(form), child: const Text('Save')),
            ]),
          ),
        ),
      ),
    ));
    await tester.enterText(find.byType(TextField), '99');
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Save'));
    await tester.pumpAndSettle();
    expect(find.text('Years').hitTestable(), findsNothing);
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(find.text('Too many').hitTestable(), findsOneWidget);

    await tester.enterText(find.byType(TextField), '7');
    await tester.pumpAndSettle();
    expect(find.text('Too many'), findsNothing);
    expect(isValid(form), isTrue);
  });
}
