import {NextRequest,NextResponse} from 'next/server'
import {getServerSession} from 'next-auth'
import {authOptions} from '@/lib/authOptions'
import {buildScheduleXer,safeXerFileName,type ScheduleXerPayload} from '@/lib/scheduleXerExport'
export const runtime='nodejs'
export async function POST(req:NextRequest){
 const session=await getServerSession(authOptions);if(!session?.user?.email)return NextResponse.json({error:'Not authenticated. Please refresh the page or sign in again.'},{status:401})
 try{const body=await req.json() as ScheduleXerPayload;if(!body?.project?.code||!body.project.name||!body.activities?.length)return NextResponse.json({error:'Project identity and at least one activity are required.'},{status:400});return new NextResponse(buildScheduleXer(body),{headers:{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${safeXerFileName(body.project.code)}_Enterprise_Schedule.xer"`}})}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Unable to generate XER.'},{status:500})}
}
