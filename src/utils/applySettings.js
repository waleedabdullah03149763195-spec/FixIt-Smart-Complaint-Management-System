/**
 * Apply saved account settings to the whole app:
 * theme (light / dark / system), density, reduced animations, language.
 * Called on login/session restore and live from the Settings page.
 */
export function applySettings(settings = {}) {
  if (typeof document === 'undefined') return
  const root = document.documentElement

  const theme = settings.theme || 'light'
  const resolved =
    theme === 'system'
      ? window.matchMedia?.('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme
  root.dataset.theme = resolved === 'dark' ? 'dark' : 'light'
  root.dataset.density = settings.density === 'compact' ? 'compact' : 'comfortable'
  root.classList.toggle('reduced-animations', Boolean(settings.reducedAnimations))
  if (settings.language) {
    root.lang = settings.language
    root.dir = settings.language.startsWith('ur') ? 'rtl' : 'ltr'
  }
}
