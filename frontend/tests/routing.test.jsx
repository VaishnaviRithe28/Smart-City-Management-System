import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import { ToastProvider } from '../src/context/ToastContext.jsx'
import ProtectedRoute from '../src/routes/ProtectedRoute.jsx'
import CitizenLayout from '../src/layouts/CitizenLayout.jsx'

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to login', async () => {
    render(
      <MemoryRouter initialEntries={['/citizen']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<div>Login page</div>} />
              <Route element={<ProtectedRoute allowedRoles={['citizen']} />}>
                <Route path="/citizen" element={<CitizenLayout />} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Login page')).toBeInTheDocument()
  })
})
