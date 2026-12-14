import {getServerSession} from 'next-auth';
import {redirect} from 'next/navigation';
import {Prisma} from '@prisma/client';
import {authOptions} from '@/lib/auth';
import prisma from '@/lib/prisma';

type Event={id:string;category:string;subject:string;detail:string;day:string;amount:bigint|null;currency:string|null;stage:string|null;unit:string|null};
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Cairo'}).format(new Date());
export function windowOf(period:string,quarter:boolean){
 const [year,m]=period.split('-').map(Number);
 const start=quarter?Math.floor((m-1)/3)*3:m-1;
 const date=(offset:number)=>new Date(Date.UTC(year,start+offset,1)).toISOString().slice(0,10);
 return {first:date(0),end:date(quarter?3:1),last:new Date(Date.parse(date(quarter?3:1))-86400000).toISOString().slice(0,10)};
}
export async function loadInvestment(requested:string,period:string,quarter:boolean){
 const session=await getServerSession(authOptions);
 const id=(session?.user as {id?:string})?.id;
 if(!id)redirect('/login?callbackUrl=/invest');
 const {first,end,last}=windowOf(period,quarter);
 return prisma.$transaction(async tx=>{
  const actor=await tx.user.findUniqueOrThrow({where:{id},select:{role:true,name:true}});
  const admin=actor.role==='ADMIN';
  const projects=await tx.project.findMany({where:admin?{}:{participations:{some:{userId:id}}},orderBy:{createdAt:'asc'},
   select:{id:true,name:true,location:true,plotArea:true,status:true,participations:{where:admin?{}:{userId:id},select:{userId:true,percentage:true,user:{select:{name:true}}}},
    phases:{select:{name:true,status:true,tasks:{where:{isCompleted:false},select:{title:true}}},orderBy:{order:'asc'}},
    obligations:{where:{status:{not:'COMPLETED'}},orderBy:{dueDate:'asc'}},
    lifecycleStages:{orderBy:{createdAt:'asc'},select:{id:true,name:true,status:true,kind:true,targetDate:true,currency:true,budgetMinor:true,_count:{select:{files:true}},
      entries:{where:{reversal:null,reversesId:null},select:{amountMinor:true,kind:true}}}}
   }});
  const people=admin?await tx.user.findMany({select:{name:true,id:true},orderBy:{name:'asc'}}):[];
  if(!projects.length)return null;
  const ids=projects.map(p=>p.id);
  const assets=await tx.$queryRaw<{id:string;city:string;label:string;area:string|null;wallet:string;phase:string}[]>`select a.project_id as id,a.label,a.city,a.area::text,w.name as wallet,pr."phaseNumber" as phase from investment.asset a join public."Project" pr on pr.id=a.project_id left join public."Project" w on w.id=a.wallet_project where a.project_id in (${Prisma.join(ids)})`;
  const items=projects.map(p=>({...p,label:p.name,city:p.location,area:p.plotArea?.toString(),...assets.find(a=>a.id===p.id)}));
  const p=items.find(o=>o.id===requested)??items[0];
  const events=await tx.$queryRaw<Event[]>`select id::text,category,subject,detail,event_date::text as day,amount_minor as amount,currency,stage_id as stage,unit_id::text as unit from investment.event where project_id=${p.id} order by event_date desc,created_at desc`;
  const journals=await tx.$queryRaw<{id:string;currency:string;day:string;kind:string;amount:bigint;dr:string;cr:string;description:string}[]>`
    select j.id,j.currency,((j."postedAt" at time zone 'UTC') at time zone 'Africa/Cairo')::date::text as day,j.kind,j."amountMinor" as amount,
     case when d."projectId"=${p.id} then d.code else 'EXTERNAL' end as dr,
     case when c."projectId"=${p.id} then c.code else 'EXTERNAL' end as cr,
     case when ${admin} then j.description else '' end as description
    from public."JournalEntry" j join public."LedgerAccount" d on d.id=j."debitId" join public."LedgerAccount" c on c.id=j."creditId"
    where (d."projectId"=${p.id} or c."projectId"=${p.id}) and j.kind!='LEGACY' order by j."postedAt" desc,j.id`;
  const wallets=await tx.$queryRaw<{id:string;currency:string;balance:bigint}[]>`
   select a."projectId" as id,a.currency,sum(case when j."debitId"=a.id then j."amountMinor" else -j."amountMinor" end)::bigint as balance
   from public."LedgerAccount" a join public."JournalEntry" j on a.id in (j."debitId",j."creditId")
   where a.code='WALLET' and a."projectId" in (${Prisma.join(ids)}) group by 1,2`;
  const currencies=Array.from(new Set(journals.map(j=>j.currency)));
  const totals=currencies.map(currency=>{
    const rows=journals.filter(j=>j.currency===currency);
    const net=(code:string,until:string)=>rows.filter(j=>j.day<until).reduce((s,j)=>s+(j.dr===code?j.amount:j.cr===code?-j.amount:BigInt(0)),BigInt(0));
    const movements=rows.filter(j=>j.day>=first&&j.day<end);
    const flow=(key:'dr'|'cr')=>movements.reduce((s,j)=>s+(j[key]==='WALLET'?j.amount:BigInt(0)),BigInt(0));
    return {currency,opening:net('WALLET',first),closing:net('WALLET',end),incoming:flow('dr'),outgoing:flow('cr'),
      cost:net('PROPERTY_COST',end)-net('PROPERTY_COST',first),expense:net('PROJECT_EXPENSE',end)-net('PROJECT_EXPENSE',first),
      sales:net('SALE_COLLECTION',first)-net('SALE_COLLECTION',end)};
  });
  const opening=await tx.$queryRaw<{name:string;partner:string;pct:string;funding:string;advances:string;wallets:string;costs:string;pending:string}[]>`select u.name,o.partner,o.pct::text,o.funding::text,o.advances::text,o.wallets::text,(o.fees+o.expenses)::text costs,o.pending::text from investment.opening_summary o join public."User" u on u.id=o.partner where (${admin} or o.partner=${id}) order by o.pct desc,u.name`;
  return {opening,actor,admin,items,p,people,events,wallets,totals,first,last,end,entries:journals.filter(j=>j.day>=first&&j.day<end)};
 },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:15000});
}
