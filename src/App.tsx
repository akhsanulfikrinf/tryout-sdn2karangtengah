import { useEffect } from 'react'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { router } from '@/routes'
import { queryClient } from '@/lib/queryClient'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'

function AuthListener() {
  const setUser = useAuthStore((s) => s.setUser)
  const setProfile = useAuthStore((s) => s.setProfile)
  const setLoading = useAuthStore((s) => s.setLoading)
  const logout = useAuthStore((s) => s.logout)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    let isSubscribed = true
    let subscription: any = null

    const initAuth = async () => {
      try {
        console.log('TRACE [App.tsx]: initAuth started, fetching session');
        const { data: { session } } = await supabase.auth.getSession()
        console.log('TRACE [App.tsx]: initAuth getSession resolved, session present:', !!session);

        if (!isSubscribed) return

        if (session?.user) {
          setUser({ id: session.user.id, email: session.user.email ?? '' })
          
          const cachedProfile = useAuthStore.getState().profile
          if (cachedProfile && cachedProfile.id === session.user.id) {
            console.log('TRACE [App.tsx]: initAuth using cached profile for role:', cachedProfile.role);
          } else {
            console.log('TRACE [App.tsx]: initAuth fetching profile for user:', session.user.id);
            let { data, error } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', session.user.id)
              .single()

            if (error || !data) {
              // Profile doesn't exist yet — auto-create from user metadata
              console.warn('TRACE [App.tsx]: profile not found, auto-creating from metadata');
              const meta = session.user.user_metadata || {}
              const { data: newProfile, error: insertErr } = await supabase
                .from('profiles')
                .upsert({
                  id: session.user.id,
                  email: session.user.email || '',
                  full_name: meta.full_name || session.user.email?.split('@')[0] || 'User',
                  role: meta.role || 'teacher',
                  is_active: true,
                }, { onConflict: 'id' })
                .select()
                .single()

              if (insertErr) {
                console.error('TRACE [App.tsx]: failed to auto-create profile:', insertErr)
              } else if (newProfile) {
                console.log('TRACE [App.tsx]: auto-created profile with role:', newProfile.role);
                data = newProfile
              }
            }

            if (data) {
              console.log('TRACE [App.tsx]: initAuth profile set successfully:', data.role);
              setProfile(data)
            }
          }
        } else {
          console.log('TRACE [App.tsx]: initAuth no session found, logging out');
          logout()
        }

        if (!isSubscribed) return

        // 2. Setup onAuthStateChange only AFTER getSession has finished
        console.log('TRACE [App.tsx]: initAuth setting up onAuthStateChange');
        const { data: subData } = supabase.auth.onAuthStateChange(async (event, session) => {
          if (!isSubscribed) return
          if (event === 'INITIAL_SESSION') return

          console.log('TRACE [App.tsx]: onAuthStateChange event:', event, 'session present:', !!session);

          // Crucial fix: Token refreshed during tab/app switch should NOT re-query or logout
          if (event === 'TOKEN_REFRESHED') {
            if (session?.user) {
              setUser({ id: session.user.id, email: session.user.email ?? '' })
            }
            return
          }

          if (event === 'SIGNED_OUT') {
            console.log('TRACE [App.tsx]: SIGNED_OUT event received, executing logout');
            logout()
            return
          }

          try {
            if (session?.user) {
              setUser({ id: session.user.id, email: session.user.email ?? '' })
              
              const currentProfile = useAuthStore.getState().profile
              if (currentProfile && currentProfile.id === session.user.id) {
                // Profile already active and valid; skip re-query to prevent network contention on focus
                return
              }

              let { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', session.user.id)
                .single()

              if (error || !data) {
                const meta = session.user.user_metadata || {}
                const { data: newProfile } = await supabase
                  .from('profiles')
                  .upsert({
                    id: session.user.id,
                    email: session.user.email || '',
                    full_name: meta.full_name || session.user.email?.split('@')[0] || 'User',
                    role: meta.role || 'teacher',
                    is_active: true,
                  }, { onConflict: 'id' })
                  .select()
                  .single()
                if (newProfile) data = newProfile
              }

              if (data) {
                setProfile(data)
              }
            }
          } catch (err) {
            // NEVER trigger logout() on query error — transient network issues on window switch must not log the user out
            console.warn('TRACE [App.tsx]: non-fatal error in auth change listener:', err)
          }
        })

        subscription = subData.subscription

      } catch (err) {
        console.error('TRACE [App.tsx]: error in initAuth:', err)
        logout()
      } finally {
        if (isSubscribed) {
          console.log('TRACE [App.tsx]: initAuth finally, setting loading to false');
          setLoading(false)
        }
      }
    }

    initAuth()

    return () => {
      isSubscribed = false
      if (subscription) {
        subscription.unsubscribe()
      }
    }
  }, [setUser, setProfile, setLoading, logout])

  return null
}

export default function App() {
  const isLoading = useAuthStore((s) => s.isLoading)

  return (
    <QueryClientProvider client={queryClient}>
      <AuthListener />
      {isLoading ? (
        <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-950">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-slate-200 dark:border-slate-800 border-t-blue-600 dark:border-t-blue-400 rounded-full animate-spin" />
            <p className="text-slate-500 dark:text-slate-400 font-medium">Memuat Tryout TKA...</p>
          </div>
        </div>
      ) : (
        <RouterProvider router={router} />
      )}
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            borderRadius: '12px',
            background: '#1e293b',
            color: '#f1f5f9',
            fontSize: '14px',
          },
          success: {
            iconTheme: {
              primary: '#059669',
              secondary: '#ecfdf5',
            },
          },
          error: {
            iconTheme: {
              primary: '#dc2626',
              secondary: '#fef2f2',
            },
          },
        }}
      />
    </QueryClientProvider>
  )
}
