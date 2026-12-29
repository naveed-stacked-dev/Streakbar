abstract final class Env {
  static const apiUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://127.0.0.1:5000/api/v1',
  );
  static const webUrl = String.fromEnvironment(
    'WEB_URL',
    defaultValue: 'http://localhost:3000',
  );
  static const defaultZone = String.fromEnvironment(
    'DEFAULT_ZONE',
    defaultValue: 'Asia/Kolkata',
  );
}
