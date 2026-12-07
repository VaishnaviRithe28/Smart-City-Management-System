import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LandingPage from '../src/pages/public/LandingPage.jsx'
import PublicLayout from '../src/layouts/PublicLayout.jsx'
import { Routes, Route } from 'react-router-dom'

describe('LandingPage', () => {
  it('renders the four city service overviews', () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: /smart street lights/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /smart gardens/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /smart parking/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /women safety/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /create citizen account/i })).toHaveAttribute(
      'href',
      '/register',
    )
  })
})
