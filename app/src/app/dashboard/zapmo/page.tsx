'use client'
// Renamed: ZAPMO was an example name. The page now lives at /dashboard/executive.
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function ZapmoRedirect() {
  const router = useRouter()
  useEffect(() => { router.replace('/dashboard/executive') }, [router])
  return null
}
