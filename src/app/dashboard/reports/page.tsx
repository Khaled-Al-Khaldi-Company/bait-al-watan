import Link from 'next/link';
import { Activity, BarChart3, Building2, CalendarDays, FileText, Landmark, Users, Wallet } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { getAdminSessionId } from '@/lib/admin-session';
import styles from './reports.module.css';

export const dynamic = 'force-dynamic';

const financial = [
  { title: 'أرصدة المحافظ', text: 'الرصيد المرحّل لكل محفظة وعملة وإجمالي المدين والدائن.', view: 'wallets', Icon: Wallet },
  { title: 'مركز الالتزامات والسيولة', text: 'رصيد الهيئة في الدفتر ومواعيد الاستحقاقات المفتوحة والمتأخرة.', view: 'obligations', Icon: CalendarDays },
  { title: 'تكاليف المراحل والمتحصلات', text: 'ميزانية مراحل البيع والتطوير والبناء وتكلفتها ومدفوعاتها ومتحصلاتها.', view: 'stages', Icon: Building2 },
];
const historical = [
  { title: 'أرصدة ومساهمات الشركاء', text: 'قراءة إجمالية لحركات المساهمات وتوزيعها على الشركاء.', href: '/dashboard/reports/members', Icon: Users },
  { title: 'الحصص وتوزيع المصروفات', text: 'توزيع تكاليف الأراضي والمصروفات بحسب نسب الشراكة المسجلة.', href: '/dashboard/reports/reservations', Icon: Landmark },
  { title: 'كشف حساب مستثمر', text: 'مساهمات كل مستثمر وحركاته حسب المشروع.', href: '/dashboard/reports/investor-detail', Icon: Users },
  { title: 'كشف الحوالات البنكية', text: 'تتبع الحوالات ومراجعها من السجل البنكي.', href: '/dashboard/reports/transfers', Icon: FileText },
  { title: 'مؤشرات الأنشطة المالية', text: 'مؤشرات المساهمات والتقدم من سجلات التشغيل.', href: '/dashboard/reports/kpi', Icon: BarChart3 },
  { title: 'سجل النشاط', text: 'حركات المستخدمين والمهام المسجلة في المشروعات.', href: '/dashboard/reports/activity', Icon: Activity },
  { title: 'تحليل الحركة النقدية', text: 'مؤشرات التدفقات من شاشة التحليل السابقة.', href: '/dashboard/analytics', Icon: Wallet },
  { title: 'سجل الحركات السابق', text: 'السندات والحوالات والمناقلات قبل اعتماد دفتر القيود.', href: '/dashboard/finances', Icon: FileText },
];

export default async function ReportsHub() {
  const admin = await getAdminSessionId();
  return <>
    <Sidebar />
    <main dir="rtl" className={styles.page}>
      <header className={styles.hero}><Link href="/dashboard">لوحة التحكم</Link><h1>تقارير بيت الوطن</h1></header>
      {admin && <section aria-labelledby="financial-heading" className={styles.group}>
        <h2 id="financial-heading">دفتر القيود ومتابعة الاستثمار</h2>
        <div className={styles.cards}>{financial.map(({ title, text, view, Icon }) =>
          <Link key={view} className={styles.card} href={{ pathname: '/dashboard/reports/portfolio', query: { view } }}>
            <Icon size={24} aria-hidden="true" /><h3>{title}</h3><p>{text}</p>
          </Link>)}</div>
      </section>}
      <section aria-labelledby="historical-heading" className={styles.group}>
        <h2 id="historical-heading">تقارير الشركاء والسجلات السابقة</h2>
        <p>تقارير الشركاء والمؤشرات التاريخية تعتمد على سجل الحركات السابق.</p>
        <div className={styles.cards}>{historical.map(({ title, text, href, Icon }) =>
          <Link key={href} className={styles.card} href={href}>
            <Icon size={24} aria-hidden="true" /><h3>{title}</h3><p>{text}</p>
          </Link>)}</div>
      </section>
    </main>
  </>;
}
