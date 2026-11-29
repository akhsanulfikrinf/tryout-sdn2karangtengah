import {
  createRouter,
  createRoute,
  createRootRoute,
  Outlet,
  redirect,
} from '@tanstack/react-router'
import { Suspense } from 'react'
import { useAuthStore } from '@/stores/authStore'
import MaintenancePage from '@/components/MaintenancePage'

import LoginPage from '@/features/auth/components/LoginPage'
import HomePage from '@/features/home/components/HomePage'
import TryoutInfoPage from '@/features/tryout/components/TryoutInfoPage'
import TryoutPage from '@/features/tryout/components/TryoutPage'
import ResultsPage from '@/features/results/components/ResultsPage'
import AdminPage from '@/features/admin/components/AdminPage'

// === Loading fallback ===
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-950">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-slate-200 dark:border-slate-800 border-t-blue-600 dark:border-t-blue-400 rounded-full animate-spin" />
        <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Memuat...</p>
      </div>
    </div>
  )
}

function RootComponent() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Outlet />
    </Suspense>
  )
}

// === Root Route ===
const rootRoute = createRootRoute({
  component: RootComponent,
})

// === Auth check helpers ===
function requireAuth() {
  const { isAuthenticated } = useAuthStore.getState()
  if (!isAuthenticated) {
    throw redirect({ to: '/login' })
  }
}

function requireRole(role: 'student' | 'teacher') {
  requireAuth()
  const { profile } = useAuthStore.getState()
  if (profile?.role !== role) {
    throw redirect({ to: '/' })
  }
}

function requireTeacher() {
  requireRole('teacher')
}

function requireStudent() {
  requireAuth()
  const { profile } = useAuthStore.getState()
  if (profile?.role === 'teacher') {
    throw redirect({ to: '/admin' })
  }
}

function redirectIfAuthenticated() {
  const { isAuthenticated, profile } = useAuthStore.getState()
  if (isAuthenticated) {
    if (profile?.role === 'teacher') {
      throw redirect({ to: '/admin' })
    }
    throw redirect({ to: '/' })
  }
}

// === Public Routes ===
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: redirectIfAuthenticated,
  component: LoginPage,
})

// === Protected Routes ===
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    requireAuth()
    const { profile } = useAuthStore.getState()
    if (profile?.role === 'teacher') {
      throw redirect({ to: '/admin' })
    }
  },
  component: HomePage,
})

const tryoutInfoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tryout/$sessionId',
  beforeLoad: requireStudent,
  component: TryoutInfoPage,
})

const tryoutExamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tryout/$sessionId/exam',
  beforeLoad: requireStudent,
  component: TryoutPage,
})

const resultsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/results/$attemptId',
  beforeLoad: requireAuth,
  component: ResultsPage,
})

// === Admin Routes ===
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  beforeLoad: requireTeacher,
  component: AdminPage,
})

function MaintenanceComponent() {
  return <MaintenancePage type="maintenance" />
}

// === Maintenance Route ===
const maintenanceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/maintenance',
  component: MaintenanceComponent,
})

// === Route Tree ===
const routeTree = rootRoute.addChildren([
  loginRoute,
  homeRoute,
  tryoutInfoRoute,
  tryoutExamRoute,
  resultsRoute,
  adminRoute,
  maintenanceRoute,
])

// === Router ===
export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultNotFoundComponent: () => <MaintenancePage type="not-found" />,
  defaultErrorComponent: ({ error, reset }) => (
    <MaintenancePage
      type="error"
      errorMsg={error instanceof Error ? error.message : String(error)}
      resetErrorBoundary={reset}
    />
  ),
})

// === Type Registration ===
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
