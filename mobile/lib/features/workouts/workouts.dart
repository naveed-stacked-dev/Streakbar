import 'package:flutter/material.dart';
import '../../core/network/member_api.dart';
import '../../shared/widgets/forms.dart';
import 'exercises.dart';

String volume(Json item) => [
  for (final k in ['sets', 'reps', 'minutes'])
    if (item[k] != null) '${item[k]} $k',
].join(' · ');
Future<Json?> movement(BuildContext c) async {
  String custom = '';
  final name = await showDialog<String>(
    context: c,
    builder: (d) => AlertDialog(
      title: const Text('Choose an exercise'),
      content: Autocomplete<String>(
        optionsBuilder: (v) => exerciseLibrary
            .where((e) => e.toLowerCase().contains(v.text.toLowerCase()))
            .take(20),
        onSelected: (v) => Navigator.pop(d, v),
        fieldViewBuilder: (c, controller, focus, submit) => TextField(
          controller: controller,
          onChanged: (value) => custom = value.trim(),
          focusNode: focus,
          decoration: const InputDecoration(
            labelText: 'Search or enter a movement',
          ),
          onSubmitted: (v) {
            if (v.trim().isNotEmpty) Navigator.pop(d, v.trim());
          },
        ),
      ),
      actions: [
        TextButton(
          onPressed: () {
            if (custom.isNotEmpty) Navigator.pop(d, custom);
          },
          child: const Text('Use custom movement'),
        ),
        TextButton(
          onPressed: () => Navigator.pop(d),
          child: const Text('Cancel'),
        ),
      ],
    ),
  );
  if (name == null || !c.mounted) return null;
  final data = await inputForm(c, name, const [
    Entry('sets', 'Sets', numeric: true, required: false),
    Entry('reps', 'Reps', numeric: true, required: false),
    Entry('minutes', 'Minutes', numeric: true, required: false),
  ], action: 'Add exercise');
  data?.removeWhere((k, v) => v == '');
  if (data != null) data['name'] = name;
  return data;
}

class TodayList extends StatelessWidget {
  final Json me;
  final Mutation mutate;
  const TodayList(this.me, this.mutate, {super.key});
  @override
  Widget build(BuildContext c) {
    final items = rows(me['session']['items']);
    final done = items.where((x) => x['done'] == true).length;
    return Panel("Today's workout", [
      Text(
        '${me['session']['sourceLabel'] ?? 'Personal plan'} · $done/${items.length} completed',
      ),
      LinearProgressIndicator(value: items.isEmpty ? 0 : done / items.length),
      if (items.isNotEmpty && done == items.length)
        const Text('Session complete'),
      if (items.isEmpty) const Text('No exercises scheduled today.'),
      for (final i in items)
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: Checkbox(
            value: i['done'] == true,
            onChanged: (v) => mutate('/today/${i['id']}', 'PUT', {'done': v}),
          ),
          title: Text(i['name']),
          subtitle: Text(volume(i)),
          trailing: IconButton(
            tooltip: 'Remove exercise',
            icon: const Icon(Icons.close),
            onPressed: () => mutate('/today/${i['id']}', 'DELETE', null),
          ),
        ),
      OutlinedButton.icon(
        onPressed: () async {
          final i = await movement(c);
          if (i != null) await mutate('/today', 'POST', i);
        },
        icon: const Icon(Icons.add),
        label: const Text('Add exercise'),
      ),
    ]);
  }
}

class Workouts extends StatefulWidget {
  final MemberApi api;
  final Json me;
  final Mutation mutate;
  const Workouts(this.api, this.me, this.mutate, {super.key});
  @override
  State<Workouts> createState() => _WorkoutsState();
}

class _WorkoutsState extends State<Workouts> {
  late int day = DateTime.parse(widget.me['day']).weekday % 7;
  String source = 'personal';
  @override
  Widget build(BuildContext c) => Remote(widget.api, '/templates/mine', (
    all,
    reload,
  ) {
    final assignments = all.where((a) => a['content']['kind'] == 'workout');
    final a = assignments.where((a) => a['_id'] == source).firstOrNull;
    final schedule = rows(
      a == null ? widget.me['workouts'] : a['content']['schedule'],
    );
    final items = [
      for (final row in schedule)
        if (row['day'] == day) ...rows(row['items']),
    ];
    Future<bool> save(int d, List<Json> next) =>
        widget.mutate('/workouts/$d', 'PUT', {'items': next});
    return Column(
      children: [
        Panel('Weekly plan', [
          DropdownButtonFormField<String>(
            isExpanded: true,
            initialValue: a == null ? 'personal' : source,
            items: [
              const DropdownMenuItem(
                value: 'personal',
                child: Text('Personal workout'),
              ),
              for (final a in assignments)
                DropdownMenuItem(
                  value: a['_id'] as String,
                  child: Text('${a['gymName']} · ${a['content']['name']}'),
                ),
            ],
            onChanged: (s) => setState(() => source = s!),
          ),
          if (assignments.isEmpty)
            const Text('Workouts assigned by your gym will appear here.'),
          if (a != null)
            Text(
              [
                a['effective'],
                a['content']['description'],
                ...(a['content']['goals'] ?? []),
                a['content']['notes'],
              ].where((v) => v != null && v != '').join(' · '),
            ),
          Wrap(
            spacing: 4,
            children: [
              for (int i = 0; i < 7; i++)
                ChoiceChip(
                  label: Text(weekdays[i].substring(0, 3)),
                  selected: day == i,
                  onSelected: (_) => setState(() => day = i),
                ),
            ],
          ),
          if (items.isEmpty) const Text('Rest day or unscheduled'),
          for (final (index, i) in items.indexed)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(i['name']),
              subtitle: Text(volume(i)),
              trailing: Wrap(
                children: [
                  IconButton(
                    tooltip: 'Add to Today',
                    onPressed: () => widget.mutate('/today', 'POST', {
                      ...i,
                      'plannerDay': day,
                      if (a != null) ...{'assignment': source, 'index': index},
                    }),
                    icon: const Icon(Icons.playlist_add),
                  ),
                  if (a == null)
                    IconButton(
                      tooltip: 'Remove exercise',
                      onPressed: () => save(day, [...items]..removeAt(index)),
                      icon: const Icon(Icons.close),
                    ),
                ],
              ),
            ),
          if (a == null) ...[
            OutlinedButton(
              onPressed: () async {
                final i = await movement(c);
                if (i != null) await save(day, [...items, i]);
              },
              child: const Text('Add exercise'),
            ),
            TextButton(
              onPressed: () async {
                final d = await inputForm(c, 'Replace another day', [
                  Entry(
                    'day',
                    'Copy to',
                    choices: weekdays,
                    initial: weekdays[(day + 1) % 7],
                  ),
                ], action: 'Replace plan');
                if (d != null) await save(weekdays.indexOf(d['day']), items);
              },
              child: const Text('Copy day’s plan'),
            ),
          ],
          FilledButton(
            onPressed: () =>
                widget.mutate('/templates/source', 'PUT', {'source': source}),
            child: Text(
              (widget.me['session']['source'] ?? 'personal') == source
                  ? 'Reapply this plan to Today'
                  : 'Use this plan for Today',
            ),
          ),
        ]),
        Panel('Session history', [
          if (rows(widget.me['history']).isEmpty)
            const Text('Past daily checklists appear here.'),
          for (final s in rows(widget.me['history']))
            ExpansionTile(
              title: Text(s['date']),
              subtitle: Text(
                '${rows(s['items']).where((i) => i['done'] == true).length}/${rows(s['items']).length} completed',
              ),
              children: [
                for (final i in rows(s['items']))
                  ListTile(
                    leading: Icon(
                      i['done'] == true
                          ? Icons.check_circle
                          : Icons.circle_outlined,
                    ),
                    title: Text(i['name']),
                    subtitle: Text(volume(i)),
                  ),
              ],
            ),
        ]),
      ],
    );
  });
}
