import '../../core/config/env.dart';
import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:latlong2/latlong.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import '../../core/network/member_api.dart';
import '../../shared/widgets/forms.dart';
import '../gyms/maps.dart';

String attendanceCode(String raw) =>
    Uri.tryParse(raw.trim())?.queryParameters['scan'] ?? raw.trim();

class CheckIn extends StatefulWidget {
  final MemberApi api;
  const CheckIn(this.api, {super.key});
  @override
  State<CheckIn> createState() => _CheckState();
}

class _CheckState extends State<CheckIn> {
  final code = TextEditingController();
  bool camera = false, busy = false;
  String message = '';
  @override
  void dispose() {
    code.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext c) => Panel('Check in at your location', [
    if (camera)
      SizedBox(
        height: 260,
        child: MobileScanner(
          onDetect: (capture) {
            final value = capture.barcodes.firstOrNull?.rawValue;
            if (camera && value != null) {
              setState(() {
                code.text = attendanceCode(value);
                camera = false;
              });
            }
          },
          errorBuilder: (c, e) => Center(
            child: Text('Camera unavailable. Enter the attendance code below.'),
          ),
        ),
      ),
    OutlinedButton.icon(
      onPressed: busy ? null : () => setState(() => camera = !camera),
      icon: const Icon(Icons.qr_code_scanner),
      label: Text(camera ? 'Close camera' : 'Scan QR'),
    ),
    TextField(
      controller: code,
      enabled: !busy,
      decoration: const InputDecoration(
        labelText: 'Attendance code or QR link',
      ),
    ),
    if (busy) const LinearProgressIndicator(),
    if (message.isNotEmpty) Text(message),
    FilledButton(
      onPressed: busy
          ? null
          : () async {
              final value = attendanceCode(code.text);
              if (value.isEmpty) {
                setState(() => message = 'Scan or enter your attendance code.');
                return;
              }
              setState(() {
                busy = true;
                camera = false;
                message = 'Checking your location…';
              });
              try {
                final p = await locate(widget.api);
                final v = await widget.api.request('/scan', 'POST', {
                  'code': value,
                  'fix': {
                    'latitude': p.latitude,
                    'longitude': p.longitude,
                    'accuracy': p.accuracy,
                    'timestamp': p.timestamp.millisecondsSinceEpoch,
                  },
                });
                await widget.api.reload();
                if (mounted) {
                  setState(() {
                    message = 'Checked in at ${v['name']} · ${v['date']}';
                    code.clear();
                  });
                }
              } catch (e) {
                if (mounted) setState(() => message = e.toString());
              } finally {
                if (mounted) setState(() => busy = false);
              }
            },
      child: const Text('Confirm check-in'),
    ),
  ]);
}

class Passes extends StatelessWidget {
  final MemberApi api;
  final Json me;
  final Mutation mutate;
  const Passes(this.api, this.me, this.mutate, {super.key});
  @override
  Widget build(BuildContext c) => Panel('Personal locations', [
    FilledButton.icon(
      onPressed: () async {
        final data = await Navigator.push<Json>(
          c,
          MaterialPageRoute(builder: (_) => _NewPass(api, me['user']['zone'])),
        );
        if (data != null) await mutate('/locations', 'POST', data);
      },
      icon: const Icon(Icons.add_location_alt),
      label: const Text('Create pinned QR'),
    ),
    if (rows(me['locations']).isEmpty)
      const Text('Create a QR for a place where you train.'),
    for (final l in rows(me['locations']))
      ListTile(
        title: Text(l['name']),
        subtitle: Text(l['zone']),
        onTap: () =>
            Navigator.push(c, MaterialPageRoute(builder: (_) => _Pass(l))),
        trailing: IconButton(
          tooltip: 'Revoke QR',
          icon: const Icon(Icons.delete_outline),
          onPressed: () async {
            if (await confirm(c, 'Revoke this attendance QR?')) {
              await mutate('/locations/${l['_id']}', 'DELETE', null);
            }
          },
        ),
      ),
  ]);
}

class _Pass extends StatelessWidget {
  final Json location;
  const _Pass(this.location);
  @override
  Widget build(BuildContext c) {
    final url = Uri.parse(
      Env.webUrl,
    ).replace(queryParameters: {'scan': location['token']}).toString();
    return Scaffold(
      appBar: AppBar(title: Text(location['name'])),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Center(
              child: QrImageView(
                data: url,
                size: 240,
                backgroundColor: Colors.white,
              ),
            ),
            Center(child: SelectableText(location['token'])),
            TextButton.icon(
              onPressed: () async {
                try {
                  await Printing.layoutPdf(
                    onLayout: (format) async {
                      final doc = pw.Document();
                      doc.addPage(
                        pw.Page(
                          pageFormat: format,
                          build: (_) => pw.Column(
                            children: [
                              pw.Text('StreakBar · ${location['name']}'),
                              pw.SizedBox(height: 20),
                              pw.BarcodeWidget(
                                barcode: pw.Barcode.qrCode(),
                                data: url,
                                width: 200,
                                height: 200,
                              ),
                              pw.Text(location['token']),
                            ],
                          ),
                        ),
                      );
                      return doc.save();
                    },
                  );
                } catch (e) {
                  if (c.mounted) feedback(c, e);
                }
              },
              icon: const Icon(Icons.print),
              label: const Text('Print attendance QR'),
            ),
          ],
        ),
      ),
    );
  }
}

class _NewPass extends StatefulWidget {
  final MemberApi api;
  final String zone;
  const _NewPass(this.api, this.zone);
  @override
  State<_NewPass> createState() => _NewPassState();
}

class _NewPassState extends State<_NewPass> {
  final name = TextEditingController();
  late final zone = TextEditingController(text: widget.zone);
  LatLng? pin;
  @override
  void dispose() {
    name.dispose();
    zone.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext c) => Scaffold(
    appBar: AppBar(title: const Text('Create personal QR')),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(
            controller: name,
            decoration: const InputDecoration(labelText: 'Location name'),
          ),
          TextField(
            controller: zone,
            decoration: const InputDecoration(labelText: 'Time zone'),
          ),
          const Text('Tap the map to confirm your training location.'),
          ClubMap(widget.api, const [], onPin: (p) => setState(() => pin = p)),
          FilledButton(
            onPressed: pin == null
                ? null
                : () {
                    if (name.text.trim().isEmpty || zone.text.trim().isEmpty) {
                      feedback(c, 'Enter a name and time zone.');
                      return;
                    }
                    Navigator.pop(c, {
                      'name': name.text.trim(),
                      'zone': zone.text.trim(),
                      'pin': {
                        'latitude': pin!.latitude,
                        'longitude': pin!.longitude,
                      },
                    });
                  },
            child: const Text('Create QR'),
          ),
        ],
      ),
    ),
  );
}
