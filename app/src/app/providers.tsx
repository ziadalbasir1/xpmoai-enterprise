'use client'
import { SessionProvider } from 'next-auth/react'
import { ThemeProvider } from '../lib/theme-context'
import { DataSourceProvider } from '../lib/datasource-context'
import { LanguageProvider } from '../lib/i18n'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider>
        <DataSourceProvider>
          <LanguageProvider>{children}</LanguageProvider>
        </DataSourceProvider>
      </ThemeProvider>
    </SessionProvider>
  )
}
