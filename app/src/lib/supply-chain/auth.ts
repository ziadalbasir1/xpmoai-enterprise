import {decode} from 'next-auth/jwt'
import type {NextRequest} from 'next/server'
import {getSessionUser} from '@/lib/sessionUser'

export type SupplyChainUser={id:string;role:string}
const COOKIE_NAMES=['__Secure-next-auth.session-token','__Host-next-auth.session-token','next-auth.session-token']

export async function supplyChainUser(req:NextRequest):Promise<SupplyChainUser|null>{
 if(process.env.APP_ENV!=='development'){
  const user=await getSessionUser(req)
  return user?{id:String(user.id),role:user.role}:null
 }
 for(const name of COOKIE_NAMES){
  const token=req.cookies.get(name)?.value
  if(!token||!process.env.NEXTAUTH_SECRET)continue
  try{
   const decoded=await decode({token,secret:process.env.NEXTAUTH_SECRET})
   if(decoded?.email&&decoded.id)return{id:String(decoded.id),role:String(decoded.role||'viewer')}
  }catch{}
 }
 return null
}

export function canWriteSupplyChain(user:SupplyChainUser){return['admin','reviewer'].includes(user.role)}

