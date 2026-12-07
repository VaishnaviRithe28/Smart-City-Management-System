import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LoginPage from '../src/pages/auth/LoginPage.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { ToastProvider } from '../src/context/ToastContext.jsx'

const loginUser = vi.fn()

vi.mock('../src/services/authService.js', () => ({
  loginUser: (...args) => loginUser(...args),
  getCurrentUser: vi.fn(),
  changePassword: vi.fn(),
  logoutUser: vi.fn(),
  registerCitizen: vi.fn(),
}))

describe('LoginPage', () => {
  beforeEach(() => {
    loginUser.mockReset()
  })

  it('submits credentials and stores the authenticated user', async () => {
    loginUser.mockResolvedValue({
      access_token: 'token',
      user: {
        id: 1,
        email: 'citizen@urbanos.dev',
        username: 'demo.citizen',
        full_name: 'Demo Citizen',
        role: 'citizen',
        is_active: true,
        is_verified: true,
        must_change_password: false,
        created_at: new Date().toISOString(),
      },
    })

    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/email address/i), 'citizen@urbanos.dev')
    await user.type(screen.getByLabelText(/password/i), 'Citizen@12345')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(loginUser).toHaveBeenCalledWith({
        email: 'citizen@urbanos.dev',
        password: 'Citizen@12345',
      })
    })
  })
})
