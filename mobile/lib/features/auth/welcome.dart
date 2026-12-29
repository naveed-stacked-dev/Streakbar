import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

class Welcome extends StatelessWidget {
  const Welcome({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('StreakBar')),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: Image.asset(
              'assets/training-floor.jpg',
              height: 210,
              fit: BoxFit.cover,
            ),
          ),
          const SizedBox(height: 20),
          Text(
            'Show up. Train. Keep your streak.',
            style: Theme.of(context).textTheme.headlineLarge,
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: () => context.push('/signup'),
            child: const Text('Get started'),
          ),
          OutlinedButton(
            onPressed: () => context.push('/login'),
            child: const Text('Sign in'),
          ),
          ExpansionTile(
            title: const Text('How it works'),
            children: const [
              ListTile(
                leading: Icon(Icons.location_on_outlined),
                title: Text('Find your gym'),
                subtitle: Text(
                  'Compare locations and amenities in the gym directory.',
                ),
              ),
              ListTile(
                leading: Icon(Icons.fitness_center),
                title: Text('Train your way'),
                subtitle: Text(
                  'Build a weekly plan or follow a workout assigned by your gym.',
                ),
              ),
              ListTile(
                leading: Icon(Icons.qr_code_scanner),
                title: Text('Build your streak'),
                subtitle: Text(
                  'Scan your attendance QR and review your visit calendar.',
                ),
              ),
            ],
          ),
        ],
      ),
    ),
  );
}
