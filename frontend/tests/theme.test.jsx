import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from '../src/contexts/ThemeContext.jsx';
import { AuthProvider } from '../src/contexts/AuthContext.jsx';
import { ThemeSwitcher } from '../src/components/ui/ThemeSwitcher.jsx';
import { authService } from '../src/services/authService.js';

describe('Alpha Official Light & Dark Themes', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
  });

  it('defines official #1A1A1A Dark theme and warm blueprint paper Light theme tokens in index.css', () => {
    const cssPath = path.resolve(process.cwd(), 'src/styles/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    // Light Theme (warm off-white paper canvas, pure white surface, grey-blue borders, charcoal ink, muted blue accent)
    expect(css).toContain('--bg-canvas: #f4f1ea;');
    expect(css).toContain('--bg-surface: #ffffff;');
    expect(css).toContain('--border-default: #d5dde5;');
    expect(css).toContain('--text-primary: #1f242b;');
    expect(css).toContain('--accent-primary: #3d5e8c;');

    // Dark Theme (#1A1A1A primary canvas, lighter #232323 surfaces, white & muted grey typography)
    expect(css).toContain('--bg-canvas: #1a1a1a;');
    expect(css).toContain('--bg-surface: #232323;');
    expect(css).toContain('--text-primary: #ffffff;');
    expect(css).toContain('--text-muted: #a0a0a0;');
  });

  it('persists Light/Dark choice across remounts and preserves explicit choice on AuthProvider refresh', async () => {
    const { unmount } = render(
      <ThemeProvider>
        <ThemeSwitcher showSystemOption />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme_preference')).toBe('dark');
    unmount();

    const refreshSpy = vi.spyOn(authService, 'refresh').mockResolvedValue({
      data: {
        accessToken: 'tok1',
        sessionId: 's1',
        user: {
          id: 'u1',
          name: 'Alex Rivera',
          email: 'demo@alpha.local',
          preferences: { theme: 'system' },
        },
      },
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <ThemeSwitcher />
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => expect(refreshSpy).toHaveBeenCalled());
    // Must retain user's chosen 'dark' preference rather than resetting back to 'system'
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('theme_preference')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: /switch to light mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('theme_preference')).toBe('light');

    refreshSpy.mockRestore();
  });
});
