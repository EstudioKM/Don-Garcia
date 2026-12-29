
import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from "firebase/firestore";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getAnalytics } from "firebase/analytics";
import { getStorage, connectStorageEmulator } from "firebase/storage";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCrc_HvoJJiD1iRJyjXW6_nMbTpK2n1E9c",
  authDomain: "dongarcia-4a95d.firebaseapp.com",
  projectId: "dongarcia-4a95d",
  storageBucket: "dongarcia-4a95d.firebasestorage.app",
  messagingSenderId: "634983352288",
  appId: "1:634983352288:web:3c34c76bb9a71f739e4d85",
  measurementId: "G-13TLVZ4V72"
};

// Con VITE_BASE_DE_PRUEBA=1 (archivo .env.local) todo va a una base local de la Mac. Solo vale en desarrollo: la versión publicada nunca la usa.
const BASE_DE_PRUEBA = import.meta.env.DEV && import.meta.env.VITE_BASE_DE_PRUEBA === '1';

// Initialize Firebase
const app = initializeApp(BASE_DE_PRUEBA ? { ...firebaseConfig, projectId: 'demo-dgcarta', storageBucket: 'demo-dgcarta.appspot.com' } : firebaseConfig);

const db = initializeFirestore(app, BASE_DE_PRUEBA ? {} : {
  localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()})
});

const auth = getAuth(app);
const analytics = BASE_DE_PRUEBA ? null : getAnalytics(app);
const storage = getStorage(app);

if (BASE_DE_PRUEBA) {
  connectFirestoreEmulator(db, '127.0.0.1', 8186);
  connectAuthEmulator(auth, 'http://127.0.0.1:9196', { disableWarnings: true });
  connectStorageEmulator(storage, '127.0.0.1', 9296);
}

export { app, db, auth, analytics, storage };
