import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {Landmark,ArrowUpLeft,CalendarDays,Layers,ScrollText,BarChart3,Building2,WalletCards,Users} from 'lucide-react';
import {record} from './actions';
import {today,loadInvestment} from './data';
import {reportMoney} from '@/lib/portfolio-report';
import {countdown} from '@/lib/countdown';
import PrintReport from '../dashboard/reports/portfolio/PrintReport';
import Lifecycle from '../dashboard/projects/[id]/lifecycle/ProjectLifecycle';
import s from './portal.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'بيت الوطن | إدارة الاستثمار',manifest:'/invest/manifest.webmanifest'};
const tabs=[['home','نظرة عامة',Landmark],['timeline','سجل العقار',Layers],['build','التطوير والبناء',Building2],['sale','الوحدات والبيع',ScrollText],['finance','التمويل والأقساط',WalletCards],['owners','الشركاء',Users],['report','التقارير',BarChart3]] as const;
const names:Record<string,string>={STEP:'محطة',UNIT:'وحدة',NOTE:'ملاحظة',DECISION:'قرار',OFFER:'عرض بيع',CONTRACT:'عقد بيع',DONE:'مكتملة',ACTIVE:'قيد التنفيذ',PLANNED:'مخطط',PENDING:'بانتظار البدء',COMPLETED:'مكتملة',SALE:'بيع',CONSTRUCTION:'بناء',DEVELOPMENT:'تطوير',ASSESSMENT:'إثبات تكلفة',EXPENSE:'مصروف',SETTLEMENT:'سداد',OPENING:'افتتاحي',SALE_RECEIPT:'تحصيل بيع',TRANSFER:'تحويل',CONTRIBUTION:'مساهمة',REVERSAL:'عكس قيد'};
const messages:Record<string,string>={ok:'تم الحفظ وتحديث السجل.',shares:'راجع الحصص. يجب أن يكون مجموعها 100%.',sold:'يوجد عقد بيع يتعارض مع العملية. راجع عقود العقار.',failed:'لم يتم الحفظ. راجع القيم وتأكد من عدم تكرار الوحدة أو العقد.'};
const money=(n:bigint,c:string)=><bdi>{reportMoney(n)} {c}</bdi>;
export default async function Portal({searchParams:q}:{searchParams:Record<string,string>}){
 const day=today(),month=/^20\d\d-(0[1-9]|1[0-2])$/.test(q.month)?q.month:day.slice(0,7);
 const quarter=q.period==='quarter',tab=tabs.some(t=>t[0]===q.tab)?q.tab:'home';
 const data=await loadInvestment(q.project,month,quarter);
 if(!data)return <div dir="rtl" className={s.root}><h1>بيت الوطن</h1>لا توجد حصة مرتبطة بحسابك حاليًا. <Link href="/dashboard">العودة</Link></div>;
 const {admin,actor,items,p,events,people,wallets,entries,totals,first,last,end}=data;
 const openingTotal=(key:'funding'|'advances'|'wallets'|'costs')=>reportMoney(data.opening.reduce((n,o)=>n+BigInt(o[key].replace('.','')),BigInt(0)));
 const url=(t:string,id=p.id)=>'/invest?'+new URLSearchParams({project:id,tab:t,month,period:quarter?'quarter':'month'});
 const base='/dashboard/projects/'+p.id;
 const units=events.filter(e=>e.category==='UNIT'), contracts=events.filter(e=>e.category==='CONTRACT');
 const dues=p.obligations.filter(o=>o.type.startsWith('AUTHORITY_DUE'));
 const tasks=p.phases.flatMap(a=>a.tasks);
 const inPeriod=events.filter(e=>e.day>=first&&e.day<end);
 const stages=p.lifecycleStages;
 const received=(item:typeof p)=>item.phases.some(a=>a.status==='COMPLETED'&&a.name==='مرحلة الاستلام')||item.lifecycleStages.some(a=>a.status==='DONE'&&a.name.startsWith('استلام القطعة'));
 function form(kind:string,title:string){
  if(!admin)return null;
  const priced=['OFFER','CONTRACT','DUE'].includes(kind);
  return <details className={s.form}><summary>＋ {title}</summary><form action={record}>
    <input type="hidden" name="category" value={kind}/><input type="hidden" name="project" value={p.id}/><input type="hidden" name="key" value={randomUUID()}/>
    <label>{kind==='NEW'?'اسم المشروع ورقم القطعة':kind==='UNIT'?'رقم الوحدة والدور':'البيان أو المرجع'}<input required name="subject" maxLength={120}/></label>
    <label>{kind==='DUE'?'تاريخ الاستحقاق':'التاريخ'}<input required type="date" name="day" defaultValue={day}/></label>
    {kind==='NEW'&&<><label>المدينة<input required name="city"/></label><label>المساحة بالمتر المربع<input required type="number" min=".01" step=".01" name="area"/></label>
    <strong>نسب الملكية من 100% · اترك غير المشارك فارغًا</strong>{people.map(u=><label key={u.id}>{u.name}<input type="number" name={'share_'+u.id} min="0" max="100" step=".01"/></label>)}</>}
    {priced&&<label>{kind==='DUE'?'أصل القسط بالجنيه':'القيمة'}<input type="number" required min=".01" step=".01" name="price"/></label>}
    {priced&&kind!=='DUE'&&<><label>العملة<select name="currency"><option>EGP</option><option>USD</option><option>SAR</option></select></label><label>نطاق البيع<select name="unit" required defaultValue=""><option value="" disabled>اختر الأصل</option><option value="land">العقار بالكامل</option>{units.map(u=><option value={u.id} key={u.id}>{u.subject}</option>)}</select></label></>}
    {kind!=='DUE'&&<label>تفاصيل مشتركة مع الشركاء<input name="detail" maxLength={1500}/></label>}
    {kind==='CONTRACT'&&<label><span><input required type="checkbox"/> أؤكد توقيع العقد. يُسجّل التحصيل بقيد مستقل.</span></label>}
    <button>حفظ في السجل</button>
  </form></details>
 }
 function history(list:typeof events){return list.length?list.map(e=><div key={e.id} className={s.row}><div><small>{e.day} · {names[e.category]}</small><h3>{e.subject}{e.unit?' · '+units.find(u=>u.id===e.unit)?.subject:''}</h3>{e.detail}</div>{e.amount!==null&&money(e.amount,e.currency!)}</div>):<p>لا توجد أحداث مسجلة في هذا النطاق.</p>}
 const dueList=<>{dues.length?dues.map(o=><div key={o.id} className={s.row}><div><small>{o.dueDate.toISOString().slice(0,10)} · {countdown(o.dueDate.toISOString().slice(0,10),day)}</small><h3>{o.title}</h3>{o.status==='PARTIAL'?'مسدد جزئيًا · يلزم مطابقة المتبقي':''}</div><bdi>{o.amount.toLocaleString('en-US')} {o.type==='AUTHORITY_DUE_EGP'?'EGP':'حسب السجل'}</bdi></div>):<p>لا توجد أقساط مفتوحة مسجلة. راجع إخطار الهيئة للتأكد من اكتمال الجدول.</p>}</>;
 return <div dir="rtl" className={s.root}>
 <header className={s.top}><strong><Landmark/> بيت الوطن <small>إدارة الاستثمار العقاري</small></strong><Link href="/dashboard">البرنامج الرئيسي <ArrowUpLeft size={16}/></Link></header>
 <div className={s.layout}>
 <aside><small>{admin?'مدير الاستثمار':'بوابة الشريك'}</small><h3>{actor.name}</h3><nav>{tabs.map(([id,label,Icon])=><Link key={id} href={url(id)} aria-current={tab===id?'page':undefined}><Icon size={19}/>{label}</Link>)}</nav>
 {form('NEW','مشروع جديد')}</aside>
 <div className={s.body}>
 <div className={s.switcher}>{items.map(item=><Link key={item.id} href={url(tab,item.id)} aria-current={item.id===p.id?'page':undefined}>{item.label}</Link>)}</div>
 <div className={s.hero}><div><small>{p.city} {p.area?' · '+Number(p.area)+' م²':''}</small><h1>{p.label}</h1><p>{p.wallet||p.name} · {p.phase==='11'?'المرحلة الحادية عشرة':p.phase} · {contracts.some(c=>!c.unit)?'عقد بيع للعقار':received(p)?'تم الاستلام':p.status==='ALLOCATED'?'تم التخصيص · بانتظار الاستلام':'متابعة المشروع'}</p></div><div><CalendarDays/><small>{tab==='report'?first+' — '+last:day}</small><strong>{tabs.find(t=>t[0]===tab)?.[1]}</strong></div></div>
 {messages[q.status]&&<p role="status">{messages[q.status]}</p>}
 {tab==='home'&&<>
 <div className={s.grid}>{items.map(item=><Link key={item.id} className={s.card} href={url('home',item.id)}><h3>{item.label} <ArrowUpLeft size={16}/></h3><small>{received(item)?'تم الاستلام':item.status==='ALLOCATED'?'تم التخصيص فقط':item.city}</small>
 {wallets.filter(w=>w.id===item.id).map(w=><strong key={w.currency}>{money(w.balance,w.currency)}</strong>)}{!wallets.some(w=>w.id===item.id)&&<p>لا توجد محفظة مستقلة بحركات مرحّلة</p>}</Link>)}</div>
 <section><h2>استحقاقات {p.label}</h2>{dueList}<Link href={url('finance')}>خطة التمويل ←</Link></section>
 <section><h2>المهام المفتوحة</h2>{tasks.length?tasks.map((t,i)=><p key={i}>○ {t.title}</p>):<p>لا توجد مهام معلّقة في المراحل الأساسية.</p>}{admin&&<Link href={base}>إدارة المهام والمستندات ←</Link>}</section>
 <section><h2>آخر المستجدات</h2>{history(events.slice(0,4))}{stages.slice(-3).map(a=><p key={a.id}>{a.name} · {names[a.status]}</p>)}</section></>}
 {tab==='timeline'&&<><section><h2>من الدراسة إلى الاستلام</h2>{p.phases.map(a=><div className={s.row} key={a.name}><strong>{a.name}</strong>{names[a.status]||a.status}</div>)}{stages.map(a=><p key={a.id}>{a.name} · {names[a.status]}</p>)}{admin&&<Link href={base}>تحديث المراحل الأساسية والمرفقات ←</Link>}</section>
 <section><h2>سجل المتابعة والقرارات</h2>{form('STEP','تسجيل مرحلة أو معاينة')}{form('DECISION','توثيق قرار الشركاء')}{form('NOTE','إضافة ملاحظة')}{history(events)}</section></>}
 {tab==='build'&&<><section><h2>مراقبة الميزانية والتكلفة</h2>{!stages.length&&<p>لم تُسجل مراحل مالية بعد.</p>}{stages.map(a=>{
 const cost=a.entries.reduce((n,e)=>n+(['ASSESSMENT','EXPENSE'].includes(e.kind)?e.amountMinor:BigInt(0)),BigInt(0));
 return <div key={a.id} className={s.row}><div><small>{names[a.kind]} · {names[a.status]} · {a._count.files} مرفق</small><h3>{a.name}</h3>{a.targetDate?.toISOString().slice(0,10)}</div><div>التكلفة {money(cost,a.currency)}{a.budgetMinor!==null&&<p>المتبقي {money(a.budgetMinor-cost,a.currency)}</p>}</div></div>})}</section>
 {admin&&<Lifecycle key={p.id} projectId={p.id}/>}</>}
 {tab==='sale'&&<><section><h2>الوحدات والعروض</h2>{form('UNIT','تسجيل وحدة')}{form('OFFER','تسجيل عرض شراء')}{form('CONTRACT','تسجيل عقد بيع موقّع')}{history(events.filter(e=>['UNIT','OFFER'].includes(e.category)))}</section>
 <section><h2>العقود والتحصيل</h2>{!contracts.length&&<p>لم يُسجل عقد بيع. العروض لا تدخل في المتحصلات.</p>}{contracts.map(c=>{
 const paid=stages.find(a=>a.id===c.stage)?.entries.reduce((n,r)=>n+(r.kind==='SALE_RECEIPT'?r.amountMinor:BigInt(0)),BigInt(0))??BigInt(0);
 return <div key={c.id}>{history([c])}<p>المحصّل {money(paid,c.currency!)} · المتبقي {money(c.amount!-paid,c.currency!)}</p>{admin&&<Link href={'/dashboard/ledger?stageId='+c.stage}>ترحيل تحصيل للعقد ←</Link>}</div>})}</section></>}
 {tab==='finance'&&<><section><h2>الأقساط لدى الهيئة</h2>{dueList}{form('DUE','جدولة قسط بالجنيه دون ترحيل مالي')}{admin&&<p><Link href={'/dashboard/reports/portfolio?view=obligations&project='+p.id}>التمويل الربع سنوي ومحاكاة الصرف والفائدة ←</Link></p>}</section>
 <section><h2>المحفظة الدفترية</h2>{wallets.filter(w=>w.id===p.id).map(w=><h3 key={w.currency}>{money(w.balance,w.currency)}</h3>)}<p>طلبات التحويل المعلّقة لا تُخصم حتى الترحيل. لا تُجمع أرصدة العملات المختلفة.</p>{admin&&<Link href="/dashboard/ledger">دفتر القيود والتحويلات والعكس ←</Link>}</section></>}
 {['owners','report'].includes(tab)&&data.opening.length>0&&items.some(a=>a.id===p.id&&a.wallet)&&<section>
 <h2>ملخص افتتاح الشراكة بالدولار · 14 ديسمبر 2026</h2>
 <p>يشمل القطع E110 و67 CC و70 CC مجتمعة. لا تضاف هذه الأرصدة إلى حركات الفترة.</p>
 {admin&&<div className={s.grid}>{[['تمويل الشركاء',openingTotal('funding')],['مقدمات الأراضي',openingTotal('advances')],['أرصدة المحافظ',openingTotal('wallets')],['المصروفات',openingTotal('costs')]].map(([label,n])=><div key={label} className={s.card}>{label}<strong>{n}</strong></div>)}</div>}
 {data.opening.map(o=><div className={s.row} key={o.partner}><div><h3>{o.name} · {Number(o.pct)}%</h3><small>المقدمات {o.advances} · المحافظ {o.wallets} · المصروفات {o.costs}</small></div><strong>التمويل <bdi>{o.funding} USD</bdi></strong></div>)}
 {admin&&<p>تتضمن المصروفات تسوية بنكية 480.65 دولار. الرصيد المشترك لمحفظة خالد محسوب مرة واحدة. ملخص إداري وفق العقد والسجل السابق مع بقاء ملاحظات المستندات التاريخية.</p>}
 </section>}
 {tab==='owners'&&<section><h2>{admin?'حصص الشركاء':'حصتي'} · {p.label}</h2>{p.participations.map(o=><div key={o.userId} className={s.row}><div><h3>{o.user.name}</h3><progress max={100} value={o.percentage||0}/></div><strong>{o.percentage??'—'} %</strong></div>)}{admin&&<p>مجموع النسب {p.participations.reduce((n,o)=>n+(o.percentage||0),0)}% · <Link href={base}>إدارة المشاركة</Link></p>}<h2>القرارات المسجّلة</h2>{history(events.filter(e=>e.category==='DECISION'))}</section>}
 {tab==='report'&&<><div className={s.controls}><form><input type="hidden" name="project" value={p.id}/><input type="hidden" name="tab" value="report"/><input aria-label="شهر التقرير" name="month" type="month" defaultValue={month}/><select name="period" defaultValue={quarter?'quarter':'month'}><option value="month">شهري</option><option value="quarter">ربع سنوي</option></select><button>عرض</button></form><PrintReport/></div>
 <section><h2>كشف الحركة · {p.label}</h2><p>من {first} إلى {last} بتوقيت القاهرة · {day<end?'فترة غير مكتملة':'حسب تاريخ الترحيل'}</p>
 {!totals.length&&<p>لا توجد قيود تشغيلية لهذا الملف. الحركات التاريخية قيد المطابقة منفصلة عن الأرصدة.</p>}
 {totals.map(t=><div key={t.currency}><h3>{t.currency} · {t.opening+t.incoming-t.outgoing===t.closing?'حركة المحفظة متطابقة':'راجع الفرق'}</h3><div className={s.grid}>{[['افتتاحي',t.opening],['داخل',t.incoming],['خارج',t.outgoing],['ختامي',t.closing],['تكلفة الأرض',t.cost],['مصروفات',t.expense],['تحصيل بيع',t.sales]].map(([label,v])=><div key={String(label)} className={s.card}>{String(label)}<strong>{money(v as bigint,t.currency)}</strong></div>)}</div></div>)}
 <p>يستبعد الكشف قيود تسوية السجل القديم. الأرقام حسب تاريخ القيد وتشمل القيود العكسية. التحصيل لا يساوي الربح.</p></section>
 <section><h2>تفاصيل القيود · {entries.length}</h2>{entries.map(j=><div key={j.id} className={s.row}><div><small>{j.day} · {names[j.kind]||j.kind}</small><p>{j.description}</p></div>{money(j.amount,j.currency)}</div>)}</section>
 <section><h2>أحداث الفترة</h2>{history(inPeriod)}</section></>}
 </div></div></div>
}
