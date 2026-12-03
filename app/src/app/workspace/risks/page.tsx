import {redirect} from 'next/navigation'
import {requireWorkspacePage} from '@/lib/page-access/server'
export default async function RiskRegisterPage(){await requireWorkspacePage('risks');redirect('/dashboard/risk?tab=register')}
