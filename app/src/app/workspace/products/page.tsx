import ProductsCentre from '@/components/workspace/ProductsCentre'
import {requireWorkspacePage} from '@/lib/page-access/server'

export default async function ProductsPage(){
  await requireWorkspacePage('products')
  return <ProductsCentre/>
}
