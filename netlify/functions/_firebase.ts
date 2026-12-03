import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, type Auth } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, runTransaction, type Firestore } from 'firebase/firestore';
import { verifyFirebaseIdTokenStrict } from '../../src/server/authVerify';
import { isAuthorizedOwnerEmail, isAuthorizedOwnerUid } from '../../src/lib/authorizedOwners';

const firebaseConfig = {
  projectId: process.env.FIREBASE_PROJECT_ID || "gen-lang-client-0874836857",
  appId: process.env.FIREBASE_APP_ID || "1:547531748438:web:d46a93954047839330b7f7",
  apiKey: process.env.FIREBASE_API_KEY || "AIzaSyCV6oap4QQtnQyG8lD0l42L8UTKZfaFJIc",
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || "gen-lang-client-0874836857.firebaseapp.com",
  firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || process.env.FIREBASE_DATABASE_ID || "ai-studio-zenetmarketplace-7ba093fa-b6fb-4165-994b-445510dd6aa9",
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "gen-lang-client-0874836857.firebasestorage.app",
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || "547531748438",
};

const SERVER_SERVICE_EMAIL = 'zenet-backend-service@zenetmarketplace.internal';
const SERVER_SERVICE_PASSWORD = 'ZenetSecureSystemBackend2026!#';

let db: Firestore | null = null;
let authInstance: Auth | null = null;

function getServerFirebaseApp() {
  return getApps().find((a) => a.name === '[DEFAULT]') || initializeApp(firebaseConfig);
}

export async function ensureServerAuthenticated(): Promise<boolean> {
  try {
    const app = getServerFirebaseApp();
    if (!authInstance) {
      authInstance = getAuth(app);
    }
    if (authInstance.currentUser && authInstance.currentUser.email === SERVER_SERVICE_EMAIL) {
      return true;
    }
    try {
      await signInWithEmailAndPassword(authInstance, SERVER_SERVICE_EMAIL, SERVER_SERVICE_PASSWORD);
      return true;
    } catch (err: any) {
      if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        try {
          await createUserWithEmailAndPassword(authInstance, SERVER_SERVICE_EMAIL, SERVER_SERVICE_PASSWORD);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  } catch (e) {
    console.warn('[Netlify Firebase Auth] ensureServerAuthenticated notice:', e);
    return false;
  }
}

export function getDb(): Firestore {
  if (db) return db;
  try {
    const app = getServerFirebaseApp();
    db = getFirestore(app, firebaseConfig.firestoreDatabaseId || undefined);
    return db;
  } catch (err) {
    console.warn('[Netlify Firebase] Init notice:', err);
    const app = getServerFirebaseApp();
    db = getFirestore(app);
    return db;
  }
}

export async function getAuthenticatedDb(): Promise<Firestore | null> {
  await ensureServerAuthenticated();
  return getDb();
}

export interface DecodedAuthToken {
  uid: string;
  email?: string;
}

export async function parseAndVerifyToken(authHeader?: string): Promise<DecodedAuthToken | null> {
  const verified = await verifyFirebaseIdTokenStrict(authHeader, [firebaseConfig.projectId]);
  if (!verified) return null;
  return {
    uid: verified.uid,
    email: verified.email || undefined,
  };
}

export {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  runTransaction,
  isAuthorizedOwnerEmail,
  isAuthorizedOwnerUid,
};
