'use client'
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import en from '@/locales/en.json'
import ar from '@/locales/ar.json'
import fr from '@/locales/fr.json'
import es from '@/locales/es.json'

// ─── Types ────────────────────────────────────────────────────────────────────

export type Lang = 'en' | 'ar' | 'fr' | 'es'

const LOCALES: Record<Lang, Record<string, unknown>> = { en, ar, fr, es }

const STORAGE_KEY = 'xpmoai_lang'

// ─── Auto-detect from browser ─────────────────────────────────────────────────

function detectLang(): Lang {
  if (typeof window === 'undefined') return 'en'
  const saved = localStorage.getItem(STORAGE_KEY) as Lang | null
  if (saved && ['en', 'ar', 'fr', 'es'].includes(saved)) return saved
  const browser = navigator.language?.toLowerCase() ?? 'en'
  if (browser.startsWith('ar')) return 'ar'
  if (browser.startsWith('fr')) return 'fr'
  if (browser.startsWith('es')) return 'es'
  return 'en'
}

// ─── Nested key lookup — supports "nav.portfolioOverview" ─────────────────────

function lookup(obj: Record<string, unknown>, key: string): string {
  const parts = key.split('.')
  let cur: unknown = obj
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return key
    cur = (cur as Record<string, unknown>)[part]
  }
  if (typeof cur === 'string') return cur
  return key // fallback: return key as-is
}

// ─── Context ──────────────────────────────────────────────────────────────────

interface I18nCtx {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: string, fallback?: string) => string
  isRtl: boolean
}

const LanguageContext = createContext<I18nCtx>({
  lang: 'en',
  setLang: () => {},
  t: (k) => k,
  isRtl: false,
})

// ─── Provider ─────────────────────────────────────────────────────────────────

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en')
  const [mounted, setMounted] = useState(false)

  // On mount: detect language and apply dir/font
  useEffect(() => {
    const detected = detectLang()
    setLangState(detected)
    applyDir(detected)
    setMounted(true)
  }, [])

  const applyDir = (l: Lang) => {
    const html = document.documentElement
    if (l === 'ar') {
      html.dir = 'rtl'
      html.lang = 'ar'
    } else {
      html.dir = 'ltr'
      html.lang = l
    }
  }

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    localStorage.setItem(STORAGE_KEY, l)
    applyDir(l)
  }, [])

  const t = useCallback((key: string, fallback?: string): string => {
    const dict = LOCALES[lang] as Record<string, unknown>
    const val = lookup(dict, key)
    // If key not found in current lang, fall back to English
    if (val === key && lang !== 'en') {
      const enVal = lookup(LOCALES['en'] as Record<string, unknown>, key)
      return enVal !== key ? enVal : (fallback ?? key)
    }
    return val !== key ? val : (fallback ?? key)
  }, [lang])

  const isRtl = lang === 'ar'

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, isRtl }}>
      {children}
    </LanguageContext.Provider>
  )
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useTranslation() {
  return useContext(LanguageContext)
}

// ─── Language metadata ────────────────────────────────────────────────────────

export const LANGUAGES: { code: Lang; name: string; nativeName: string; flag: string }[] = [
  { code: 'en', name: 'English',  nativeName: 'English',  flag: '🇬🇧' },
  { code: 'ar', name: 'Arabic',   nativeName: 'العربية',  flag: '🇸🇦' },
  { code: 'fr', name: 'French',   nativeName: 'Français', flag: '🇫🇷' },
  { code: 'es', name: 'Spanish',  nativeName: 'Español',  flag: '🇪🇸' },
]
