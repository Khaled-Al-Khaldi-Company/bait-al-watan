'use client';
import Link from 'next/link';
import { useState } from 'react';
import { countdown } from '@/lib/countdown';
import s from '../reports.module.css';

const fmt=(v:number)=>v.toLocaleString('en-US',{maximumFractionDigits:2});
type Props={land:string;today:string;confirmed:boolean|null;wallet:number|null;
  partners:{name:string;pct:number}[];dues:{date:string;amount:number;partial:boolean}[]};

export default function Funding({land,today,confirmed,wallet,partners,dues}:Props){
  const [fx,setFx]=useState('');
  const [extras,setExtras]=useState<Record<string,string>>({});
  const [useWallet,setUseWallet]=useState(true);
  const available=wallet===null||confirmed===null?0:Math.max(0,wallet-(confirmed?0:34500));
  const rate=Number(fx)>0 && Number(fx)<10000?Number(fx):0;
  let cash=useWallet?Math.floor(available*rate*100)/100:0;
  const valid=partners.every(p=>p.pct>0)&&Math.abs(partners.reduce((v,p)=>v+p.pct,0)-100)<0.00001;
  let start=today;
  const rows=dues.map(d=>{
    const interest=Math.max(0,Number(extras[d.date])||0);
    const total=d.amount+interest;
    const used=Math.min(cash,total);
    cash-=used;
    const gap=total-used;
    let quarters=0;
    for(let y=Number(start.slice(0,4));y<=Number(d.date.slice(0,4));y++){
      for(const m of ['01','04','07','10']){
        const day=y+'-'+m+'-01';
        if(day>=start && day<d.date) quarters++;
      }
    }
    if(d.date>start) start=d.date;
    return {...d,used,gap,quarters};
  });
  const partial=rows.some(d=>d.partial);
  return <section className={s.panel}>
    <h2>تمويل القطعة 110 E · التجمع الخامس</h2>
    <p>تمت المعاينة واستلام الأرض والكروكي في 4 نوفمبر 2026. أصل الأقساط بالجنيه المصري وتضاف فائدة البنك المركزي وفق الإخطار.</p>
    <div className={s.metrics}>
      <div>رصيد خالد الدفتري بالدولار<strong>{wallet===null?'غير متاح':fmt(wallet)}</strong></div>
      <div>طلب القسط الأول بالدولار<strong>34,500</strong>{confirmed===null?'حالة غير متاحة':confirmed?'أغلقت مهمة المطابقة':'بانتظار تأكيد الخصم'}</div>
      <div>متاح تقديري بالدولار<strong>{wallet===null||confirmed===null?'غير متاح':fmt(available)}</strong></div>
    </div>
    <p>متبقي القسط الأول في الإخطار 1,793,864 جنيه. يُستبعد طلب التحويل من التخطيط حتى إغلاق المهمة بعد الترحيل ومطابقة الهيئة. <Link href={'/dashboard/projects/'+land}>متابعة المهمة في مرحلة ما بعد الاستلام</Link></p>
    <div className={s.filters}>
      <label>سعر تخطيطي بالجنيه لكل دولار<input type="number" min="0" step="any" placeholder="أدخل سعر التحويل" value={fx} onChange={e=>setFx(e.target.value)}/></label>
      <label><span><input type="checkbox" checked={useWallet} onChange={e=>setUseWallet(e.target.checked)}/> استخدام المتاح من محفظة خالد بالترتيب</span></label>
    </div>
    <p>{!rate && useWallet?'لم يُخصم رصيد بالدولار من احتياج الجنيه حتى إدخال سعر صالح. ':''}هذه محاكاة مؤقتة لا تنشئ قيودًا. أدخل الفائدة كمبلغ لكل قسط عند معرفتها. الخانة الفارغة تعني استبعاد الفائدة من التقدير.</p>
    {!rows.length?<p>لا توجد أقساط مفتوحة بالجنيه.</p>:partial?<p>توجد دفعة جزئية. يلزم مطابقة المتبقي قبل احتساب العجز.</p>:<>
      <div className={s.metrics}><div>إجمالي الأصل بالجنيه<strong>{fmt(rows.reduce((a,r)=>a+r.amount,0))}</strong></div>
        <div>فجوة التمويل التقديرية بالجنيه<strong>{fmt(rows.reduce((a,r)=>a+r.gap,0))}</strong></div></div>
      {rows.map(r=><article key={r.date} style={{breakInside:'avoid',borderTop:'1px solid #d5e2db',paddingBlock:14}}>
        <h3>{r.date} · {countdown(r.date,today)}</h3>
        <label>فائدة القسط بالجنيه <input type="number" min="0" step="any" placeholder="غير محددة" value={extras[r.date]??''} onChange={e=>setExtras({...extras,[r.date]:e.target.value})}/></label>
        <div className={s.metrics}><div>أصل القسط<strong>{fmt(r.amount)}</strong></div><div>تغطية المحفظة<strong>{fmt(r.used)}</strong></div><div>المطلوب جمعه<strong>{fmt(r.gap)}</strong></div></div>
        <p>{r.quarters?'التحصيل على '+r.quarters+' دفعات في أول يناير وأبريل ويوليو وأكتوبر المتاحة قبل الموعد، بعد القسط السابق. المبالغ تقريبية وتسوى الفروق في الدفعة الأخيرة.':'المطلوب دفعة واحدة لعدم وجود ربع متاح.'}</p>
        {!valid?<p>راجع نسب الشركاء قبل التوزيع.</p>:<div className={s.tableWrap}><table className={s.table}><thead><tr><th>الشريك</th><th>النسبة</th><th>المطلوب بالجنيه</th><th>لكل دفعة</th></tr></thead>
        <tbody>{partners.map((p,i)=><tr key={i}><th>{p.name}</th><td>{p.pct}%</td><td>{fmt(r.gap*p.pct/100)}</td><td>{fmt(r.gap*p.pct/100/Math.max(1,r.quarters))}</td></tr>)}</tbody></table></div>}
      </article>)}
    </>}
    <p>تظهر التنبيهات داخل البرنامج عند دخول نطاق 180 و90 و60 و30 و7 أيام من الاستحقاق.</p>
  </section>;
}
