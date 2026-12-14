import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';


const batch='reconcile-20261214:';
const land='cmod5jeuj000042zaukxdkg4o';
const wallets=['cmon2ps2i00001hcgd4p5efpo','cmon2kwis0001q27kq99eeb2j'];
export async function reconcile(){
 return prisma.$transaction(async tx=>{
  const rows=await tx.transaction.findMany({where:{projectId:{in:[land,...wallets]}},orderBy:{id:'asc'},
    select:{id:true,userId:true,projectId:true,amount:true,type:true,purpose:true,date:true,project:{select:{name:true}}}});
  const prior=await tx.journalEntry.findMany({where:{requestId:{startsWith:batch}},select:{requestId:true,reversal:{select:{id:true}}}});
  const posted=new Set(prior.filter(x=>!x.reversal).map(x=>x.requestId));
  const plan=rows.map(t=>({
    ...t,minor:Math.round(Math.abs(t.amount)*100),posted:posted.has(batch+t.id),
    review:t.purpose.includes('103')?'اسم القطعة 103 داخل ملف 110':t.purpose.includes('بالريال')?'يلزم تأكيد عملة التحويل وقيمته بالدولار':''
  }));
  const openings=await tx.journalEntry.findMany({where:{kind:'OPENING',currency:'USD',reversal:null,debit:{projectId:{in:wallets}}},select:{amountMinor:true,debit:{select:{projectId:true}}}});
  const diffs=wallets.map(id=>{
    const opening=openings.filter(e=>e.debit.projectId===id).reduce((s,e)=>s+Number(e.amountMinor),0);
    const funding=plan.filter(t=>t.projectId===id&&t.type==='AUTHORITY_PAYMENT');
    return {name:funding[0]?.project.name,opening,recorded:funding.reduce((s,t)=>s+t.minor,0),held:funding.filter(t=>!t.posted).reduce((s,t)=>s+t.minor,0)};
  });
  return {count:rows.length,posted:plan.filter(t=>t.posted).length,diffs,
    unmatched:plan.filter(t=>!t.posted&&!t.review).length,
    review:plan.filter(t=>!t.posted&&t.review).map(x=>({id:x.id,reason:x.review,amount:x.amount,purpose:x.purpose}))};
 },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
}
