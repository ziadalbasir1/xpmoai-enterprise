import {requireWorkspacePage} from '@/lib/page-access/server'
import ActivityCodeInjectionWorkspace from '@/components/workspace/ActivityCodeInjectionWorkspace'

export default async function DataOrganizer(){
  await requireWorkspacePage('data-organizer')
  return <ActivityCodeInjectionWorkspace/>
}
