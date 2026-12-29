import 'package:flutter/material.dart';

final memberTheme = ThemeData(
  useMaterial3: true,
  colorScheme: ColorScheme.fromSeed(
    seedColor: const Color(0xffdc4e12),
    primary: const Color(0xffac3906),
    surface: const Color(0xfffffbf7),
  ),
  scaffoldBackgroundColor: const Color(0xfff7f3ee),
  inputDecorationTheme: const InputDecorationTheme(
    border: OutlineInputBorder(),
  ),
  cardTheme: const CardThemeData(
    elevation: 0,
    margin: EdgeInsets.symmetric(vertical: 6),
    color: Colors.white,
  ),
  appBarTheme: const AppBarTheme(
    backgroundColor: Color(0xff251e19),
    foregroundColor: Colors.white,
  ),
);
