'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from './PortfolioSnapshot.module.css';

import { countdown } from '@/lib/countdown';
type Summary = {
  next: {name:string; date:string; title:string} | null;
  pending:string|null;egp:number|null;
  legacy:{count:number;posted:number;unmatched:number;
    diffs:{name:string;opening:number;recorded:number;held:number}[];
    review:{id:string;reason:string;amount:number;purpose:string}[]} | null;
  totals: { cost:string;expense:string;currency: string; balance: string; payable: string }[];
  wallets: { id: string; projectId: string; project: string; currency: string; balance: string }[];
  stageCount: number; completedStageCount: number; openObligations: number;
};

const zero = BigInt(0);
const hundred = BigInt(100);

function value(raw: string) {
  const amount = BigInt(raw);
  const absolute = amount < zero ? -amount : amount;
  return `${amount < zero ? '−' : ''}${(absolute / hundred).toLocaleString('en-US')}.${String(absolute % hundred).padStart(2, '0')}`;
}

export default function PortfolioSnapshot({ projectId }: { projectId?: string }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState(false);
  const query = projectId ? new URLSearchParams({ project: projectId }).toString() : '';
  const report = (view: string, scope = projectId) => ({
    pathname: '/dashboard/reports/portfolio', query: { view, ...(scope ? { project: scope } : {}) },
  });

  useEffect(() => {
    const controller = new AbortController();
    setSummary(null);
    setError(false);
    fetch(`/api/reports/portfolio-summary${query ? `?${query}` : ''}`, { cache: 'no-store', signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('تعذر تحميل الملخص المالي');
        return response.json();
      })
      .then(data => setSummary(data))
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [query]);

  return <section className={styles.panel} dir="rtl" aria-label="الموقف المالي المرحّل">
    <header className={styles.header}><h2>الموقف المالي المرحّل</h2><Link href={report('wallets')}>التقرير المالي</Link></header>
    {!summary && <p role="status">{error ? 'تعذر تحميل الأرصدة الحالية.' : 'جاري تحميل الأرصدة الحالية…'}</p>}
    {summary && <>
      {summary.next && <p role="status" style={{background:'#fff4d9',padding:12,borderRadius:10}}>
        <Link href={report('obligations')}>أقرب استحقاق · {summary.next.name} · {summary.next.date} · {countdown(summary.next.date)}</Link>
        <br/>{summary.next.title}
      </p>}
      <div className={styles.metrics}>
        {summary.totals.map(row => <div key={row.currency} className={styles.metric}>
          <span>رصيد المحفظة · {row.currency}</span><strong><bdi>{value(row.balance)}</bdi></strong>
          <Link href={report('obligations')}>مستحقات الهيئة المرحّلة <bdi>{value(row.payable)}</bdi></Link>
        </div>)}
        {summary.pending!==null && <div className={styles.metric}><span>خالد بعد طلب تحويل 34,500 دولار</span><strong><bdi>{value(summary.pending)} USD</bdi></strong>متوقع · بانتظار تأكيد الخصم</div>}
        {summary.egp!==null && <div className={styles.metric}><span>أصل أقساط الهيئة قبل الفوائد</span><strong>{summary.egp.toLocaleString('en-US')} ج.م</strong><Link href={report('obligations')}>خطة السداد</Link></div>}
        {summary.totals.map(r=><div key={'cost'+r.currency} className={styles.metric}><span>تكلفة الأرض المثبتة بالدفتر · {r.currency}</span><strong>{value(r.cost)}</strong>مصروفات المشروع المرحّلة {value(r.expense)}</div>)}
        <div className={styles.metric}><span>مراحل التطوير والبيع والبناء المكتملة</span><strong>{summary.completedStageCount} من {summary.stageCount}</strong><Link href={report('stages')}>تكاليف المراحل</Link></div>
        <div className={styles.metric}><span>استحقاقات مفتوحة للمتابعة</span><strong>{summary.openObligations}</strong><Link href={report('obligations')}>عرض المواعيد</Link></div>
      </div>
      {!summary.wallets.length && <p>لا توجد حركة مرحّلة على المحفظة في هذا النطاق.</p>}
      {!projectId && summary.wallets.length > 0 && <ul className={styles.wallets}>{summary.wallets.map(wallet =>
        <li key={wallet.id}><Link href={report('wallets', wallet.projectId)}>{wallet.project}</Link><bdi>{value(wallet.balance)} {wallet.currency}</bdi></li>
      )}</ul>}
      {!projectId && (summary.legacy ? <details style={{marginTop:15}}>
        <summary style={{cursor:'pointer'}}>مطابقة السجل السابق · {summary.legacy.posted} قيد مرحّل من {summary.legacy.count} حركة · {summary.legacy.review.length} للمراجعة</summary>
        {summary.legacy.diffs.map(d=><p key={d.name}>{d.name} · افتتاحي {value(String(d.opening))} دولار · تمويل سابق حسب الأرقام المدخلة {value(String(d.recorded))} · فرق اسمي {value(String(d.opening-d.recorded))} · افتتاحي غير مطابق {value(String(d.opening-d.recorded+d.held))} {d.held>0 && '· يشمل مبلغًا بعملة غير مؤكدة'}</p>)}
        <p>تُقابل التحويلات السابقة بالرصيد الافتتاحي. لا يزيد رصيد المحافظ، ولا تُحتسب المناقلات مساهمات جديدة. تُوزع كسور السنت بالتقريب التراكمي داخل كل مناقلة.</p>
        {summary.legacy.review.map(t=><p key={t.id}>{t.reason} · {t.purpose} · <bdi>{t.amount}</bdi></p>)}
        {summary.legacy.unmatched>0 && <p>حركات إضافية لم تتم مطابقتها حتى الآن · {summary.legacy.unmatched}</p>}
        <Link href="/dashboard/ledger">دفتر القيود</Link>
      </details> : <p>تعذرت مطابقة السجل السابق.</p>)}
    </>}
  </section>;
}
