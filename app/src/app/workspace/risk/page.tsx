import {redirect} from 'next/navigation'
import {requireWorkspacePage} from '@/lib/page-access/server'

export default async function WorkspaceRiskPage(){
  await requireWorkspacePage('risk')
  redirect('/dashboard/risk')
}
