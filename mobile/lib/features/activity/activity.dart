import 'package:flutter/material.dart';
import '../../core/network/member_api.dart';
import '../../shared/widgets/forms.dart';

class VisitCalendar extends StatefulWidget {
  final Json me;
  final Mutation mutate;
  const VisitCalendar(this.me, this.mutate, {super.key});
  @override
  State<VisitCalendar> createState() => _CalendarState();
}

class _CalendarState extends State<VisitCalendar> {
  late DateTime selected = DateTime.parse(widget.me['day']);
  late DateTime month = DateTime(selected.year, selected.month);
  @override
  Widget build(BuildContext c) {
    final visits = rows(widget.me['visits']), notes = rows(widget.me['notes']);
    final key = dateKey(selected), prefix = dateKey(month).substring(0, 7);
    String status(String d) =>
        visits
            .where((v) => v['date'] == d)
            .map((v) => v['kind'].toString())
            .firstOrNull ??
        notes.where((n) => n['date'] == d).firstOrNull?['state'] ??
        'blank';
    const colors = {
      'personal': Colors.blue,
      'gym': Colors.deepOrange,
      'rest': Colors.green,
      'leave': Colors.amber,
    };
    final atDay = visits.where((v) => v['date'] == key);
    return Column(
      children: [
        Panel(MaterialLocalizations.of(c).formatMonthYear(month), [
          Row(
            children: [
              IconButton(
                tooltip: 'Previous month',
                onPressed: () => setState(
                  () => month = DateTime(month.year, month.month - 1),
                ),
                icon: const Icon(Icons.chevron_left),
              ),
              TextButton(
                onPressed: () => setState(() {
                  selected = DateTime.parse(widget.me['day']);
                  month = DateTime(selected.year, selected.month);
                }),
                child: const Text('Today'),
              ),
              IconButton(
                tooltip: 'Next month',
                onPressed: () => setState(
                  () => month = DateTime(month.year, month.month + 1),
                ),
                icon: const Icon(Icons.chevron_right),
              ),
            ],
          ),
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 7,
            children: [
              for (final d in weekdays) Center(child: Text(d.substring(0, 2))),
              for (int n = 0; n < month.weekday % 7; n++) const SizedBox(),
              for (
                int d = 1;
                d <= DateTime(month.year, month.month + 1, 0).day;
                d++
              )
                Builder(
                  builder: (c) {
                    final date = DateTime(month.year, month.month, d);
                    final iso = dateKey(date), state = status(iso);
                    return Semantics(
                      label: '$iso $state',
                      selected: iso == key,
                      child: InkWell(
                        onTap: () => setState(() => selected = date),
                        child: Container(
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            border: iso == key
                                ? Border.all(color: Colors.deepOrange)
                                : null,
                          ),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text('$d'),
                              Container(
                                height: 4,
                                width: 12,
                                color: colors[state],
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  },
                ),
            ],
          ),
          Wrap(
            spacing: 10,
            children: [
              for (final label in colors.keys)
                Text(
                  '$label · ${[...visits, ...notes].where((r) => r['date'].startsWith(prefix) && (r['state'] ?? r['kind']) == label).length}',
                  style: TextStyle(color: colors[label]),
                ),
            ],
          ),
        ]),
        Panel(key, [
          if (atDay.isEmpty) const Text('No check-ins on this date.'),
          for (final v in atDay)
            ListTile(
              title: Text(v['name'] ?? v['kind']),
              subtitle: Text('${v['kind']} · ${v['at']}\n${v['reason'] ?? ''}'),
            ),
          for (final l in rows(widget.me['links']))
            for (final p in rows(l['periods']))
              if (p['state'] == 'accepted' &&
                  key.compareTo(p['start']) >= 0 &&
                  key.compareTo(p['end']) <= 0)
                Text('${l['gymName']} · ${p['plan']}'),
          Wrap(
            spacing: 6,
            children: [
              for (final s in ['rest', 'leave', 'blank'])
                ActionChip(
                  label: Text(s == 'blank' ? 'Clear note' : s),
                  onPressed: () => widget.mutate('/calendar', 'PUT', {
                    'date': key,
                    'state': s,
                  }),
                ),
            ],
          ),
        ]),
      ],
    );
  }
}

class Analytics extends StatefulWidget {
  final Json me;
  const Analytics(this.me, {super.key});
  @override
  State<Analytics> createState() => _AnalyticsState();
}

class _AnalyticsState extends State<Analytics> {
  late DateTime today = DateTime.parse(widget.me['day']);
  late DateTime start = DateTime(today.year, today.month), end = today;
  @override
  Widget build(BuildContext c) {
    bool includes(Json row) =>
        dateKey(start).compareTo(row['date']) <= 0 &&
        dateKey(end).compareTo(row['date']) >= 0;
    final sessions = [
          ...rows(widget.me['history']),
          widget.me['session'] as Json,
        ],
        visits = rows(widget.me['visits']);
    final earliest = [
      today,
      ...[...sessions, ...visits].map((r) => DateTime.parse(r['date'])),
    ].reduce((a, b) => a.isBefore(b) ? a : b);
    final presets = {
      '7D': today.subtract(const Duration(days: 6)),
      '30D': today.subtract(const Duration(days: 29)),
      'This month': DateTime(today.year, today.month),
      'All time': earliest,
    };
    final active =
        sessions
            .where(includes)
            .where((s) => rows(s['items']).isNotEmpty)
            .toList()
          ..sort((a, b) => b['date'].compareTo(a['date']));
    int done(Json s) => rows(s['items']).where((i) => i['done'] == true).length;
    final items = active.expand((s) => rows(s['items']));
    final complete = items.where((i) => i['done'] == true).length;
    final count = <String, List<String>>{};
    for (final v in visits.where(includes)) {
      (count[v['date']] ??= []).add(v['kind']);
    }
    return Column(
      children: [
        Panel('Date range', [
          Wrap(
            spacing: 6,
            children: [
              for (final p in presets.entries)
                ChoiceChip(
                  label: Text(p.key),
                  selected: p.value == start && end == today,
                  onSelected: (_) => setState(() {
                    start = p.value;
                    end = today;
                  }),
                ),
            ],
          ),
          TextButton(
            onPressed: () async {
              final r = await showDateRangePicker(
                context: c,
                firstDate: DateTime(1900),
                lastDate: DateTime(2200),
                initialDateRange: DateTimeRange(start: start, end: end),
              );
              if (r != null) {
                setState(() {
                  start = r.start;
                  end = r.end;
                });
              }
            },
            child: Text('${dateKey(start)} — ${dateKey(end)}'),
          ),
        ]),
        Panel('Training summary', [
          for (final e in {
            'Current visit streak': widget.me['streak']['current'],
            'Best streak': widget.me['streak']['best'],
            'Completed sessions': active
                .where((s) => done(s) == rows(s['items']).length)
                .length,
            'Completed exercises': '$complete / ${items.length}',
            'Workout days logged': active.where((s) => done(s) > 0).length,
            'Gym visits': visits
                .where(includes)
                .where((v) => v['kind'] == 'gym')
                .length,
            'Personal visits': visits
                .where(includes)
                .where((v) => v['kind'] == 'personal')
                .length,
          }.entries)
            ListTile(
              dense: true,
              title: Text(e.key),
              trailing: Text('${e.value}'),
            ),
        ]),
        Panel('Workout completion', [
          if (items.isNotEmpty)
            Text('${(100 * complete / items.length).round()}% overall'),
          if (active.isEmpty) const Text('No exercises in this date range.'),
          for (final s in active)
            ListTile(
              title: Text(s['date']),
              trailing: Text('${done(s)}/${rows(s['items']).length}'),
              subtitle: LinearProgressIndicator(
                value: done(s) / rows(s['items']).length,
              ),
            ),
        ]),
        Panel('Visit activity', [
          if (count.isNotEmpty)
            SizedBox(
              height: 100,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  for (final date
                      in (count.keys.toList()..sort()).reversed
                          .take(14)
                          .toList()
                          .reversed)
                    Expanded(
                      child: Tooltip(
                        message: '$date · ${count[date]!.length} visits',
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 2),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              for (final kind in ['gym', 'personal'])
                                Container(
                                  height:
                                      80 *
                                      count[date]!
                                          .where((v) => v == kind)
                                          .length /
                                      count.values
                                          .map((v) => v.length)
                                          .reduce((a, b) => a > b ? a : b),
                                  color: kind == 'gym'
                                      ? Colors.deepOrange
                                      : Colors.blue,
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          if (count.isNotEmpty)
            const Text(
              'Gym (orange) · Personal (blue) · Latest 14 visit dates',
            ),
          if (count.isEmpty) const Text('No visits in this date range.'),
          for (final e in (count.keys.toList()..sort((a, b) => b.compareTo(a))))
            ListTile(
              title: Text(e),
              subtitle: Text(
                '${count[e]!.where((s) => s == "gym").length} gym · ${count[e]!.where((s) => s == "personal").length} personal',
              ),
            ),
        ]),
      ],
    );
  }
}
