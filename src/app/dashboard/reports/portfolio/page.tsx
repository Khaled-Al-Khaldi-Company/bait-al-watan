import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getAdminSessionId } from '@/lib/admin-session';
import { getPortfolioReport, reportMoney } from '@/lib/portfolio-report';
import Sidebar from '@/components/Sidebar';
import PrintReport from './PrintReport';
import styles from '../reports.module.css';

export const dynamic = 'force-dynamic';

const sections = {
  wallets: 'أرصدة المحافظ',
  obligations: 'المستحقات والمتابعة',
  stages: 'تكاليف المراحل والمتحصلات',
};
const statuses: Record<string, string> = {
  PLANNED: 'مخطط لها', ACTIVE: 'قيد التنفيذ', DONE: 'مكتملة',
  PENDING: 'قيد الانتظار', PARTIAL: 'مسدّد جزئيًا',
};
const kinds: Record<string, string> = {
  SALE: 'بيع', DEVELOPMENT: 'تطوير', CONSTRUCTION: 'بناء',
  AUTHORITY_DUE: 'مستحقات الهيئة', INTERNAL_COLLECTION: 'تحصيل داخلي',
};
const dateFormatter = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Asia/Riyadh', dateStyle: 'medium' });
const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' });
const money = (amount: bigint | null) => <bdi className={amount !== null && amount < BigInt(0) ? styles.negative : undefined}>{amount === null ? '—' : reportMoney(amount)}</bdi>;

function Table({ headings, children }: { headings: string[]; children: React.ReactNode }) {
  return <div className={styles.tableWrap}><table className={styles.table}>
    <thead><tr>{headings.map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table></div>;
}

export default async function PortfolioReport({ searchParams }: { searchParams: { project?: string; view?: string } }) {
  if (!await getAdminSessionId()) redirect('/dashboard/reports');
  const view = searchParams.view === 'obligations' || searchParams.view === 'stages' ? searchParams.view : 'wallets';
  const projectId = typeof searchParams.project === 'string' ? searchParams.project : undefined;
  const data = await getPortfolioReport(projectId || undefined);
  if (!data) notFound();
  const today = dateKey.format(new Date());
  return <>
    <div className={styles.navigation}><Sidebar /></div>
    <main dir="rtl" className={styles.page}>
      <header className={styles.hero}>
        <Link className={styles.noPrint} href="/dashboard/reports">مركز التقارير</Link>
        <h1>{sections[view]}</h1>
        <p>{data.selected?.name.trim() ?? 'كل المشروعات'} · {dateFormatter.format(new Date())}</p>
      </header>

      <div className={`${styles.controls} ${styles.noPrint}`}>
        <nav aria-label="التقارير المالية">
          {(Object.keys(sections) as (keyof typeof sections)[]).map(key =>
            <Link key={key} aria-current={view === key ? 'page' : undefined}
              href={{ pathname: '/dashboard/reports/portfolio', query: { view: key, ...(data.selected ? { project: data.selected.id } : {}) } }}>{sections[key]}</Link>)}
        </nav>
        <form action="/dashboard/reports/portfolio" className={styles.filters}>
          <input type="hidden" name="view" value={view} />
          <label>المشروع<select name="project" defaultValue={data.selected?.id ?? ''}><option value="">كل المشروعات</option>{data.projects.map(project =>
            <option key={project.id} value={project.id}>{project.name.trim()}</option>)}</select></label>
          <button type="submit">تطبيق</button>
        </form>
        <PrintReport className={styles.printButton} />
      </div>

      {view === 'wallets' && <section className={styles.panel}>
        <p>الأرصدة من دفتر القيود المرحّلة. كل عملة تُعرض على حدة.</p>
        {data.totals.length > 0 && <div className={styles.metrics}>
          {data.totals.map(row => <div key={row.currency}><span>رصيد المحافظ · {row.currency}</span><strong>{money(row.wallet)}</strong></div>)}
        </div>}
        {data.wallets.length ? <Table headings={['المشروع أو المحفظة', 'العملة', 'إجمالي المدين', 'إجمالي الدائن', 'الرصيد']}>
          {data.wallets.map(wallet => <tr key={wallet.id}>
            <th scope="row">{wallet.project.name.trim()}</th><td>{wallet.currency}</td><td>{money(wallet.debitTotal)}</td>
            <td>{money(wallet.creditTotal)}</td><td className={styles.emphasis}>{money(wallet.balance)}</td>
          </tr>)}
        </Table> : <p className={styles.empty}>لا توجد حركة مرحّلة على المحافظ في هذا النطاق.</p>}
      </section>}

      {view === 'obligations' && <>
        <section className={styles.panel}>
          <h2>رصيد مستحقات الهيئة في دفتر القيود</h2>
          {data.totals.length > 0 && <div className={styles.metrics}>
            {data.totals.map(row => <div key={row.currency}><span>رصيد المستحقات · {row.currency}</span><strong>{money(row.payable)}</strong></div>)}
          </div>}
          {data.payables.length ? <Table headings={['المشروع', 'العملة', 'إجمالي الدائن', 'إجمالي المدين', 'الرصيد الدائن']}>
            {data.payables.map(row => <tr key={row.id}><th scope="row">{row.project.name.trim()}</th><td>{row.currency}</td>
              <td>{money(row.creditTotal)}</td><td>{money(row.debitTotal)}</td><td>{money(-row.balance)}</td></tr>)}
          </Table> : <p className={styles.empty}>لا توجد مستحقات هيئة مرحّلة في هذا النطاق.</p>}
        </section>
        <section className={styles.panel}>
          <h2>الاستحقاقات المفتوحة في سجل المتابعة</h2>
          <p>يعرض السجل المبالغ كما أُدخلت. حقول السجل لا تحدد العملة أو قيمة الجزء المسدد.</p>
          {data.obligations.length ? <Table headings={['المشروع', 'البيان', 'النوع', 'الموعد', 'المبلغ المسجل', 'الحالة']}>
            {data.obligations.map(row => <tr key={row.id}><th scope="row">{row.project.name.trim()}</th><td>{row.title}</td><td>{kinds[row.type] ?? row.type}</td>
              <td>{dateFormatter.format(row.dueDate)}</td><td><bdi>{row.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}</bdi></td>
              <td>{dateKey.format(row.dueDate) < today && <strong className={styles.negative}>متأخر · </strong>}{statuses[row.status] ?? row.status}</td></tr>)}
          </Table> : <p className={styles.empty}>لا توجد استحقاقات مفتوحة مسجلة في هذا النطاق.</p>}
        </section>
      </>}

      {view === 'stages' && <section className={styles.panel}>
        <p>التكلفة تشمل المستحقات المثبتة والمصروفات المباشرة. يسجل السداد ضمن المدفوع، وتظهر متحصلات البيع في عمود مستقل.</p>
        {data.stages.length ? <Table headings={['المشروع والمرحلة', 'الحالة', 'العملة', 'الميزانية', 'التكلفة', 'المدفوع', 'المتحصلات', 'فرق الميزانية']}>
          {data.stages.map(stage => <tr key={stage.id}><th scope="row"><Link href={`/dashboard/projects/${stage.project.id}/lifecycle`}>{stage.name}</Link>
            <small>{stage.project.name.trim()} · {kinds[stage.kind] ?? stage.kind}{stage._count.files ? ` · ${stage._count.files} مرفقات` : ''}</small></th>
            <td>{statuses[stage.status] ?? stage.status}{stage.targetDate && <small>{dateFormatter.format(stage.targetDate)}</small>}</td>
            <td>{stage.currency}</td><td>{money(stage.budgetMinor)}</td><td>{money(stage.cost)}</td>
            <td>{money(stage.paid)}</td><td>{money(stage.receipts)}</td><td>{money(stage.variance)}</td></tr>)}
        </Table> : <p className={styles.empty}>لا توجد مراحل مسجلة في هذا النطاق.</p>}
      </section>}
    </main>
  </>;
}
