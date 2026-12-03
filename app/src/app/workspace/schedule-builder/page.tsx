import {requireWorkspacePage} from '@/lib/page-access/server'
import EnterpriseScheduleBuilder from '@/components/workspace/EnterpriseScheduleBuilder'
export default async function ScheduleBuilderPage(){await requireWorkspacePage('schedule-builder');return <EnterpriseScheduleBuilder/>}
