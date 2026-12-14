'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import styles from './lifecycle.module.css';

const kinds = { SALE: 'البيع', DEVELOPMENT: 'التطوير', CONSTRUCTION: 'البناء' };
const statuses = { PLANNED: 'مخطط لها', ACTIVE: 'قيد التنفيذ', DONE: 'مكتملة' };
const movementLabels: Record<string, string> = {
  ASSESSMENT: 'تكلفة مستحقة', EXPENSE: 'مصروف مدفوع',
  SETTLEMENT: 'سداد مستحق', SALE_RECEIPT: 'متحصلات بيع',
};

type Kind = keyof typeof kinds;
type Status = keyof typeof statuses;
type Stage = {
  id: string; kind: Kind; name: string; status: Status; currency: string;
  notes: string | null; budgetMinor: string | null; recordedCostMinor: string; targetDate: string | null;
  files: { id: string; name: string; size: number }[];
  entries: { id: string; kind: string; amountMinor: string; description: string; postedAt: string }[];
};

function amount(value: string, currency: string) {
  const minor = BigInt(value);
  const absolute = minor < BigInt(0) ? -minor : minor;
  return `${minor < BigInt(0) ? '-' : ''}${(absolute / BigInt(100)).toLocaleString('en-US')}.${String(absolute % BigInt(100)).padStart(2, '0')} ${currency}`;
}

export default function ProjectLifecycle({ projectId }: { projectId: string }) {
  const path = `/api/projects/${encodeURIComponent(projectId)}/lifecycle`;
  const [data, setData] = useState<{ name: string; stages: Stage[] } | null>(null);
  const [selectedKind, setKind] = useState<Kind | null>(null);
  const kind = selectedKind ?? data?.stages[0]?.kind ?? 'CONSTRUCTION';
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(path, { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error('تعذر تحميل مراحل المشروع');
      if (active) setData(await response.json());
    }).catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [path]);

  async function save(url: string, options: RequestInit, success: string, form?: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error ?? 'تعذر الحفظ. راجع البيانات وحجم الملف.');
      }
      form?.reset();
      setMessage(success);
      const refreshed = await fetch(path, { cache: 'no-store' });
      if (refreshed.ok) setData(await refreshed.json());
      else setMessage(`${success} حدّث الصفحة لمراجعة السجل.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تعذر إتمام العملية');
    } finally {
      setBusy(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const body = { ...Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '')), kind };
    void save(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }, 'تمت إضافة المرحلة.', form);
  }

  function upload(event: FormEvent<HTMLFormElement>, stage: Stage) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set('stageId', stage.id);
    void save(`${path}/files`, { method: 'POST', body }, 'تم حفظ المرفق.', form);
  }

  return (
    <main dir="rtl" className={styles.page}>
      <header className={styles.hero}>
        <Link href={`/dashboard/projects/${projectId}`}>العودة إلى المشروع</Link>
        <h1>{data?.name ?? 'سجل المشروع'}</h1>
        <p>المراحل والتكاليف والمستندات</p>
        <p><Link href={{ pathname: '/dashboard/reports/portfolio', query: { view: 'stages', project: projectId } }}>تقرير تكاليف المشروع ومتحصلاته</Link></p>
        <nav aria-label="نوع السجل">
          {(Object.keys(kinds) as Kind[]).map(key => (
            <button type="button" key={key} aria-pressed={kind === key} onClick={() => setKind(key)}>{kinds[key]}{data ? ` (${data.stages.filter(stage => stage.kind === key).length})` : ''}</button>
          ))}
        </nav>
      </header>

      <section className={styles.panel}>
        <h2>إضافة مرحلة {kinds[kind]}</h2>
        <form className={styles.form} onSubmit={create}>
          <label>اسم المرحلة<input name="name" maxLength={120} required placeholder={kind === 'SALE' ? 'مثال: التفاوض والتعاقد' : kind === 'DEVELOPMENT' ? 'مثال: اعتماد التصميم والرخصة' : 'مثال: الحفر والأساسات'} /></label>
          <label>الحالة<select name="status">{Object.entries(statuses).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
          <label>التاريخ المستهدف<input name="targetDate" type="date" /></label>
          <label>الميزانية<input name="budget" inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" dir="ltr" /></label>
          <label>العملة<select name="currency"><option>EGP</option><option>USD</option><option>SAR</option></select></label>
          <label>ملاحظات<input name="notes" maxLength={2000} /></label>
          <button type="submit" disabled={busy || !data}>حفظ المرحلة</button>
        </form>
      </section>
      {message && <p className={styles.notice} role="status">{message}</p>}

      <section aria-label="المراحل">
        {data?.stages.filter(stage => stage.kind === kind).map(stage => (
          <article className={styles.panel} key={stage.id}>
            <div className={styles.heading}>
              <div><h2>{stage.name}</h2>{stage.targetDate && <time dateTime={stage.targetDate}>{stage.targetDate.slice(0, 10)}</time>}</div>
              <label>الحالة<select value={stage.status} disabled={busy} onChange={event => void save(path, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: stage.id, status: event.target.value }),
              }, 'تم تحديث الحالة.')}>{Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            </div>
            {stage.notes && <p>{stage.notes}</p>}
            <dl className={styles.metrics}>
              <div><dt>الميزانية</dt><dd><bdi>{stage.budgetMinor === null ? '—' : amount(stage.budgetMinor, stage.currency)}</bdi></dd></div>
              <div><dt>التكلفة المسجلة</dt><dd><bdi>{amount(stage.recordedCostMinor, stage.currency)}</bdi></dd></div>
              {stage.budgetMinor !== null && <div><dt>المتبقي من الميزانية</dt><dd><bdi>{amount(String(BigInt(stage.budgetMinor) - BigInt(stage.recordedCostMinor)), stage.currency)}</bdi></dd></div>}
            </dl>
            <Link href={`/dashboard/ledger?stageId=${encodeURIComponent(stage.id)}`}>ترحيل حركة لهذه المرحلة</Link>
            {stage.entries.length > 0 && <ul className={styles.entries}>{stage.entries.map(entry => (
              <li key={entry.id}><span>{movementLabels[entry.kind] ?? entry.kind} · {entry.description}</span><bdi>{amount(entry.amountMinor, stage.currency)}</bdi></li>
            ))}</ul>}
            <h3>المرفقات</h3>
            {stage.files.length > 0 && <ul>{stage.files.map(file => (
              <li key={file.id}><a href={`${path}/files/${file.id}`}>{file.name}</a> · {Math.ceil(file.size / 1024)} كيلوبايت</li>
            ))}</ul>}
            <form className={styles.upload} onSubmit={event => upload(event, stage)}>
              <label>PDF أو PNG أو JPEG حتى 3 ميغابايت<input type="file" name="file" accept=".pdf,.png,.jpeg,.jpg" required /></label>
              <button disabled={busy}>رفع ملف</button>
            </form>
          </article>
        ))}
        {data && !data.stages.some(stage => stage.kind === kind) && <p className={styles.empty}>لا توجد مراحل {kinds[kind]} مسجلة لهذا المشروع.</p>}
      </section>
    </main>
  );
}
