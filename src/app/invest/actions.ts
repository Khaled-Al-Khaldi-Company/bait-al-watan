'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {getAdminSessionId} from '@/lib/admin-session';
import prisma from '@/lib/prisma';

const amount=z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).refine(x=>Number(x)>0);
const field=z.string().trim().min(1).max(120);
const dates=z.string().date();
export async function record(form:FormData){
 const actor=await getAdminSessionId();
 if(!actor) redirect('/login');
 const f=Object.fromEntries(form);
 let project=String(f.project||''), tab='timeline',status='ok';
 try{
  const id=z.string().uuid().parse(f.key);
  const subject=field.parse(f.subject);
  const day=dates.parse(f.day);
  const detail=z.string().trim().max(1500).parse(f.detail||'');
  await prisma.$transaction(async tx=>{
   if((await tx.user.findUnique({where:{id:actor},select:{role:true}}))?.role!=='ADMIN')throw Error();
   let category=z.enum(['NEW','STEP','UNIT','OFFER','CONTRACT','NOTE','DECISION','DUE']).parse(f.category);
   if(category==='NEW'){
    const city=field.parse(f.city);
    const area=Number(amount.parse(f.area));
    const owners=Object.entries(f).filter(([k,v])=>k.startsWith('share_')&&Number(v)>0).map(([k,v])=>({userId:k.slice(6),percentage:Number(amount.parse(v))}));
    if(!owners.length||owners.reduce((n,p)=>n+Math.round(p.percentage*100),0)!==10000) throw Error('shares');
    const p=await tx.project.create({data:{id,name:subject,location:city,plotArea:area,startDate:new Date(day),status:'UNDER_STUDY',
     participations:{create:owners},users:{connect:owners.map(o=>({id:o.userId}))},
     phases:{create:['الدراسة','التقديم','التخصيص','الاستلام','ما بعد الاستلام'].map((name,i)=>({name:'مرحلة '+name,order:i+1,status:i?'PENDING':'ACTIVE'}))}}});
    project=p.id;
    await tx.$executeRaw`insert into investment.asset(project_id,label,city,area) values (${project},${subject},${city},${area})`;
    category='STEP';
   }
   const asset=await tx.project.findUniqueOrThrow({where:{id:project}});
   await tx.$executeRaw`insert into investment.asset(project_id,label,city,area) values (${project},${asset.name.trim()},${asset.location||'غير محدد'},${asset.plotArea||null}) on conflict do nothing`;
   if(category==='DUE'){
    tab='finance';
    await tx.obligation.create({data:{id,projectId:project,title:subject+' · جنيه مصري',amount:Number(amount.parse(f.price)),dueDate:new Date(day),type:'AUTHORITY_DUE_EGP'}});
    return;
   }
   const priced=category==='OFFER'||category==='CONTRACT';
   const currency=priced?z.enum(['USD','EGP','SAR']).parse(f.currency):null;
   const minor=priced?BigInt(Math.round(Number(amount.parse(f.price))*100)):null;
   if(priced&&!f.unit)throw Error();
   const unit=priced&&f.unit!=='land'?z.string().uuid().parse(f.unit):null;
   const list=await tx.$queryRaw<{id:string;category:string;unit:string|null}[]>`select id::text,category,unit_id::text as unit from investment.event where project_id=${project} and category in ('UNIT','CONTRACT')`;
   if(unit&&!list.some(u=>u.id===unit&&u.category==='UNIT'))throw Error();
   if((priced||category==='UNIT')&&list.some(u=>u.category==='CONTRACT'&&(!u.unit||(priced&&(!unit||u.unit===unit)))))throw Error('sold');
   const stage=category==='CONTRACT'?await tx.projectStage.create({data:{projectId:project,name:subject,kind:'SALE',currency:currency!,status:'ACTIVE',notes:detail,targetDate:new Date(day)}}):null;
   await tx.$executeRaw`insert into investment.event(id,project_id,actor,category,subject,detail,event_date,amount_minor,currency,stage_id,unit_id)
    values(${id}::uuid,${project},${actor},${category},${subject},${detail},${day}::date,${minor},${currency},${stage?.id??null},${unit}::uuid)`;
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:15000});
 }catch(e){status=e instanceof Error&&['sold','shares'].includes(e.message)?e.message:'failed';project=String(f.project||'')}
 revalidatePath('/invest');
 redirect('/invest?'+new URLSearchParams({project,tab,status}));
}
