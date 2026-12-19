
import { initializeApp } from
    "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendEmailVerification,
    sendPasswordResetEmail,
    onAuthStateChanged,
    signOut,
    updateProfile,
    reload,
    getIdToken
} from
    "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager,
    memoryLocalCache,
    collection,
    doc,
    setDoc,
    getDoc,
    getDocs,
    onSnapshot,
    serverTimestamp,
    writeBatch
} from
    "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";


// ========================================
// FIREBASE CONFIGURATION
// ========================================

const firebaseConfig = {

    apiKey: "AIzaSyB9bvvUkigg-18RYYNfPR8uCDk5-u9B5jw",

    authDomain: "milkwala-33a43.firebaseapp.com",

    projectId: "milkwala-33a43",

    storageBucket: "milkwala-33a43.firebasestorage.app",

    messagingSenderId: "914514775138",

    appId: "1:914514775138:web:976a7b96b8858316cc953b"

};


// ========================================
// INITIALIZE FIREBASE
// ========================================

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);


// ========================================
// DATABASE AND OFFLINE STORAGE
// ========================================

let db = null;

function connectDatabase(trustedDevice = false) {

    if (db) return db;

    db = initializeFirestore(app, {

        localCache: trustedDevice

            ? persistentLocalCache({
                tabManager: persistentMultipleTabManager()
            })

            : memoryLocalCache()

    });

    return db;

}


// ========================================
// EXPORT FIREBASE FUNCTIONS
// ========================================

export {

    app,
    auth,
    connectDatabase,

    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendEmailVerification,
    sendPasswordResetEmail,
    onAuthStateChanged,
    signOut,
    updateProfile,
    reload,
    getIdToken,

    collection,
    doc,
    setDoc,
    getDoc,
    getDocs,
    onSnapshot,
    serverTimestamp,
    writeBatch

};
