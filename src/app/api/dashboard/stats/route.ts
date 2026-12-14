import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
export const dynamic='force-dynamic';

export async function GET(){
  const role=(await getServerSession(authOptions))?.user as {role?:string}|undefined;
  if(!['ADMIN','VIEWER'].includes(role?.role||'')) return NextResponse.json({}, {status:403});
  const projects=await prisma.project.findMany({
    select:{id:true,name:true,status:true,location:true,
      phases:{where:{status:'COMPLETED',name:'مرحلة الاستلام'},select:{id:true}},
      lifecycleStages:{where:{status:'DONE',name:{startsWith:'استلام القطعة'}},select:{name:true}}
    },orderBy:{createdAt:'desc'}
  });
  const items=projects.map(({phases,lifecycleStages,...project})=>({
    ...project, received:phases.length>0||lifecycleStages.length>0,
    receipts:lifecycleStages.map(s=>s.name)
  }));
  return NextResponse.json({items,received:items.filter(p=>p.received).length},{headers:{'Cache-Control':'private, no-store'}});
}
