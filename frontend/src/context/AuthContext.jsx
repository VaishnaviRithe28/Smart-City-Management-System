import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './AuthContextDefinition.js'
import { TOKEN_KEY } from '../services/api.js'
import {
  changePassword as changePasswordRequest,
  getCurrentUser,
  loginUser,
  logoutUser,
} from '../services/authService.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function hydrate() {
      const token = localStorage.getItem(TOKEN_KEY)
      if (!token) {
        if (active) setLoading(false)
        return
      }

      try {
        const current = await getCurrentUser()
        if (active) setUser(current)
      } catch {
        localStorage.removeItem(TOKEN_KEY)
        if (active) setUser(null)
      } finally {
        if (active) setLoading(false)
      }
    }

    hydrate()
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (credentials) => {
    const result = await loginUser(credentials)
    setUser(result.user)
    return result.user
  }, [])

  const logout = useCallback(() => {
    logoutUser()
    setUser(null)
  }, [])

  const changePassword = useCallback(async (payload) => {
    const result = await changePasswordRequest(payload)
    setUser((current) =>
      current ? { ...current, must_change_password: false } : current,
    )
    return result
  }, [])

  const hasRole = useCallback(
    (...roles) => Boolean(user && roles.includes(user.role)),
    [user],
  )

  const value = useMemo(
    () => ({ user, loading, login, logout, changePassword, hasRole }),
    [user, loading, login, logout, changePassword, hasRole],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

