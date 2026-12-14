// firebase-config.js: conexión con TU proyecto de Firebase (colección "posts")
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// Reemplaza este objeto con el que te da la consola:
// Configuración del proyecto > Tus apps > Web (</>) > firebaseConfig
const firebaseConfig = {
  apiKey: "AIzaSyCGnDt0Oq9OUotzyCBQXsvnWqTthAeGOm0",
  authDomain: "nightmareuniversity-4a08b.firebaseapp.com",
  projectId: "nightmareuniversity-4a08b",
  storageBucket: "nightmareuniversity-4a08b.firebasestorage.app",
  messagingSenderId: "8437968349",
  appId: "1:8437968349:web:6fb3dceb6ede0622ea5a34"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
