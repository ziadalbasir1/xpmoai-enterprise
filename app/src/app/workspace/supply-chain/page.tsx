import SupplyChainWorkspace from '@/components/supply-chain/SupplyChainWorkspace';import {requireWorkspacePage} from '@/lib/page-access/server';
export default async function SupplyChainPage(){await requireWorkspacePage('supply-chain');return <SupplyChainWorkspace/>}
