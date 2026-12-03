import {requireWorkspacePage} from '@/lib/page-access/server'
import NewDevelopmentScenarios from '@/components/workspace/NewDevelopmentScenarios'

export default async function DevelopmentPage(){
 await requireWorkspacePage('development')
 return <NewDevelopmentScenarios/>
}
