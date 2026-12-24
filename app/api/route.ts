import {action,extract} from '../data'
export async function POST(r:Request){
 try{if(r.headers.get('x-savvy')!=='1')throw Error('Invalid request')
 const a=await r.json() as any
 return Response.json(a.op==='extract'?await extract(a.url):await action(a))
 }catch(e:any){return Response.json({error:e.issues?.[0]?.message||e.message},{status:400})}
}
