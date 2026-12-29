import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:path_parsing/path_parsing.dart';
import 'body_paths.dart';

class _Proxy implements PathProxy {
  final path = Path();
  @override
  void moveTo(double x, double y) => path.moveTo(x, y);
  @override
  void lineTo(double x, double y) => path.lineTo(x, y);
  @override
  void cubicTo(
    double x1,
    double y1,
    double x2,
    double y2,
    double x,
    double y,
  ) => path.cubicTo(x1, y1, x2, y2, x, y);
  @override
  void close() => path.close();
}

Path contour(String source, bool female) {
  if (female) {
    source = source.replaceAllMapped(RegExp(r'(\d+) (\d+)'), (m) {
      final x = double.parse(m[1]!), y = double.parse(m[2]!);
      double band(double center, double width) =>
          math.max(0, 1 - (y - center).abs() / width);
      final width =
          1 -
          .15 * band(120, 75) +
          ((90 - x) / 32).clamp(0, 1) *
              (.16 * band(282, 86) - .12 * band(204, 44));
      return '${x * width} $y';
    });
  }
  final proxy = _Proxy();
  writeSvgPathDataToPath(source, proxy);
  return proxy.path;
}

String muscleLabel(String id) =>
    id == 'adductors' ? 'Inner thighs' : id[0].toUpperCase() + id.substring(1);

class MuscleMap extends StatefulWidget {
  final bool initialFemale;
  const MuscleMap({super.key, this.initialFemale = false});
  @override
  State<MuscleMap> createState() => _MapState();
}

const _orange = Color(0xfffd5200);
const _ink = Color(0xff151515);

class _MapState extends State<MuscleMap> {
  late bool female = widget.initialFemale;
  bool back = false;
  String? picked;
  @override
  Widget build(BuildContext c) {
    final body = contour(outline, female);
    final paths = (back ? rearPaths : frontPaths).map(
      (k, v) => MapEntry(
        k,
        contour(
          female && k == 'chest'
              ? 'M3 104 Q22 94 51 95 L63 123 C61 151 16 153 4 137Z'
              : v,
          female,
        ),
      ),
    );
    Widget switcher(
      List<String> labels,
      bool value,
      ValueChanged<bool> change,
    ) => DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xff303030),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Padding(
        padding: const EdgeInsets.all(3),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final i in [0, 1])
              Semantics(
                selected: value == (i == 1),
                child: TextButton(
                  style: TextButton.styleFrom(
                    foregroundColor: value == (i == 1)
                        ? Colors.black
                        : Colors.white,
                    backgroundColor: value == (i == 1)
                        ? Colors.white
                        : Colors.transparent,
                    padding: const EdgeInsets.symmetric(horizontal: 2),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(11),
                    ),
                    minimumSize: const Size(0, 44),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  onPressed: () => change(i == 1),
                  child: Text(
                    labels[i],
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
    final types = switcher(
      ['Male', 'Female'],
      female,
      (v) => setState(() => female = v),
    );
    final views = switcher(
      ['Front', 'Back'],
      back,
      (v) => setState(() {
        back = v;
        if (!(back ? rearPaths : frontPaths).containsKey(picked)) picked = null;
      }),
    );
    final stage = Container(
      decoration: BoxDecoration(
        color: _ink,
        borderRadius: BorderRadius.circular(22),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          const SizedBox(height: 14),
          CustomPaint(
            painter: const _Grid(),
            child: LayoutBuilder(
              builder: (context, box) {
                final controlWidth = (box.maxWidth * .2).clamp(68.0, 86.0);
                return Stack(
                  alignment: Alignment.center,
                  children: [
                    SizedBox(
                      width: box.maxWidth,
                      height: (MediaQuery.sizeOf(context).height * .7).clamp(
                        510.0,
                        680.0,
                      ),
                      child: FittedBox(
                        fit: BoxFit.contain,
                        child: Semantics(
                          label:
                              '${female ? "Female" : "Male"} body, ${back ? "back" : "front"} view',
                          child: GestureDetector(
                            onTapUp: (e) {
                              final p = e.localPosition;
                              final point = Offset(
                                (p.dx - 108).abs() / .75,
                                p.dy / .75 - 16,
                              );
                              for (final entry in paths.entries) {
                                if (entry.value.contains(point)) {
                                  setState(() => picked = entry.key);
                                  break;
                                }
                              }
                            },
                            child: CustomPaint(
                              size: const Size(216, 459),
                              painter: _Body(body, paths, picked, female, back),
                            ),
                          ),
                        ),
                      ),
                    ),
                    Positioned(
                      left: 10,
                      bottom: 16,
                      width: controlWidth,
                      child: types,
                    ),
                    Positioned(
                      right: 10,
                      bottom: 16,
                      width: controlWidth,
                      child: views,
                    ),
                  ],
                );
              },
            ),
          ),
          Container(
            margin: const EdgeInsets.only(top: 10),
            padding: const EdgeInsets.fromLTRB(18, 14, 10, 14),
            color: const Color(0xff242424),
            child: Row(
              children: [
                const Icon(Icons.my_location_rounded, color: _orange, size: 26),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        picked == null ? 'TAP THE BODY' : 'SELECTED MUSCLE',
                        style: const TextStyle(
                          fontSize: 10,
                          letterSpacing: 1.6,
                          color: Colors.white70,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          picked == null
                              ? 'Select a muscle'
                              : muscleLabel(picked!),
                          style: const TextStyle(
                            fontSize: 22,
                            letterSpacing: -.7,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                if (picked != null)
                  IconButton(
                    tooltip: 'Clear selection',
                    color: Colors.white,
                    onPressed: () => setState(() => picked = null),
                    icon: const Icon(Icons.close),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
    final index = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Expanded(
              child: Text(
                'Muscle groups',
                style: TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 22,
                  letterSpacing: -.8,
                ),
              ),
            ),
            Text(
              '${paths.length} groups',
              style: const TextStyle(color: Color(0xff67605a), fontSize: 13),
            ),
          ],
        ),
        const SizedBox(height: 12),
        LayoutBuilder(
          builder: (context, box) {
            final single =
                box.maxWidth < 310 * MediaQuery.textScalerOf(context).scale(1);
            return Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final (i, id) in paths.keys.indexed)
                  SizedBox(
                    width: single ? box.maxWidth : (box.maxWidth - 8) / 2,
                    child: Semantics(
                      selected: picked == id,
                      child: OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 14,
                          ),
                          foregroundColor: Colors.black,
                          backgroundColor: picked == id
                              ? _orange
                              : Colors.white,
                          side: BorderSide(
                            color: picked == id
                                ? _ink
                                : const Color(0xffded8cf),
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(13),
                          ),
                        ),
                        onPressed: () => setState(() => picked = id),
                        child: Row(
                          children: [
                            if (picked == id)
                              const Icon(Icons.check, size: 16)
                            else
                              Text(
                                (i + 1).toString().padLeft(2, '0'),
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: Color(0xff726960),
                                ),
                              ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                muscleLabel(id),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ],
    );
    return LayoutBuilder(
      builder: (_, box) => box.maxWidth >= 740
          ? Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: stage),
                const SizedBox(width: 22),
                Expanded(child: index),
              ],
            )
          : Column(children: [stage, const SizedBox(height: 22), index]),
    );
  }
}

class _Grid extends CustomPainter {
  const _Grid();
  @override
  void paint(Canvas c, Size s) {
    final center = s.center(Offset.zero);
    final pen = Paint()
      ..shader = const RadialGradient(
        colors: [Color(0xff43413e), _ink],
      ).createShader(Offset.zero & s);
    c.drawRect(Offset.zero & s, pen);
    pen
      ..shader = null
      ..color = Colors.white10
      ..style = PaintingStyle.stroke;
    for (final r in [62.0, 118.0, 142.0]) {
      c.drawCircle(center, r, pen);
    }
    for (var i = 0; i < 72; i++) {
      final a = i * math.pi / 36;
      final dir = Offset(math.cos(a), math.sin(a));
      c.drawLine(
        center + dir * 142,
        center + dir * (i % 6 == 0 ? 152 : 146),
        pen,
      );
    }
    for (final x in [16.0, s.width - 16]) {
      for (var j = -17; j <= 17; j++) {
        final p = Offset(x, center.dy + j * 12);
        pen.color = j == 0 ? _orange : Colors.white24;
        c.drawLine(
          p,
          p + Offset((x == 16 ? 1 : -1) * (j % 4 == 0 ? 10.0 : 4.0), 0),
          pen,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_Grid old) => false;
}

class _Body extends CustomPainter {
  final Path body;
  final Map<String, Path> paths;
  final String? picked;
  final bool female, back;
  _Body(this.body, this.paths, this.picked, this.female, this.back);
  @override
  void paint(Canvas c, Size s) {
    c.translate(108, 12);
    c.scale(.75);
    for (final side in [1.0, -1.0]) {
      c.save();
      c.scale(side, 1);
      c.drawPath(body, Paint()..color = const Color(0xfff4efe6));
      for (final e in paths.entries) {
        if (e.key == picked) {
          c.drawPath(
            e.value,
            Paint()
              ..color = const Color(0x99fd5200)
              ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 9),
          );
        }
        c.drawPath(
          e.value,
          Paint()..color = e.key == picked ? _orange : const Color(0xffbcb8b1),
        );
        c.drawPath(
          e.value,
          Paint()
            ..color = e.key == picked
                ? const Color(0xff923000)
                : const Color(0xff474440)
            ..strokeWidth = 1.5
            ..style = PaintingStyle.stroke,
        );
      }
      c.restore();
    }
    if (female) {
      final paint = Paint()..color = const Color(0xff39332f);
      c.drawOval(const Rect.fromLTWH(-15, -12, 30, 23), paint);
      c.drawPath(
        contour(
          back
              ? 'M-25 35 C-31 -9 30 -9 25 35 Q21 57 0 59 Q-21 57 -25 35Z'
              : 'M-24 38 C-33 -10 32 -10 24 38 L20 28 Q7 25 -5 15 Q-12 25 -20 27Z',
          false,
        ),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(_Body old) =>
      old.picked != picked || old.female != female || old.back != back;
}
