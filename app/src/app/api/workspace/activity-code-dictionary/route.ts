import {NextRequest,NextResponse} from 'next/server'
import ExcelJS from 'exceljs'
import {getSessionUser} from '@/lib/sessionUser'
import {getBridgeConfig} from '@/lib/liveBridgeConfig'

export const runtime='nodejs'
export const dynamic='force-dynamic'

type DictionaryRow={actv_code_type_id:number;actv_code_type:string;actv_short_len:number|null;actv_code_id:number|null;actv_code_name:string|null;short_name:string|null}

export async function GET(req:NextRequest){
 const user=await getSessionUser(req)
 if(!user)return NextResponse.json({error:'Not authenticated'},{status:401})
 try{
  const bridge=getBridgeConfig()
  const response=await fetch(`${bridge.url}/api/pipeline/global-code-types`,{headers:bridge.headers,cache:'no-store',signal:AbortSignal.timeout(20000)})
  const data=await response.json()
  if(!response.ok)throw new Error(data.error||'Unable to read the existing Primavera dictionary')
  const rows=(data.types||[] as DictionaryRow[]).filter((row:DictionaryRow)=>row.actv_code_type?.toLowerCase().startsWith('0z'))
  const workbook=new ExcelJS.Workbook()
  workbook.creator='XPMO AI';workbook.created=new Date()
  const summary=workbook.addWorksheet('Dictionary Types',{views:[{state:'frozen',ySplit:1}]})
  summary.columns=[{header:'Code Type ID',key:'typeId',width:16},{header:'Code Type',key:'type',width:32},{header:'Short Length',key:'shortLength',width:16},{header:'Value Count',key:'valueCount',width:16}]
  const grouped=new Map<string,{typeId:number;type:string;shortLength:number|null;valueCount:number}>()
  for(const row of rows){const key=String(row.actv_code_type_id);const item=grouped.get(key)||{typeId:row.actv_code_type_id,type:row.actv_code_type,shortLength:row.actv_short_len,valueCount:0};if(row.actv_code_id!=null)item.valueCount+=1;grouped.set(key,item)}
  summary.addRows([...grouped.values()])
  const values=workbook.addWorksheet('Dictionary Values',{views:[{state:'frozen',ySplit:1}]})
  values.columns=[{header:'Code Type ID',key:'typeId',width:16},{header:'Code Type',key:'type',width:32},{header:'Code Value ID',key:'valueId',width:18},{header:'Short Name',key:'shortName',width:24},{header:'Value Name',key:'valueName',width:48}]
  values.addRows(rows.filter((row:DictionaryRow)=>row.actv_code_id!=null).map((row:DictionaryRow)=>({typeId:row.actv_code_type_id,type:row.actv_code_type,valueId:row.actv_code_id,shortName:row.short_name,valueName:row.actv_code_name})))
  for(const sheet of [summary,values]){sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:sheet.columnCount}};sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF0E2841'}};sheet.getRow(1).alignment={vertical:'middle'};sheet.getRow(1).height=24}
  const buffer=await workbook.xlsx.writeBuffer()
  const date=new Date().toISOString().slice(0,10)
  return new NextResponse(Buffer.from(buffer),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename="XPMO_Existing_P6_Dictionary_${date}.xlsx"`,'Cache-Control':'no-store'}})
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Unable to download dictionary'},{status:503})}
}
