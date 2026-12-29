import 'package:flutter/material.dart';
import '../../core/network/member_api.dart';
import '../../shared/widgets/forms.dart';

const macros = ['kcal', 'protein', 'carbs', 'fat'];
const days = ['Every day', ...weekdays];
String totals(List<Json> meals) => [
  for (final k in macros)
    if (meals.any((m) => m[k] is num))
      '${meals.fold<num>(0, (sum, m) => sum + (m[k] as num? ?? 0)).toStringAsFixed(1)} ${k == "kcal" ? k : "g $k"}',
].join(' · ');

class MacroSummary extends StatelessWidget {
  final List<Json> meals;
  const MacroSummary(this.meals, {super.key});
  @override
  Widget build(BuildContext context) {
    final energy = [
      for (final k in ['protein', 'carbs', 'fat'])
        meals.fold<num>(0, (n, m) => n + (m[k] as num? ?? 0)) *
            (k == 'fat' ? 9 : 4),
    ];
    final sum = energy.fold<num>(0, (n, e) => n + e);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(totals(meals)),
        if (meals.any((m) => macros.any((k) => m[k] == null)))
          const Text('Includes unknown nutrition'),
        if (sum > 0) ...[
          Row(
            children: [
              for (final (i, value) in energy.indexed)
                if (value > 0)
                  Expanded(
                    flex: (value * 1000).ceil(),
                    child: Container(
                      height: 6,
                      color: [Colors.blue, Colors.brown, Colors.orange][i],
                    ),
                  ),
            ],
          ),
          Text(
            [
              for (final (i, value) in energy.indexed)
                '${macros[i + 1]} ${(100 * value / sum).round()}%',
            ].join(' · '),
          ),
        ],
      ],
    );
  }
}

class DietPlans extends StatefulWidget {
  final MemberApi api;
  final Json me;
  final bool today;
  const DietPlans(this.api, this.me, {this.today = false, super.key});
  @override
  State<DietPlans> createState() => _DietState();
}

class _DietState extends State<DietPlans> {
  bool personal = true, working = false;
  late Future<List<dynamic>> data = load();
  Future<List<dynamic>> load() => Future.wait([
    widget.api.request('/templates/personal'),
    widget.api.request('/templates/mine'),
  ]);
  void refresh() => setState(() {
    data = load();
  });
  Future<void> edit([Json? p]) async {
    final result = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => _Editor(widget.api, p)),
    );
    if (result == true && mounted) refresh();
  }

  @override
  Widget build(BuildContext c) => FutureBuilder(
    future: data,
    builder: (c, s) {
      if (s.hasError) {
        return Panel('Diet plans', [
          Text(s.error.toString()),
          TextButton(onPressed: refresh, child: const Text('Retry')),
        ]);
      }
      if (!s.hasData) return const Center(child: CircularProgressIndicator());
      final own = rows(s.data![0]),
          assigned = rows(
            s.data![1],
          ).where((p) => p['content']['kind'] == 'diet');
      final legacy = rows(widget.me['diets']);
      final day = weekdays[DateTime.parse(widget.me['day']).weekday % 7];
      final activeLegacy = legacy
          .where((d) => d['effective'].compareTo(widget.me['day']) <= 0)
          .firstOrNull;
      final plans = widget.today
          ? [...assigned, ...own]
          : personal
          ? own
          : assigned;
      return Panel(widget.today ? 'Today’s nutrition' : 'Diet plans', [
        if (!widget.today) ...[
          SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: true, label: Text('Personal')),
              ButtonSegment(value: false, label: Text('Assigned')),
            ],
            selected: {personal},
            onSelectionChanged: (s) => setState(() => personal = s.first),
          ),
          if (personal)
            OutlinedButton(
              onPressed: () => edit(),
              child: const Text('Create meal plan'),
            ),
        ],
        if (plans.isEmpty && (personal || legacy.isEmpty))
          const Text('No meal plans available.'),
        for (final p in plans)
          Builder(
            builder: (c) {
              final plan = p['content'];
              final meals = rows(plan['meals'])
                  .where(
                    (m) =>
                        !widget.today ||
                        [null, 'Every day', day].contains(m['day']),
                  )
                  .toList();
              if (widget.today && meals.isEmpty) return const SizedBox.shrink();
              return ExpansionTile(
                initiallyExpanded: widget.today,
                title: Text(plan['name']),
                subtitle: Text(
                  [
                    p['gymName'],
                    plan['dietType'],
                    plan['goal'],
                    if (!widget.today)
                      "${meals.map((m) => (m['day'], m['name'])).toSet().length} meals",
                    if (!widget.today)
                      totals(
                        meals
                            .where(
                              (m) =>
                                  [null, 'Every day', day].contains(m['day']),
                            )
                            .toList(),
                      ),
                  ].whereType<String>().where((v) => v.isNotEmpty).join(' · '),
                ),
                children: [
                  for (final k in ['preferences', 'targets', 'notes'])
                    if ((plan[k] ?? '') != '') Text(plan[k]),
                  if (plan['dailyTargets'] != null)
                    Text('Daily targets · ${totals([plan['dailyTargets']])}'),
                  for (final d in (widget.today ? [day] : days))
                    Builder(
                      builder: (c) {
                        final subset = meals
                            .where(
                              (m) =>
                                  widget.today ||
                                  (m['day'] ?? 'Every day') == d,
                            )
                            .toList();
                        if (subset.isEmpty) return const SizedBox.shrink();
                        return Column(
                          children: [
                            Text(d),
                            MacroSummary(subset),
                            for (final m in subset)
                              ListTile(
                                title: Text(
                                  '${m['name']} · ${m['food'] ?? ''}',
                                ),
                                subtitle: Text(
                                  [
                                        "${m['portion']}",
                                        totals([m]),
                                        m['instructions'],
                                      ]
                                      .where((s) => s != null && s != '')
                                      .join('\n'),
                                ),
                              ),
                          ],
                        );
                      },
                    ),
                  if (personal && !widget.today)
                    Wrap(
                      children: [
                        TextButton(
                          onPressed: () => edit(p),
                          child: const Text('Edit'),
                        ),
                        TextButton(
                          onPressed: working
                              ? null
                              : () async {
                                  if (!await confirm(
                                        c,
                                        'Delete this diet plan?',
                                      ) ||
                                      !mounted) {
                                    return;
                                  }
                                  setState(() => working = true);
                                  try {
                                    await widget.api.request(
                                      '/templates/personal/${p['_id']}',
                                      'DELETE',
                                    );
                                    if (mounted) refresh();
                                  } catch (e) {
                                    if (c.mounted) feedback(c, e);
                                  } finally {
                                    if (mounted) {
                                      setState(() => working = false);
                                    }
                                  }
                                },
                          child: const Text('Delete'),
                        ),
                      ],
                    ),
                ],
              );
            },
          ),
        if (!personal || widget.today)
          for (final d in (widget.today ? [?activeLegacy] : legacy))
            ExpansionTile(
              title: Text(
                "${d == activeLegacy
                    ? 'Current plan'
                    : d['effective'].compareTo(widget.me['day']) > 0
                    ? 'Upcoming'
                    : 'Plan history'} · ${d['effective']}",
              ),
              subtitle: Text(
                rows(widget.me['links'])
                        .where((l) => l['gym'] == d['gym'])
                        .firstOrNull?['gymName'] ??
                    '',
              ),
              children: [
                for (final m in rows(d['meals']))
                  ListTile(
                    title: Text(m['name']),
                    subtitle: Text(m['portion']),
                  ),
                Text(d['notes'] ?? ''),
              ],
            ),
      ]);
    },
  );
}

class _Editor extends StatefulWidget {
  final MemberApi api;
  final Json? plan;
  const _Editor(this.api, this.plan);
  @override
  State<_Editor> createState() => _EditorState();
}

class _EditorState extends State<_Editor> {
  late Json info = {...?widget.plan?['content']};
  late List<Json> meals = [...rows(info['meals'])];
  bool busy = false;
  String day = 'Every day';
  Future<void> details() async {
    final fields = [
      for (final k in [
        'name',
        'goal',
        'dietType',
        'preferences',
        'targets',
        'notes',
      ])
        Entry(
          k,
          {'name': 'Plan name', 'dietType': 'Diet type'}[k] ?? k,
          initial: info[k],
          required: k == 'name',
        ),
      for (final k in macros)
        Entry(
          k,
          'Daily target · $k',
          numeric: true,
          required: false,
          initial: info['dailyTargets']?[k],
        ),
    ];
    final result = await inputForm(context, 'Plan details', fields);
    if (result != null) {
      setState(() {
        final targets = {
          for (final k in macros)
            if (result[k] is num) k: result[k],
        };
        result.removeWhere((k, v) => macros.contains(k));
        info = {...info, ...result, 'dailyTargets': targets};
      });
    }
  }

  Future<Json?> food() async {
    final q = await inputForm(context, 'Search food database', const [
      Entry('q', 'Food name'),
    ], action: 'Search');
    if (q == null || !mounted) return null;
    return Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (c) => Scaffold(
          appBar: AppBar(title: const Text('Choose food')),
          body: SafeArea(
            child: ListView(
              children: [
                Remote(
                  widget.api,
                  '/templates/nutrition?q=${Uri.encodeQueryComponent(q['q'])}',
                  (foods, _) => Column(
                    children: [
                      if (foods.isEmpty)
                        const Text('No food matches. Try another search.'),
                      for (final f in foods)
                        ListTile(
                          title: Text(f['name']),
                          subtitle: Text(totals([f['reference']])),
                          onTap: () => Navigator.pop(c, f),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> meal([int? index, String? mealName]) async {
    final old = index == null ? <String, dynamic>{} : meals[index];
    final base = await inputForm(context, 'Meal and portion', [
      Entry('name', 'Meal', initial: old['name'] ?? mealName ?? 'Breakfast'),
      Entry('day', 'Day', initial: old['day'] ?? day, choices: days),
      Entry(
        'mode',
        'Nutrition',
        initial: old['mode'] ?? 'unknown',
        choices: const ['estimated', 'manual', 'unknown'],
      ),
      Entry(
        'quantity',
        'Quantity',
        numeric: true,
        initial: old['quantity'] ?? 1,
      ),
      Entry(
        'unit',
        'Unit',
        initial: old['unit'] ?? 'g',
        choices: const [
          'g',
          'kg',
          'ml',
          'L',
          'cup',
          'tbsp',
          'tsp',
          'serving',
          'piece',
        ],
      ),
      Entry(
        'instructions',
        'Instructions',
        required: false,
        initial: old['instructions'],
      ),
    ], action: 'Continue');
    if (base == null || !mounted) return;
    if (base['quantity'] <= 0) {
      feedback(context, 'Quantity must be positive.');
      return;
    }
    base['portion'] = "${base['quantity']} ${base['unit']}";
    if (base['mode'] == 'estimated') {
      Json? f;
      if (old['reference'] != null &&
          old['food'] != null &&
          await confirm(
            context,
            'Keep ${old['food']} as the reference food?',
          )) {
        f = {
          'id': old['foodId'],
          'name': old['food'],
          'reference': old['reference'],
          'portions': old['portions'],
        };
      } else {
        if (!mounted) return;
        f = await food();
      }
      if (f == null || !mounted) return;
      base.addAll({
        'food': f['name'],
        if (f['id'] != null) 'foodId': f['id'],
        'reference': f['reference'],
        if (f['portions'] != null) 'portions': f['portions'],
        'estimated': true,
      });
      final other = !['g', 'kg'].contains(base['unit']);
      final options = await inputForm(context, 'Nutrition reference', [
        if (other)
          Entry(
            'grams',
            'Grams per unit',
            numeric: true,
            initial: f['portions']?[base['unit']] ?? old['gramsPerUnit'],
          ),
        for (final k in macros)
          Entry(
            k,
            '$k per 100 g (optional override)',
            numeric: true,
            required: false,
            initial: old['foodId'] == f['id']
                ? (old['customReference']?[k])
                : null,
          ),
      ], action: 'Apply portion');
      if (options == null) return;
      final weight = other
          ? options['grams']
          : base['unit'] == 'kg'
          ? 1000
          : 1;
      final custom = {
        for (final k in macros)
          if (options[k] is num) k: options[k],
      };
      base.addAll({
        if (other) 'gramsPerUnit': weight,
        'customReference': custom,
        for (final k in macros)
          k:
              ((custom[k] ?? f['reference'][k]) *
                      base['quantity'] *
                      weight /
                      10)
                  .round() /
              10,
      });
    } else {
      final values = await inputForm(context, 'Food details', [
        Entry('food', 'Food', initial: old['food']),
        if (base['mode'] == 'manual')
          for (final k in macros)
            Entry(k, '$k for this portion', initial: old[k], numeric: true),
      ]);
      if (values == null) return;
      base.addAll(values);
    }
    if (mounted) {
      setState(() {
        if (index == null) {
          meals.add(base);
        } else {
          meals[index] = base;
        }
        day = base['day'];
      });
    }
  }

  Future<void> save() async {
    if ((info['name'] ?? '').isEmpty) {
      await details();
      if (!mounted || (info['name'] ?? '').isEmpty) return;
    }
    if (meals.isEmpty) {
      feedback(context, 'Add at least one meal.');
      return;
    }
    setState(() => busy = true);
    try {
      final id = widget.plan?['_id'];
      await widget.api.request(
        '/templates/personal${id == null ? '' : '/$id'}',
        id == null ? 'POST' : 'PUT',
        {...info, 'notes': info['notes'] ?? '', 'meals': meals},
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) feedback(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext c) {
    final chosen = meals.indexed
        .where((r) => (r.$2['day'] ?? 'Every day') == day)
        .toList();
    return Scaffold(
      appBar: AppBar(title: Text(info['name'] ?? 'Create diet plan')),
      body: SafeArea(
        child: AbsorbPointer(
          absorbing: busy,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (busy) const LinearProgressIndicator(),
              OutlinedButton(
                onPressed: details,
                child: const Text('Edit plan details and targets'),
              ),
              Wrap(
                spacing: 4,
                children: [
                  for (final d in days)
                    ChoiceChip(
                      label: Text(d == 'Every day' ? d : d.substring(0, 3)),
                      selected: day == d,
                      onSelected: (_) => setState(() => day = d),
                    ),
                ],
              ),
              MacroSummary([
                for (final m in meals)
                  if ([day, 'Every day'].contains(m['day'] ?? 'Every day')) m,
              ]),
              if (info['dailyTargets'] != null)
                Text("Daily targets · ${totals([info['dailyTargets']])}"),
              for (final name
                  in chosen.map((row) => row.$2['name'] as String).toSet())
                Panel(name, [
                  for (final (index, m) in chosen.where(
                    (row) => row.$2['name'] == name,
                  ))
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(m['food'] ?? m['name']),
                      subtitle: Text(
                        [
                              m['portion'],
                              m['mode'],
                              totals([m]),
                            ]
                            .whereType<String>()
                            .where((v) => v.isNotEmpty)
                            .join(' · '),
                      ),
                      onTap: () => meal(index),
                      trailing: IconButton(
                        tooltip: 'Remove food',
                        onPressed: () => setState(() => meals.removeAt(index)),
                        icon: const Icon(Icons.delete_outline),
                      ),
                    ),
                  TextButton(
                    onPressed: () => meal(null, name),
                    child: const Text('Add food'),
                  ),
                  TextButton(
                    onPressed: () async {
                      if (await confirm(c, 'Remove $name and its foods?') &&
                          mounted) {
                        setState(
                          () => meals.removeWhere(
                            (m) =>
                                m['name'] == name &&
                                (m['day'] ?? 'Every day') == day,
                          ),
                        );
                      }
                    },
                    child: const Text('Delete meal'),
                  ),
                ]),
              OutlinedButton(onPressed: meal, child: const Text('Add meal')),
              if (chosen.isNotEmpty)
                TextButton(
                  onPressed: () async {
                    final d = await inputForm(c, 'Copy meals', [
                      Entry(
                        'day',
                        'Destination weekday',
                        choices: weekdays.where((x) => x != day).toList(),
                      ),
                    ], action: 'Replace destination meals');
                    if (d != null && mounted) {
                      setState(() {
                        meals.removeWhere((m) => m['day'] == d['day']);
                        meals.addAll(
                          chosen.map((r) => {...r.$2, 'day': d['day']}),
                        );
                      });
                    }
                  },
                  child: const Text('Copy meals to another day'),
                ),
              FilledButton(
                onPressed: save,
                child: const Text('Save diet plan'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
