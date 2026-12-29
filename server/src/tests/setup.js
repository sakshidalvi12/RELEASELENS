process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-at-least-32-characters-long';
process.env.SNAPSHOT_HMAC_KEY =
  process.env.SNAPSHOT_HMAC_KEY || 'test-hmac-key-at-least-32-characters-long';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/releaselens_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.PORT = '5000';
