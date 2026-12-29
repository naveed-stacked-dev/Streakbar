import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import '../../core/network/member_api.dart';
import '../../shared/widgets/forms.dart';
import '../activity/activity.dart';
import '../attendance/attendance.dart';
import '../gyms/discovery.dart';
import '../nutrition/diet_plans.dart';
import '../workouts/workouts.dart';
import '../workouts/muscle_map.dart';

String memberHeight(Json user) {
  final cm = user['heightCm'] as num?;
  if (cm == null) return 'Add height';
  if (user['heightUnit'] != 'ft') return '$cm cm';
  final tenths = (cm / 2.54 * 10).round();
  return '${tenths ~/ 120} ft ${tenths % 120 / 10} in';
}

const sections = {
  'today': 'Today',
  'visit-calendar': 'Visit calendar',
  'muscle-map': 'Muscle Map',
  'workouts': 'Workouts',
  'analytics': 'My Analytics',
  'my-gym': 'My gym',
  'discover-gyms': 'Discover gyms',
  'diet-plans': 'Diet plans',
  'personal-qr': 'Personal QR',
  'account': 'Account',
  'check-in': 'Check in',
  'notifications': 'Notifications',
};

class Workspace extends StatefulWidget {
  final MemberApi api;
  final String section;
  final String? gym;
  const Workspace(this.api, this.section, {this.gym, super.key});
  @override
  State<Workspace> createState() => _WorkspaceState();
}

class _WorkspaceState extends State<Workspace> {
  int refreshIndex = 0;
  bool busy = false;
  Future<bool> mutate(String path, String method, Json? data) async {
    if (busy) return false;
    setState(() => busy = true);
    bool saved = false;
    try {
      await widget.api.request(path, method, data);
      saved = true;
      await widget.api.reload();
      if (mounted) feedback(context, 'Saved.');
      return true;
    } catch (e) {
      if (mounted) {
        feedback(
          context,
          saved ? 'Saved. Pull to refresh the latest data.' : e,
        );
      }
      return saved;
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> copy(String id) async {
    await Clipboard.setData(ClipboardData(text: id));
    if (mounted) feedback(context, 'User ID copied.');
  }

  Widget membership(Json me) => Column(
    children: [
      Panel('Member ID', [
        SelectableText(me['user']['userId']),
        TextButton(
          onPressed: () => copy(me['user']['userId']),
          child: const Text('Copy ID for reception'),
        ),
      ]),
      if (rows(me['links']).isEmpty)
        const Panel('My gym', [
          Text(
            'Give your global user ID to reception to request a membership.',
          ),
        ]),
      for (final l in rows(me['links']))
        Panel(l['gymName'], [
          Text(l['gymMemberId'] ?? ''),
          TextButton(
            onPressed: () => context.push('/discover-gyms/${l['gym']}'),
            child: const Text('View gym profile'),
          ),
          for (final p in rows(l['periods']))
            ListTile(
              title: Text('${p['plan']} · ${p['status']}'),
              subtitle: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${p['start']} — ${p['end']}'),
                  if (p['status'] == 'active')
                    Text('${p['daysRemaining']} days remaining'),
                  if (p['state'] == 'pending')
                    Wrap(
                      children: [
                        for (final s in ['accepted', 'declined'])
                          TextButton(
                            onPressed: () => mutate(
                              '/requests/${p['id']}',
                              'POST',
                              {'state': s},
                            ),
                            child: Text(s == 'accepted' ? 'Accept' : 'Decline'),
                          ),
                      ],
                    ),
                ],
              ),
            ),
        ]),
    ],
  );
  Future<void> editProfile(Json u) async {
    final d = await inputForm(context, 'Edit member profile', [
      for (final k in ['name', 'phone', 'city', 'zone'])
        Entry(
          k,
          {
            'name': 'Full name',
            'phone': 'Phone',
            'city': 'City',
            'zone': 'Time zone',
          }[k]!,
          initial: u[k],
          required: k != 'phone',
        ),
      Entry(
        'gender',
        'Gender',
        choices: const ['', 'Male', 'Female', 'Non-binary', 'Other'],
        initial: u['gender'],
      ),
      Entry(
        'weightKg',
        'Weight (kg)',
        numeric: true,
        required: false,
        initial: u['weightKg'],
      ),
      Entry(
        'heightUnit',
        'Height unit',
        choices: const ['cm', 'ft'],
        initial: u['heightUnit'],
      ),
    ], action: 'Continue');
    if (d == null || !mounted) return;
    final imperial = d['heightUnit'] == 'ft';
    final cm = u['heightCm'] as num?;
    final tenths = cm == null ? null : (cm / 2.54 * 10).round();
    final height = await inputForm(
      context,
      'Height',
      imperial
          ? [
              Entry(
                'feet',
                'Feet',
                numeric: true,
                required: false,
                initial: tenths == null ? null : tenths ~/ 120,
              ),
              Entry(
                'inches',
                'Inches',
                numeric: true,
                required: false,
                initial: tenths == null ? null : (tenths % 120) / 10,
              ),
            ]
          : [
              Entry(
                'cm',
                'Centimetres',
                numeric: true,
                required: false,
                initial: cm,
              ),
            ],
    );
    if (height == null) return;
    if (imperial &&
        ((height['inches'] as dynamic) == '' ? 0 : height['inches']) >= 12) {
      if (mounted) feedback(context, 'Enter fewer than 12 inches.');
      return;
    }
    d['heightCm'] = imperial
        ? (height.values.every((x) => x == '')
              ? ''
              : ((height['feet'] is num ? height['feet'] : 0) * 12 +
                        (height['inches'] is num ? height['inches'] : 0)) *
                    2.54)
        : height['cm'];
    if (imperial &&
        tenths != null &&
        height['feet'] == tenths ~/ 120 &&
        height['inches'] == (tenths % 120) / 10) {
      d['heightCm'] = cm;
    }
    await mutate('/account', 'PUT', d);
  }

  Widget account(Json u) => Panel(u['name'], [
    Text(u['email']),
    ListTile(
      title: const Text('User ID'),
      subtitle: SelectableText(u['userId']),
      trailing: IconButton(
        onPressed: () => copy(u['userId']),
        tooltip: 'Copy ID',
        icon: const Icon(Icons.copy),
      ),
    ),
    for (final k in ['phone', 'city', 'zone', 'gender', 'heightCm', 'weightKg'])
      if (u[k] != null && u[k] != '')
        ListTile(
          dense: true,
          title: Text(
            {
                  'heightCm': 'Height',
                  'weightKg': 'Weight (kg)',
                  'zone': 'Time zone',
                }[k] ??
                k,
          ),
          subtitle: Text(k == 'heightCm' ? memberHeight(u) : '${u[k]}'),
        ),
    OutlinedButton(
      onPressed: () => editProfile(u),
      child: const Text('Edit profile'),
    ),
    TextButton(
      onPressed: () async {
        if (busy) return;
        setState(() => busy = true);
        try {
          await widget.api.logout();
        } catch (e) {
          if (mounted) feedback(context, e);
        } finally {
          if (mounted) setState(() => busy = false);
        }
      },
      child: const Text('Sign out'),
    ),
  ]);
  Widget content(Json me) {
    final api = widget.api;
    switch (widget.section) {
      case 'today':
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: const Color(0xff2c201a),
                borderRadius: BorderRadius.circular(18),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    me['day'],
                    style: const TextStyle(color: Colors.white70),
                  ),
                  Text(
                    me['user']['name'],
                    style: const TextStyle(
                      fontSize: 28,
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    '${me['streak']['current']} day streak · Best ${me['streak']['best']}',
                    style: const TextStyle(color: Colors.white),
                  ),
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: () => context.push('/check-in'),
                    icon: const Icon(Icons.qr_code_scanner),
                    label: const Text('Check in'),
                  ),
                ],
              ),
            ),
            Panel('Body profile', [
              Text(
                [
                  if (me['user']['heightCm'] != null) memberHeight(me['user']),
                  if (me['user']['weightKg'] != null)
                    "${me['user']['weightKg']} kg",
                  if ((me['user']['gender'] ?? '') != '') me['user']['gender'],
                ].join(' ? '),
              ),
              TextButton(
                onPressed: () => context.push('/account'),
                child: const Text('Edit body profile'),
              ),
            ]),
            TodayList(me, mutate),
            Wrap(
              spacing: 8,
              children: [
                for (final k in [
                  'muscle-map',
                  'workouts',
                  'visit-calendar',
                  'my-gym',
                  'account',
                ])
                  ActionChip(
                    label: Text(sections[k]!),
                    onPressed: () => context.push('/$k'),
                  ),
              ],
            ),
            ExpansionTile(
              title: const Text('Attendance calendar'),
              children: [VisitCalendar(me, mutate)],
            ),
            DietPlans(api, me, today: true),
            TextButton(
              onPressed: () => context.push('/diet-plans'),
              child: const Text('View diet plans'),
            ),
            Remote(
              api,
              '/discovery',
              (gyms, _) => Panel('Gyms near you', [
                for (final g
                    in gyms
                        .where(
                          (g) =>
                              g['city']?.toLowerCase() ==
                              me['user']['city']?.toLowerCase(),
                        )
                        .take(3))
                  ListTile(
                    title: Text(g['name']),
                    onTap: () => context.push('/discover-gyms/${g['_id']}'),
                  ),
                TextButton(
                  onPressed: () => context.push('/discover-gyms'),
                  child: const Text('Discover gyms'),
                ),
              ]),
            ),
          ],
        );
      case 'muscle-map':
        return MuscleMap(initialFemale: me['user']['gender'] == 'Female');
      case 'workouts':
        return Workouts(api, me, mutate);
      case 'visit-calendar':
        return VisitCalendar(me, mutate);
      case 'analytics':
        return Analytics(me);
      case 'my-gym':
        return membership(me);
      case 'discover-gyms':
        return widget.gym == null
            ? Discovery(api)
            : GymProfile(api, widget.gym!);
      case 'diet-plans':
        return DietPlans(api, me);
      case 'personal-qr':
        return Passes(api, me, mutate);
      case 'check-in':
        return CheckIn(api);
      case 'notifications':
        return _Inbox(api);
      default:
        return account(me['user']);
    }
  }

  @override
  Widget build(BuildContext c) => ListenableBuilder(
    listenable: widget.api,
    builder: (c, _) {
      final me = widget.api.me;
      if (me == null) return const SizedBox();
      return Scaffold(
        appBar: AppBar(
          title: Text(
            widget.gym != null ? 'Gym profile' : sections[widget.section]!,
          ),
          actions: [
            IconButton(
              onPressed: () => c.push('/notifications'),
              tooltip: 'Notifications',
              icon: _NotificationIcon(widget.api),
            ),
            Builder(
              builder: (c) => IconButton(
                tooltip: 'Member menu',
                onPressed: () => Scaffold.of(c).openEndDrawer(),
                icon: const Icon(Icons.menu),
              ),
            ),
          ],
        ),
        endDrawer: Drawer(
          child: SafeArea(
            child: ListView(
              children: [
                ListTile(
                  title: Text(
                    'StreakBar',
                    style: Theme.of(c).textTheme.headlineMedium,
                  ),
                  subtitle: Text(me['user']['email']),
                ),
                for (final e in sections.entries)
                  ListTile(
                    selected: e.key == widget.section,
                    title: Text(e.value),
                    onTap: () {
                      Navigator.pop(c);
                      if (widget.section != e.key) c.push('/${e.key}');
                    },
                  ),
              ],
            ),
          ),
        ),
        body: SafeArea(
          child: Column(
            children: [
              if (busy) const LinearProgressIndicator(),
              Expanded(
                child: RefreshIndicator(
                  onRefresh: () async {
                    setState(() => refreshIndex++);
                    try {
                      await widget.api.reload();
                    } catch (e) {
                      if (c.mounted) feedback(c, e);
                    }
                  },
                  child: AbsorbPointer(
                    absorbing: busy,
                    child: ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.all(14),
                      children: [
                        KeyedSubtree(
                          key: ValueKey(refreshIndex),
                          child: content(me),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    },
  );
}

class _Inbox extends StatefulWidget {
  final MemberApi api;
  const _Inbox(this.api);
  @override
  State<_Inbox> createState() => _InboxState();
}

class _InboxState extends State<_Inbox> {
  bool unread = false, busy = false;
  late Future<dynamic> data = load();
  Timer? timer;
  Future<dynamic> load() => widget.api.request('/notifications');
  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (!busy) {
        setState(() {
          data = load();
        });
      }
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  Future<void> mark(String id, [String? destination]) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await widget.api.request('/notifications/$id', 'PUT');
      if (!mounted) return;
      setState(() {
        data = load();
      });
      final route = sections.entries
          .where((e) => e.value == destination)
          .firstOrNull;
      if (route != null) context.push('/${route.key}');
    } catch (e) {
      if (mounted) feedback(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext c) => Panel('Inbox', [
    SwitchListTile(
      title: const Text('Unread only'),
      value: unread,
      onChanged: (v) => setState(() => unread = v),
    ),
    TextButton(
      onPressed: busy ? null : () => mark('all'),
      child: const Text('Mark all as read'),
    ),
    FutureBuilder(
      future: data,
      builder: (c, s) {
        if (s.hasError) {
          return TextButton(
            onPressed: () => setState(() {
              data = load();
            }),
            child: Text('${s.error} · Retry'),
          );
        }
        if (!s.hasData) return const LinearProgressIndicator();
        final ns = rows(s.data).where((n) => !unread || n['read'] == null);
        return Column(
          children: [
            if (ns.isEmpty) const Text('No notifications.'),
            for (final n in ns)
              ListTile(
                leading: Icon(
                  n['read'] == null
                      ? Icons.mark_email_unread
                      : Icons.drafts_outlined,
                ),
                title: Text(n['title']),
                subtitle: Text('${n['message']}\n${n['createdAt']}'),
                onTap: () => mark(n['_id'], n['destination']),
                trailing: n['read'] == null
                    ? IconButton(
                        tooltip: 'Mark read',
                        icon: const Icon(Icons.done),
                        onPressed: () => mark(n['_id']),
                      )
                    : null,
              ),
          ],
        );
      },
    ),
  ]);
}

class _NotificationIcon extends StatefulWidget {
  final MemberApi api;
  const _NotificationIcon(this.api);
  @override
  State<_NotificationIcon> createState() => _NotificationIconState();
}

class _NotificationIconState extends State<_NotificationIcon> {
  int count = 0;
  late final Timer timer;
  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 30), (_) => refresh());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (ModalRoute.isCurrentOf(context) == true) refresh();
  }

  Future<void> refresh() async {
    if (ModalRoute.isCurrentOf(context) != true) return;
    try {
      final data = rows(await widget.api.request('/notifications'));
      if (mounted) {
        setState(() => count = data.where((n) => n['read'] == null).length);
      }
    } on ApiError {
      // The inbox provides the full error and retry action.
    }
  }

  @override
  void dispose() {
    timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Badge.count(
    count: count,
    isLabelVisible: count > 0,
    child: const Icon(Icons.notifications_outlined),
  );
}
