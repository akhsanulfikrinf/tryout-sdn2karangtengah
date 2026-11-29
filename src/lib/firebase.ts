import { initializeApp } from 'firebase/app'
import { getAnalytics, isSupported } from 'firebase/analytics'

// Firebase configuration SD Negeri 2 Karangtengah
const firebaseConfig = {
  apiKey: "AIzaSyCKqvnkiPXeRBWxQDU6yVZVAvooiqP0-so",
  authDomain: "tryoutsdn02karteng.firebaseapp.com",
  projectId: "tryoutsdn02karteng",
  storageBucket: "tryoutsdn02karteng.firebasestorage.app",
  messagingSenderId: "30243640504",
  appId: "1:30243640504:web:22f3758a6ea2480763504d",
  measurementId: "G-JGNCL7FVZW"
}

// Initialize Firebase
export const app = initializeApp(firebaseConfig)

// Initialize Firebase Analytics safely (only in supported browser environments)
export const analyticsPromise = typeof window !== 'undefined'
  ? isSupported().then((supported) => (supported ? getAnalytics(app) : null)).catch(() => null)
  : Promise.resolve(null)
