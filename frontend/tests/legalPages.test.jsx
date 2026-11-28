import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { PrivacyPolicyPage } from '../src/pages/legal/PrivacyPolicyPage.jsx';
import { TermsPage } from '../src/pages/legal/TermsPage.jsx';

describe('Frontend Phase 18 Legal Compliance Pages', () => {
  it('renders Privacy Policy and Terms of Service with tenant governance disclosures', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <PrivacyPolicyPage />
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();
    expect(screen.getByText(/Multi-Tenant Data Isolation/i)).toBeInTheDocument();

    render(
      <MemoryRouter>
        <ThemeProvider>
          <TermsPage />
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Terms of Service' })).toBeInTheDocument();
    expect(screen.getByText(/AI Governance & Human Review/i)).toBeInTheDocument();
  });
});
