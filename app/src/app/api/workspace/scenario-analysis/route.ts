import {NextRequest,NextResponse} from 'next/server'
import {getSessionUser} from '@/lib/sessionUser'

export const runtime='nodejs'
export const maxDuration=60

const MAX_FILE_BYTES=50*1024*1024
const MAX_TEXT_CHARS=250_000

function decodeXml(value:string){
 return value.replace(/<w:tab\s*\/>/g,'\t').replace(/<w:br\s*\/>/g,'\n').replace(/<\/w:p>/g,'\n').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/[ \t]+/g,' ').replace(/\n\s+/g,'\n').trim()
}

async function extractText(file:File){
 const name=file.name.toLowerCase()
 const buffer=Buffer.from(await file.arrayBuffer())
 if(/\.(txt|md|csv|tsv|json)$/.test(name))return buffer.toString('utf8').slice(0,MAX_TEXT_CHARS)
 if(name.endsWith('.docx')){
  const AdmZip=(await import('adm-zip')).default
  const xml=new AdmZip(buffer).getEntry('word/document.xml')?.getData().toString('utf8')
  if(!xml)throw new Error('The Word document does not contain readable document text.')
  return decodeXml(xml).slice(0,MAX_TEXT_CHARS)
 }
 if(name.endsWith('.xlsx')){
  const ExcelJS=(await import('exceljs')).default
  const workbook=new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0])
  const lines:string[]=[]
  workbook.eachSheet(sheet=>sheet.eachRow(row=>{
   const values=Array.isArray(row.values)?row.values.slice(1):[]
   lines.push(values.map(value=>typeof value==='object'?JSON.stringify(value):String(value??'')).join(' | '))
  }))
  return lines.join('\n').slice(0,MAX_TEXT_CHARS)
 }
 if(name.endsWith('.pdf')){
  const [{PDFParse},{getPath}]=await Promise.all([import('pdf-parse'),import('pdf-parse/worker')])
  PDFParse.setWorker(getPath())
  const parser=new PDFParse({data:buffer})
  try{
   const result=await parser.getText()
   const text=result.text.trim()
   if(!text)throw new Error('No selectable text was found. This appears to be a scanned/image-only PDF and requires OCR before analysis.')
   return text.slice(0,MAX_TEXT_CHARS)
  }finally{await parser.destroy()}
 }
 throw new Error('Unsupported document type. Use .pdf, .docx, .txt, .md, .csv, .tsv, .json, or .xlsx.')
}

const categories={
 objectives:['objective','purpose','aim','goal','outcome','benefit','vision','strategic'],
 scope:['scope','deliverable','facility','asset','work package','service','requirement','capacity'],
 schedule:['schedule','duration','milestone','deadline','completion','commencement','phase','programme','timeline'],
 financial:['cost','budget','capex','opex','investment','revenue','funding','sar','usd','aed','million','billion'],
 risks:['risk','threat','hazard','uncertain','delay','shortage','escalation','dependency','challenge'],
 constraints:['constraint','limit','restriction','mandatory','shall','must','approval','permit','regulatory'],
 stakeholders:['stakeholder','sponsor','client','authority','contractor','operator','owner','ministry','department'],
 decisions:['decision','recommend','option','alternative','approve','selected','preferred','governance'],
} as const

function unique(items:string[],limit:number){return [...new Set(items.map(item=>item.trim()).filter(item=>item.length>12))].slice(0,limit)}
function analyseText(text:string){
 const clean=text.replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim()
 const words=clean?clean.split(/\s+/).length:0
 const candidates=unique((clean.match(/[^.!?\n]+[.!?]?/g)||[]).map(item=>item.trim()).filter(item=>item.length<=500),250)
 const findings=Object.fromEntries(Object.entries(categories).map(([category,keywords])=>[category,unique(candidates.filter(sentence=>keywords.some(keyword=>sentence.toLowerCase().includes(keyword))),6)]))
 const numbers=unique(candidates.filter(sentence=>/(?:SAR|USD|AED|£|\$|€|%|million|billion|\b\d{1,4}\s*(?:day|week|month|year|km|m2|m²|MW|MVA|unit|bed)s?\b)/i.test(sentence)),10)
 const dates=unique(candidates.filter(sentence=>/(?:\b(?:19|20)\d{2}\b|\b\d{1,2}[\/-]\d{1,2}[\/-](?:\d{2}|\d{4})\b|January|February|March|April|May|June|July|August|September|October|November|December)/i.test(sentence)),8)
 const gaps=[]
 if(!findings.objectives.length)gaps.push('A clear, measurable objective was not identified.')
 if(!findings.scope.length)gaps.push('Scope and deliverables are not sufficiently defined.')
 if(!findings.schedule.length&&!dates.length)gaps.push('No reliable programme dates or duration were identified.')
 if(!findings.financial.length)gaps.push('No investment envelope, CAPEX, OPEX, or funding basis was identified.')
 if(!findings.risks.length)gaps.push('The document does not contain a structured risk statement.')
 if(!findings.stakeholders.length)gaps.push('Sponsor, owner, approving authority, or other stakeholders are unclear.')
 const summary=unique([...findings.objectives,...findings.scope,...numbers,...candidates],8).slice(0,6)
 return {characters:clean.length,words,summary:summary.join(' ').slice(0,1800)||'No readable text was found.',analysis:{findings,numbers,dates,gaps}}
}

export async function POST(req:NextRequest){
 const user=await getSessionUser(req)
 if(!user)return NextResponse.json({error:'Not authenticated. Please sign in again.'},{status:401})
 try{
  const form=await req.formData()
  const files=form.getAll('files').filter((item):item is File=>item instanceof File)
  if(!files.length)return NextResponse.json({error:'Choose at least one document.'},{status:400})
  if(files.length>10)return NextResponse.json({error:'Upload no more than 10 documents at a time.'},{status:400})
  const results=[]
  for(const file of files){
   if(file.size>MAX_FILE_BYTES){results.push({name:file.name,size:file.size,status:'error',error:'File exceeds the 50 MB limit.'});continue}
   try{const text=await extractText(file);results.push({name:file.name,size:file.size,status:'processed',...analyseText(text)})}
   catch(error){results.push({name:file.name,size:file.size,status:'error',error:error instanceof Error?error.message:'Document could not be read.'})}
  }
  const processed=results.filter(result=>result.status==='processed')
  return NextResponse.json({ok:processed.length>0,processed:processed.length,failed:results.length-processed.length,files:results})
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Document analysis failed.'},{status:500})}
}
