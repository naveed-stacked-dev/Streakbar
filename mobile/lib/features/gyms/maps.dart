import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'package:uuid/uuid.dart';
import '../../core/network/member_api.dart';
import '../../shared/widgets/forms.dart';

Future<Position> locate(MemberApi api) async {
  var permission = await Geolocator.checkPermission();
  if (permission == LocationPermission.denied) {
    permission = await Geolocator.requestPermission();
  }
  final granted = [
    LocationPermission.always,
    LocationPermission.whileInUse,
  ].contains(permission);
  final device =
      await api.storage.read(key: 'member.installation') ?? const Uuid().v4();
  await api.storage.write(key: 'member.installation', value: device);
  try {
    await api.request('/account/location-permission', 'PUT', {
      'browserId': device,
      'choice': granted ? 'granted' : 'denied',
    });
  } on ApiError {
    // The next location request retries syncing this device preference.
  }
  if (!granted) {
    throw ApiError('Allow location access in device settings and retry.');
  }
  return Geolocator.getCurrentPosition(
    locationSettings: const LocationSettings(
      accuracy: LocationAccuracy.high,
      timeLimit: Duration(seconds: 25),
    ),
  );
}

LatLng? gymPoint(Json gym) {
  final p = gym['pin'];
  return p?['latitude'] is num && p?['longitude'] is num
      ? LatLng(p['latitude'].toDouble(), p['longitude'].toDouble())
      : null;
}

class ClubMap extends StatefulWidget {
  final MemberApi api;
  final List<Json> gyms;
  final void Function(Json)? open;
  final ValueChanged<LatLng>? onPin;
  final ValueChanged<LatLng>? onLocation;
  const ClubMap(
    this.api,
    this.gyms, {
    this.open,
    this.onPin,
    this.onLocation,
    super.key,
  });
  @override
  State<ClubMap> createState() => _ClubMapState();
}

class _ClubMapState extends State<ClubMap> {
  final controller = MapController();
  LatLng? pin, current;
  bool busy = false;
  String error = '';
  int tileAttempt = 0;
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  void setPin(LatLng p) {
    setState(() => pin = p);
    widget.onPin?.call(p);
  }

  Future<void> location() async {
    setState(() {
      busy = true;
      error = '';
    });
    try {
      final fix = await locate(widget.api);
      if (!mounted) return;
      final p = LatLng(fix.latitude, fix.longitude);
      setState(() => current = p);
      if (widget.onPin != null) setPin(p);
      widget.onLocation?.call(p);
      controller.move(p, 15);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> search() async {
    final query = await inputForm(context, 'Find address', const [
      Entry('q', 'Address, locality or city'),
    ], action: 'Search');
    if (query == null || !mounted) return;
    setState(() => busy = true);
    try {
      final res = await Dio().get(
        'https://nominatim.openstreetmap.org/search',
        queryParameters: {...query, 'format': 'jsonv2', 'limit': 5},
        options: Options(headers: {'User-Agent': 'StreakBar Member/1.0'}),
      );
      if (!mounted) return;
      final hits = rows(res.data);
      if (hits.isEmpty) throw ApiError('No addresses found.');
      final hit = await showDialog<Json>(
        context: context,
        builder: (c) => SimpleDialog(
          title: const Text('Choose address'),
          children: [
            for (final h in hits)
              SimpleDialogOption(
                onPressed: () => Navigator.pop(c, h),
                child: Text(h['display_name']),
              ),
          ],
        ),
      );
      if (hit != null && mounted) {
        final p = LatLng(double.parse(hit['lat']), double.parse(hit['lon']));
        setPin(p);
        controller.move(p, 15);
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => error =
              'Address search unavailable. Tap the map or use your location.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext c) {
    final points = widget.gyms.where((g) => gymPoint(g) != null);
    return Column(
      children: [
        SizedBox(
          height: 300,
          child: FlutterMap(
            mapController: controller,
            options: MapOptions(
              initialCenter: points.isEmpty
                  ? const LatLng(17.385, 78.4867)
                  : gymPoint(points.first)!,
              initialZoom: 12,
              onTap: widget.onPin == null ? null : (_, p) => setPin(p),
            ),
            children: [
              TileLayer(
                key: ValueKey(tileAttempt),
                urlTemplate: const String.fromEnvironment(
                  'MAP_TILES',
                  defaultValue:
                      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                ),
                userAgentPackageName: 'com.streakbar.streakbar_member',
                errorTileCallback: (_, e, s) {
                  if (error.isEmpty && mounted) {
                    WidgetsBinding.instance.addPostFrameCallback((_) {
                      if (mounted && error.isEmpty) {
                        setState(() => error = 'Map tiles unavailable.');
                      }
                    });
                  }
                },
              ),
              MarkerLayer(
                markers: [
                  for (final g in points)
                    Marker(
                      point: gymPoint(g)!,
                      child: IconButton(
                        padding: EdgeInsets.zero,
                        tooltip: g['name'],
                        icon: const Icon(
                          Icons.location_on,
                          color: Colors.deepOrange,
                        ),
                        onPressed: () => widget.open?.call(g),
                      ),
                    ),
                  if (pin != null)
                    Marker(point: pin!, child: const Icon(Icons.push_pin)),
                  if (current != null)
                    Marker(
                      point: current!,
                      child: const Icon(Icons.my_location, color: Colors.blue),
                    ),
                ],
              ),
              const Align(
                alignment: Alignment.bottomRight,
                child: ColoredBox(
                  color: Colors.white,
                  child: Text(
                    '© OpenStreetMap contributors',
                    style: TextStyle(fontSize: 10),
                  ),
                ),
              ),
            ],
          ),
        ),
        if (busy) const LinearProgressIndicator(),
        if (error.isNotEmpty) Text(error),
        if (error == 'Map tiles unavailable.')
          TextButton(
            onPressed: () => setState(() {
              tileAttempt++;
              error = '';
            }),
            child: const Text('Retry map'),
          ),
        Wrap(
          children: [
            TextButton.icon(
              onPressed: busy ? null : location,
              icon: const Icon(Icons.my_location),
              label: const Text('Current location'),
            ),
            if (widget.onPin != null)
              TextButton(
                onPressed: busy ? null : search,
                child: const Text('Search address'),
              ),
          ],
        ),
        if (pin != null)
          Text(
            '${pin!.latitude.toStringAsFixed(5)}, ${pin!.longitude.toStringAsFixed(5)}',
          ),
      ],
    );
  }
}
