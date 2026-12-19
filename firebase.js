
import { initializeApp } from
    "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import { getAuth } from
    "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const firebaseConfig = {

    apiKey: "AIzaSyB9bvvUkigg-18RYYNfPR8uCDk5-u9B5jw",

    authDomain: "milkwala-33a43.firebaseapp.com",

    projectId: "milkwala-33a43",

    storageBucket: "milkwala-33a43.firebasestorage.app",

    messagingSenderId: "914514775138",

    appId: "1:914514775138:web:976a7b96b8858316cc953b"

};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Authentication
const auth = getAuth(app);

export { app, auth };
