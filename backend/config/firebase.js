
const admin = require('firebase-admin');
const {
  initializeApp,
  cert,
  getApps,
} = require('firebase-admin/app');

const { getMessaging } = require('firebase-admin/messaging');

const serviceAccount = require('./serviceAccountKey.json');

let firebaseApp = null;
let messaging = null;

try {
  const existingApps = getApps();

  if (existingApps.length > 0) {
    firebaseApp = existingApps[0];
  } else {
    firebaseApp = initializeApp({
      credential: cert(serviceAccount),
    });
  }

  messaging = getMessaging(firebaseApp);

  console.log('Firebase Admin initialized successfully.');
} catch (error) {
  console.error('Firebase initialization failed:', error.message);
}

module.exports = {
  admin,
  messaging,
  firebaseApp,
};
