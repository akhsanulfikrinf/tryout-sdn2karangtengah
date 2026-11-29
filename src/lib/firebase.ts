import { initializeApp } from 'firebase/app'
import { getAnalytics, isSupported } from 'firebase/analytics'

// Firebase configuration SD Negeri 2 Karangtengah
const firebaseConfig = {
  apiKey: "API",
  authDomain: "API",
  projectId: "API",
  storageBucket: "API",
  messagingSenderId: "API",
  appId: "API",
  measurementId: "API"
}

// Initialize Firebase
export const app = initializeApp(firebaseConfig)

// Initialize Firebase Analytics safely (only in supported browser environments)
export const analyticsPromise = typeof window !== 'undefined'
  ? isSupported().then((supported) => (supported ? getAnalytics(app) : null)).catch(() => null)
  : Promise.resolve(null)
