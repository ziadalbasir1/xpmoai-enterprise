import fs from 'node:fs/promises'
import path from 'node:path'
import {NextRequest,NextResponse} from 'next/server'
import {getSessionUser} from '@/lib/sessionUser'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const outputDir=path.join(process.cwd(),'outputs','xpmo-up-phase-review')
const workbookFileName='XPMO_UP_EPC_Phase_Discipline_Review.xlsx'
const workbookPath=path.join(outputDir,workbookFileName)
const dataPath=path.join(outputDir,'phase-review-data.json')

export async function POST(req:NextRequest){
 const user=await getSessionUser(req)
 if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
 try{const data=JSON.parse(await fs.readFile(dataPath,'utf8'));await fs.access(workbookPath);return NextResponse.json({ready:true,readOnly:true,fileName:workbookFileName,downloadUrl:'/api/workspace/phase-review-workbook',generatedAt:data.generatedAt,...data.summary})}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:'The review workbook is not ready.'},{status:503})}
}

export async function GET(req:NextRequest){
 const user=await getSessionUser(req)
 if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
 try{const buffer=await fs.readFile(workbookPath);return new NextResponse(buffer,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename="${workbookFileName}"`,'Content-Length':String(buffer.length),'Cache-Control':'no-store'}})}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:'The review workbook is not ready.'},{status:503})}
}
