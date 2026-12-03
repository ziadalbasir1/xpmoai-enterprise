import PortfolioCommandCenter from '@/components/workspace/PortfolioCommandCenter'
import CommandCenterOverview from '@/components/workspace/CommandCenterOverview'
import {requireWorkspacePage} from '@/lib/page-access/server'
export default async function PortfolioPage(){await requireWorkspacePage('portfolio');return <><CommandCenterOverview/><div id="portfolio-analysis"><PortfolioCommandCenter/></div></>}
