import { NextRequest,NextResponse } from 'next/server'
import { apiV13User,canWriteV13,readV13Store,writeV13Store } from '@/lib/v13Store'
import { makeReportingWorkbook,parseReportingWorkbook } from '@/lib/v13Workbook'
export const runtime='nodejs'
export const dynamic='force-dynamic'

export async function GET(req:NextRequest){
  const user=await apiV13User(req);if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
  const kind=new URL(req.url).searchParams.get('kind')||'template';if(!['template','current'].includes(kind))return NextResponse.json({error:'Use kind=template or kind=current.'},{status:400})
  try{const data=await readV13Store(),buffer=await makeReportingWorkbook(data,kind==='current'),filename=`XPMOAI_${kind==='current'?'Current_Register':'Reporting_Template'}_DEMO.xlsx`;return new NextResponse(buffer as BodyInit,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'no-store'}})}catch{return NextResponse.json({error:'Unable to create the reporting workbook.'},{status:500})}
}

export async function POST(req:NextRequest){
  const user=await apiV13User(req);if(!user)return NextResponse.json({error:'Not authenticated'},{status:401});if(!canWriteV13(user))return NextResponse.json({error:'Reviewer or admin access is required to validate and import.'},{status:403})
  try{
    const form=await req.formData(),file=form.get('file');if(!(file instanceof File))return NextResponse.json({error:'Choose an .xlsx workbook first.'},{status:400})
    if(file.size>15*1024*1024)return NextResponse.json({error:'Workbook exceeds the 15 MB upload limit.'},{status:413})
    if(!file.name.toLowerCase().endsWith('.xlsx'))return NextResponse.json({error:'Only .xlsx workbooks are supported.'},{status:415})
    const current=await readV13Store(),result=await parseReportingWorkbook(Buffer.from(await file.arrayBuffer()),current)
    if(result.errors.length)return NextResponse.json({valid:false,imported:false,errors:result.errors.slice(0,300),errorCount:result.errors.length},{status:422})
    const projectIds=Array.from(new Set(result.updates.map((row)=>row.projectId).filter(Boolean)))
    result.data.audit.unshift({
      id:`AUD-${Date.now()}`,
      at:new Date().toISOString(),
      user:user.email,
      action:'EXCEL_IMPORT',
      entity:'reporting-workbook',
      recordId:file.name,
      detail:{updatedRows:result.updates.length,workbook:file.name,projectIds},
    })
    await writeV13Store(result.data)
    return NextResponse.json({valid:true,imported:true,importedRows:result.updates.length,errors:[],message:'Workbook validated and imported into the isolated demo reporting store. Live P6 tables were not changed.'})
  }catch(error){return NextResponse.json({valid:false,imported:false,errors:[],error:error instanceof Error?error.message:'Unable to validate the workbook.'},{status:400})}
}
