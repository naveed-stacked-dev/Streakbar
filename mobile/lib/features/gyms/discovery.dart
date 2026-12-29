import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../../core/network/member_api.dart';
import '../../shared/widgets/forms.dart';
import 'maps.dart';

class Discovery extends StatefulWidget {
  final MemberApi api;
  const Discovery(this.api, {super.key});
  @override
  State<Discovery> createState() => _DiscoveryState();
}

class _DiscoveryState extends State<Discovery> {
  String query = '', amenity = '';
  bool map = false;
  Json? selected;
  final mapKey = GlobalKey();
  void focusGym(Json gym) {
    setState(() {
      selected = gym;
      map = true;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final target = mapKey.currentContext;
      if (target != null) Scrollable.ensureVisible(target, alignment: .25);
    });
  }

  LatLng? here;
  final search = TextEditingController();
  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext c) => Remote(widget.api, '/discovery', (
    gyms,
    reload,
  ) {
    final amenities = {
      for (final g in gyms) ...(g['amenities'] as List? ?? []).cast<String>(),
    }.toList()..sort();
    final filtered = gyms
        .where(
          (g) =>
              [
                g['name'],
                g['city'],
                g['locality'],
              ].join(' ').toLowerCase().contains(query.toLowerCase()) &&
              (amenity == '' || (g['amenities'] ?? []).contains(amenity)),
        )
        .toList();
    double distance(Json g) {
      final p = gymPoint(g);
      return here == null || p == null
          ? double.infinity
          : Geolocator.distanceBetween(
                  here!.latitude,
                  here!.longitude,
                  p.latitude,
                  p.longitude,
                ) /
                1000;
    }

    if (here != null) {
      filtered.sort((a, b) => distance(a).compareTo(distance(b)));
    }
    void open(Json g) =>
        c.push('/discover-gyms/${Uri.encodeComponent(g['_id'])}');
    final preview = filtered.contains(selected) ? selected : null;
    return Panel('Find a gym', [
      TextField(
        controller: search,
        decoration: const InputDecoration(labelText: 'Name, city or locality'),
        onChanged: (v) => setState(() => query = v),
      ),
      DropdownButton<String>(
        isExpanded: true,
        value: amenity,
        items: [
          for (final a in ['', ...amenities])
            DropdownMenuItem(
              value: a,
              child: Text(a.isEmpty ? 'All amenities' : a),
            ),
        ],
        onChanged: (v) => setState(() => amenity = v!),
      ),
      if (query.isNotEmpty || amenity.isNotEmpty)
        TextButton(
          onPressed: () => setState(() {
            search.clear();
            query = amenity = '';
          }),
          child: const Text('Reset filters'),
        ),
      SegmentedButton<bool>(
        segments: const [
          ButtonSegment(value: false, label: Text('List')),
          ButtonSegment(value: true, label: Text('Map')),
        ],
        selected: {map},
        onSelectionChanged: (s) => setState(() => map = s.first),
      ),
      if (map)
        KeyedSubtree(
          key: mapKey,
          child: ClubMap(
            widget.api,
            [?preview, ...filtered.where((g) => g != preview)],
            key: ValueKey(preview?['_id'] ?? 'all'),
            open: focusGym,
            onLocation: (p) => setState(() => here = p),
          ),
        ),
      if (map && filtered.every((g) => gymPoint(g) == null))
        const Text('No saved locations for these results.'),
      if (map && preview != null)
        FilledButton(
          onPressed: () => open(preview),
          child: Text("View ${preview['name']}"),
        ),
      if (!map)
        TextButton(
          onPressed: () async {
            try {
              final p = await locate(widget.api);
              if (mounted) {
                setState(() => here = LatLng(p.latitude, p.longitude));
              }
            } catch (e) {
              if (c.mounted) feedback(c, e);
            }
          },
          child: const Text('Sort by distance'),
        ),
      if (filtered.isEmpty) const Text('No gyms match your filters.'),
      for (final g in filtered)
        ListTile(
          title: Text(g['name']),
          subtitle: Text(
            [
              g['locality'],
              g['city'],
              if (distance(g).isFinite) '${distance(g).toStringAsFixed(1)} km',
            ].where((x) => x != null && x != '').join(' · '),
          ),
          trailing: gymPoint(g) == null
              ? const Icon(Icons.chevron_right)
              : IconButton(
                  tooltip: 'Show on map',
                  icon: const Icon(Icons.location_on_outlined),
                  onPressed: () => focusGym(g),
                ),
          onTap: () => open(g),
        ),
    ]);
  });
}

class GymProfile extends StatefulWidget {
  final MemberApi api;
  final String id;
  const GymProfile(this.api, this.id, {super.key});
  @override
  State<GymProfile> createState() => _GymState();
}

class _GymState extends State<GymProfile> {
  late Future<dynamic> future = load();
  Future<dynamic> load() =>
      widget.api.request('/gym-profile/${Uri.encodeComponent(widget.id)}');
  @override
  Widget build(BuildContext c) => FutureBuilder(
    future: future,
    builder: (c, s) {
      if (s.hasError) {
        return Panel('Gym profile', [
          Text(s.error.toString()),
          TextButton(
            onPressed: () => setState(() {
              future = load();
            }),
            child: const Text('Retry'),
          ),
        ]);
      }
      if (!s.hasData) return const CircularProgressIndicator();
      final g = s.data as Json;
      String imageUrl(String src) =>
          Uri.parse(widget.api.http.options.baseUrl).resolve(src).toString();
      final photos = <String>{
        if (g['bannerUrl'] != null && g['bannerUrl'] != '') g['bannerUrl'],
        if (g['logoUrl'] != null && g['logoUrl'] != '') g['logoUrl'],
        ...(g['photos'] as List? ?? []).cast<String>(),
        ...(g['ambiencePhotos'] as List? ?? []).cast<String>(),
      };
      return Panel(g['name'], [
        for (final k in [
          'bio',
          'address',
          'locality',
          'city',
          'hours',
          'contact',
        ])
          if ((g[k] ?? '') != '')
            ListTile(dense: true, title: Text(g[k]), subtitle: Text(k)),
        for (final k in ['amenities', 'plans'])
          if ((g[k] ?? []).isNotEmpty) Text('$k · ${g[k].join(" · ")}'),
        if (gymPoint(g) != null) ClubMap(widget.api, [g]),
        for (final p in photos)
          InkWell(
            onTap: () => showDialog(
              context: c,
              builder: (c) => Dialog(
                child: InteractiveViewer(child: Image.network(imageUrl(p))),
              ),
            ),
            child: Image.network(
              imageUrl(p),
              height: 170,
              fit: BoxFit.cover,
              errorBuilder: (_, e, s) => const Text('Photo unavailable.'),
            ),
          ),
      ]);
    },
  );
}
