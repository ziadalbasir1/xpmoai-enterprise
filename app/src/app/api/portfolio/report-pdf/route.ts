import {NextRequest,NextResponse} from 'next/server'
import {getSessionUser} from '@/lib/sessionUser'
import {createPortfolioPdf,type PortfolioReportKind} from '@/lib/portfolioPdf'
import type {WeeklyReportResponse} from '@/lib/weeklyReportTypes'

export const runtime='nodejs'
export const dynamic='force-dynamic'

export async function POST(req:NextRequest){
 const user=await getSessionUser(req)
 if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
 try{
  const body=await req.json() as {kind?:PortfolioReportKind;report?:WeeklyReportResponse}
  if(!body.report||!['weekly-pm','monthly-executive'].includes(body.kind||''))return NextResponse.json({error:'A valid report and report type are required.'},{status:400})
  const pdf=await createPortfolioPdf(body.report,body.kind!)
  const stamp=(body.report.meta.dataDate||new Date().toISOString().slice(0,10)).replace(/[^0-9-]/g,'')
  const name=`XPMO_${body.kind==='weekly-pm'?'Weekly_PM':'Monthly_Executive'}_${stamp}.pdf`
  return new NextResponse(new Uint8Array(pdf),{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${name}"`,'Cache-Control':'no-store'}})
 }catch(error){console.error('[Portfolio PDF]',error);return NextResponse.json({error:'The PDF report could not be generated.'},{status:500})}
}
