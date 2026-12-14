'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from './PortfolioSnapshot.module.css';

import { countdown } from '@/lib/countdown';
type Summary = {
  next: {name:string; date:string; title:string} | null;
  totals: { currency: string; balance: string; payable: string }[];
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
        <div className={styles.metric}><span>مراحل مكتملة</span><strong>{summary.completedStageCount} من {summary.stageCount}</strong><Link href={report('stages')}>تكاليف المراحل</Link></div>
        <div className={styles.metric}><span>استحقاقات مفتوحة للمتابعة</span><strong>{summary.openObligations}</strong><Link href={report('obligations')}>عرض المواعيد</Link></div>
      </div>
      {!summary.wallets.length && <p>لا توجد حركة مرحّلة على المحفظة في هذا النطاق.</p>}
      {!projectId && summary.wallets.length > 0 && <ul className={styles.wallets}>{summary.wallets.map(wallet =>
        <li key={wallet.id}><Link href={report('wallets', wallet.projectId)}>{wallet.project}</Link><bdi>{value(wallet.balance)} {wallet.currency}</bdi></li>
      )}</ul>}
    </>}
  </section>;
}
