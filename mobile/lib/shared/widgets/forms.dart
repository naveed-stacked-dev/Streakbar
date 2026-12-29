import 'package:flutter/material.dart';
import '../../core/network/member_api.dart';

class Entry {
  final String keyName, label;
  final dynamic initial;
  final bool required, secret, numeric;
  final List<String> choices;
  const Entry(
    this.keyName,
    this.label, {
    this.initial,
    this.required = true,
    this.secret = false,
    this.numeric = false,
    this.choices = const [],
  });
}

Future<Json?> inputForm(
  BuildContext context,
  String title,
  List<Entry> fields, {
  String action = 'Save',
}) => Navigator.of(context).push<Json>(
  MaterialPageRoute(builder: (_) => _FormScreen(title, fields, action)),
);

class _FormScreen extends StatefulWidget {
  final String title, action;
  final List<Entry> fields;
  const _FormScreen(this.title, this.fields, this.action);
  @override
  State<_FormScreen> createState() => _FormState();
}

class _FormState extends State<_FormScreen> {
  final form = GlobalKey<FormState>();
  final data = <String, dynamic>{};
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(widget.title)),
    body: SafeArea(
      child: Form(
        key: form,
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final f in widget.fields)
                Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: f.choices.isEmpty
                      ? TextFormField(
                          initialValue: f.initial?.toString(),
                          decoration: InputDecoration(labelText: f.label),
                          obscureText: f.secret,
                          keyboardType: f.numeric
                              ? const TextInputType.numberWithOptions(
                                  decimal: true,
                                  signed: true,
                                )
                              : null,
                          validator: (v) =>
                              f.required && (v ?? '').trim().isEmpty
                              ? 'Required'
                              : f.numeric &&
                                    (v ?? '').isNotEmpty &&
                                    num.tryParse(v!)?.isFinite != true
                              ? 'Enter a number'
                              : null,
                          onSaved: (v) =>
                              data[f.keyName] = f.numeric && v!.isNotEmpty
                              ? num.parse(v)
                              : v?.trim() ?? '',
                        )
                      : DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: f.choices.contains(f.initial)
                              ? f.initial
                              : f.choices.first,
                          decoration: InputDecoration(labelText: f.label),
                          items: f.choices
                              .map(
                                (x) => DropdownMenuItem(
                                  value: x,
                                  child: Text(x.isEmpty ? 'Unspecified' : x),
                                ),
                              )
                              .toList(),
                          onChanged: (_) {},
                          onSaved: (v) => data[f.keyName] = v,
                        ),
                ),
              FilledButton(
                onPressed: () {
                  if (form.currentState!.validate()) {
                    form.currentState!.save();
                    Navigator.pop(context, data);
                  }
                },
                child: Text(widget.action),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

void feedback(BuildContext c, Object message) {
  if (c.mounted) {
    ScaffoldMessenger.of(c)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message.toString())));
  }
}

Future<bool> confirm(BuildContext c, String question) async =>
    await showDialog<bool>(
      context: c,
      builder: (c) => AlertDialog(
        title: Text(question),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Confirm'),
          ),
        ],
      ),
    ) ??
    false;

class Panel extends StatelessWidget {
  final String title;
  final List<Widget> children;
  const Panel(this.title, this.children, {super.key});
  @override
  Widget build(BuildContext c) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(title, style: Theme.of(c).textTheme.titleLarge),
          const SizedBox(height: 10),
          ...children,
        ],
      ),
    ),
  );
}

class Remote extends StatefulWidget {
  final MemberApi api;
  final String path;
  final Widget Function(List<Json>, VoidCallback) builder;
  const Remote(this.api, this.path, this.builder, {super.key});
  @override
  State<Remote> createState() => _RemoteState();
}

class _RemoteState extends State<Remote> {
  late Future<dynamic> future = widget.api.request(widget.path);
  void load() => setState(() {
    future = widget.api.request(widget.path);
  });
  @override
  void didUpdateWidget(Remote old) {
    super.didUpdateWidget(old);
    if (old.path != widget.path) future = widget.api.request(widget.path);
  }

  @override
  Widget build(BuildContext c) => FutureBuilder(
    future: future,
    builder: (c, s) {
      if (s.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (s.hasError) {
        return Column(
          children: [
            Text(s.error.toString()),
            TextButton(onPressed: load, child: const Text('Retry')),
          ],
        );
      }
      return widget.builder(rows(s.data), load);
    },
  );
}

typedef Mutation =
    Future<bool> Function(String path, String method, Json? data);
const weekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
String dateKey(DateTime date) => date.toIso8601String().substring(0, 10);
