export interface BridgeGlobalCode {
  actv_code_type_id: number
  actv_code_type: string
  actv_short_len: number
  actv_code_id: number | null
  actv_code_name: string | null
  short_name: string | null
}

export async function globalCodeTypes(): Promise<{ types: BridgeGlobalCode[] }> {
  const base = process.env.BRIDGE_URL?.trim()
  const token = process.env.BRIDGE_TOKEN?.trim()
  if (!base || !token) {
    throw new Error('Live P6 Bridge requires BRIDGE_URL and BRIDGE_TOKEN environment variables.')
  }

  const url = new URL('/api/pipeline/global-code-types', base)
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(120_000),
  })
  if (!response.ok) {
    throw new Error(`Bridge returned HTTP ${response.status} for global code types.`)
  }
  return response.json() as Promise<{ types: BridgeGlobalCode[] }>
}
