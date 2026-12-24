import {env} from 'cloudflare:workers'
import {z} from 'zod'
export function safe(s:string){
 try{const u=new URL(s);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname)&&!/(^|\.)(local|internal|localhost|home|invalid|test|arpa)$/.test(u.hostname)}catch{return false}
}
const url=z.string().max(4096).refine(safe,'Use a public HTTPS product link')
const money=z.number().finite().min(0).max(9999999).nullable()
const item=z.object({name:z.string().trim().min(1).max(400),url:url.or(z.literal('')),price:money,shipping:money,notes:z.string().max(4000),offers:z.array(z.object({url,total:money,checked:z.string().date()})).max(12),bought:z.string().date().or(z.literal('')),checked:z.string().date()})
export async function action(a:any){
 const db=env.DB!
 if(a.op==='list')return (await db.prepare('select * from records order by rowid desc').all<any>()).results.map(r=>({...JSON.parse(r.body),id:r.id,rev:r.rev}))
 const id=z.string().uuid().or(z.literal('budget')).parse(a.id||crypto.randomUUID())
 const rev=z.number().int().nonnegative().parse(a.rev??0)
 let q
 if(a.op==='delete'&&id!=='budget')q=db.prepare('delete from records where id=? and rev=?').bind(id,rev)
 else if(a.op==='save'){
 const value=id==='budget'?z.object({income:z.number().positive().max(9999999),limit:money}).refine(v=>(v.limit||0)<=v.income,'Allowance exceeds income').parse(a):item.parse(a)
 const body=JSON.stringify(value)
 q=rev?db.prepare('update records set body=?,rev=rev+1 where id=? and rev=?').bind(body,id,rev):db.prepare('insert or ignore into records values(?,?,1)').bind(id,body)
 }else throw Error('Unknown action')
 if(!(await q.run()).meta.changes)throw Error('This entry changed. Refresh and retry.')
 return {id,rev:rev+1}
}
export async function extract(link:string){
 let path=url.parse(link)
 for(let i=0;i<5;i++){
 const r=await fetch(path,{redirect:'manual',signal:AbortSignal.timeout(6500),headers:{Accept:'text/html','Accept-Language':'de-DE,de;q=0.8'}})
 if(r.status>=300&&r.status<400&&r.headers.has('location')){path=url.parse(new URL(r.headers.get('location')!,path).href);continue}
 if(!r.ok||!r.body)break
 const reader=r.body.getReader(),dec=new TextDecoder()
 let html=''
 while(html.length<2200000){const {done,value}=await reader.read();if(done)break;html+=dec.decode(value,{stream:true})}
 void reader.cancel()
 const meta:any={}
 for(const [tag] of html.matchAll(/<meta\s[^>]{1,2048}>/gi)){
 const attrs=Object.fromEntries(Array.from(tag.matchAll(/([\w-]+)\s*=\s*(["'])(.*?)\2/g),m=>[m[1].toLowerCase(),m[3]]));meta[attrs.property||attrs.name||attrs.itemprop]=attrs.content
 }
 let product:any={}
 for(const [,json] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){
 try{const obj=JSON.parse(json);const p=[].concat(obj['@graph']||obj).find((v:any)=>[v?.['@type']].flat().includes('Product'));if(p){product=p;break}}catch{}
 }
 const offer=[product.offers].flat()[0]||{}
 const name=String(product.name||meta['og:title']||html.match(/<title[^>]*>([^<]+)/i)?.[1]||'').replace(/&amp;/g,'&').trim().slice(0,400)
 const price=Number(String(offer.price??meta['product:price:amount']??meta.price).replace(',','.'))
 const currency=offer.priceCurrency||meta['product:price:currency']||meta.priceCurrency
 if(!name||/captcha|access denied|just a moment|robot check/i.test(name))break
 return {name,price:currency==='EUR'&&price>0?price:null}
 }
 throw Error('No product details found')
}
