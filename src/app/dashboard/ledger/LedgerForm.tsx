'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';

type Project = { id: string; name: string; participations: { user: { id: string; name: string } }[] };
type Account = { code: string; project: { name: string } };
type Entry = {
  id: string; kind: string; description: string; currency: string; amountMinor: string;
  postedAt: string; debit: Account; credit: Account; reversesId: string | null;
  reversal: { id: string } | null;
};
type Snapshot = {
  wallets: { id: string; project: string; currency: string; balanceMinor: string }[];
  entries: Entry[];
};

const kinds = {
  CONTRIBUTION: 'مساهمة شريك',
  ASSESSMENT: 'إثبات مستحق للهيئة',
  SETTLEMENT: 'سداد مستحق للهيئة',
  EXPENSE: 'مصروف مشروع',
  SALE_RECEIPT: 'متحصلات بيع',
  TRANSFER: 'تحويل بين المحافظ',
  OPENING: 'رصيد افتتاحي مطابق',
};
const accounts: Record<string, string> = {
  PARTNERSHIP_BANK_FEES:'مصروفات بنكية مشتركة', LEGACY_CLEARING:'تسوية الحركات السابقة', LEGACY_EXPENSE:'مصروفات تاريخية', LEGACY_TRANSIT:'مناقلات داخلية سابقة',
  WALLET: 'المحفظة', OPENING_BALANCE: 'الرصيد الافتتاحي', PROPERTY_COST: 'تكلفة الأرض',
  AUTHORITY_PAYABLE: 'مستحقات الهيئة', PROJECT_EXPENSE: 'مصروفات المشروع', SALE_COLLECTION: 'متحصلات بيع تحت التسوية',
};
const fieldStyle = { display: 'grid', gap: '0.35rem' };
const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.9rem' };
const buttonStyle = { padding: '0.55rem 1rem', cursor: 'pointer' };
const cellStyle = { padding: '0.5rem', borderBottom: '1px solid #d1d5db' };

function displayMoney(value: string, currency: string) {
  const minor = BigInt(value);
  const absolute = minor < BigInt(0) ? -minor : minor;
  return `${minor < BigInt(0) ? '-' : ''}${(absolute / BigInt(100)).toLocaleString('en-US')}.${String(absolute % BigInt(100)).padStart(2, '0')} ${currency}`;
}

function accountLabel(account: Account, projects: Project[]) {
  const member = account.code.startsWith('MEMBER:')
    ? projects.flatMap(project => project.participations).find(({ user }) => user.id === account.code.slice(7))
    : null;
  return `${accounts[account.code] ?? member?.user.name ?? 'حساب شريك'} · ${account.project.name}`;
}

type Stage = { id: string; name: string; kind: string; projectId: string; currency: string };

export default function LedgerForm({ projects, stage }: { projects: Project[]; stage: Stage | null }) {
  const [kind, setKind] = useState<keyof typeof kinds>(stage?.kind === 'SALE' ? 'SALE_RECEIPT' : stage ? 'EXPENSE' : 'CONTRIBUTION');
  const [projectId, setProjectId] = useState(stage?.projectId ?? projects[0]?.id ?? '');
  const [reversal, setReversal] = useState<Entry | null>(null);
  const [data, setData] = useState<Snapshot | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ payload: string; requestId: string } | null>(null);

  async function refresh() {
    const response = await fetch('/api/ledger', { cache: 'no-store' });
    if (!response.ok) throw new Error('تعذر تحميل دفتر القيود');
    setData(await response.json());
  }

  useEffect(() => {
    refresh().catch(error => setMessage(error.message));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const body = reversal
      ? { kind: 'REVERSAL', description: fields.description, entryId: reversal.id }
      : { ...fields, kind, projectId, ...(stage ? { stageId: stage.id, currency: stage.currency } : {}) };
    const payload = JSON.stringify(body);
    if (pending.current?.payload !== payload) pending.current = { payload, requestId: crypto.randomUUID() };
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/ledger', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, requestId: pending.current.requestId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'تعذر ترحيل القيد');
      pending.current = null;
      form.reset();
      setReversal(null);
      setMessage('تم ترحيل القيد.');
      try { await refresh(); } catch { setMessage('تم ترحيل القيد، وتعذر تحديث العرض. حدّث الصفحة لمراجعة الرصيد.'); }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تعذر ترحيل القيد');
    } finally {
      setBusy(false);
    }
  }

  const project = projects.find(row => row.id === projectId);
  const availableKinds = Object.entries(kinds).filter(([key]) => stage
    ? ['ASSESSMENT', 'SETTLEMENT', 'EXPENSE'].includes(key) || (key === 'SALE_RECEIPT' && stage.kind === 'SALE')
    : key !== 'SALE_RECEIPT');
  return (
    <>
      <h2>أرصدة المحافظ</h2>
      {data && (data.wallets.length
        ? <ul>{data.wallets.map(wallet => <li key={wallet.id}>{wallet.project} · <bdi>{displayMoney(wallet.balanceMinor, wallet.currency)}</bdi></li>)}</ul>
        : <p>تظهر المحافظ عند تسجيل أول حركة لكل مشروع وعملة.</p>)}

      <h2>{reversal ? 'عكس قيد' : 'ترحيل قيد'}</h2>
      {stage && <p>المرحلة: <strong>{stage.name}</strong></p>}
      {reversal && <p>{reversal.description} · <bdi>{displayMoney(reversal.amountMinor, reversal.currency)}</bdi></p>}
      <form onSubmit={submit} style={gridStyle} key={reversal?.id ?? 'entry'}>
        {!reversal && <>
          <label style={fieldStyle}>نوع العملية<select value={kind} onChange={event => setKind(event.target.value as typeof kind)}>{availableKinds.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label style={fieldStyle}>المشروع<select disabled={Boolean(stage)} value={projectId} onChange={event => setProjectId(event.target.value)} required>{projects.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
          <label style={fieldStyle}>العملة<select name="currency" disabled={Boolean(stage)} defaultValue={stage?.currency ?? 'EGP'}><option>EGP</option><option>USD</option><option>SAR</option></select></label>
          <label style={fieldStyle}>المبلغ<input name="amount" inputMode="decimal" dir="ltr" pattern="[0-9]+([.][0-9]{1,2})?" required /></label>
          {kind === 'CONTRIBUTION' && <label style={fieldStyle}>الشريك<select key={projectId} name="memberId" required defaultValue=""><option value="" disabled>اختر الشريك</option>{project?.participations.map(({ user }) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>}
          {kind === 'TRANSFER' && <label style={fieldStyle}>المشروع المستلم<select key={projectId} name="targetProjectId" required defaultValue=""><option value="" disabled>اختر المشروع</option>{projects.filter(row => row.id !== projectId).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>}
        </>}
        <label style={fieldStyle}>{reversal ? 'سبب العكس' : 'البيان'}<input name="description" maxLength={300} required /></label>
        <div style={{ alignSelf: 'end' }}>
          <button style={buttonStyle} disabled={busy || (!reversal && !projects.length)}>{busy ? 'جاري الترحيل…' : reversal ? 'ترحيل القيد العكسي' : 'ترحيل'}</button>
          {reversal && <button type="button" style={buttonStyle} disabled={busy} onClick={() => setReversal(null)}>إلغاء</button>}
        </div>
      </form>
      <p role="status">{message}</p>

      <h2>أحدث القيود</h2>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', textAlign: 'right', borderCollapse: 'collapse' }}>
          <thead><tr>{['التاريخ', 'البيان', 'المدين', 'الدائن', 'المبلغ', 'الإجراء'].map(label => <th key={label} style={cellStyle}>{label}</th>)}</tr></thead>
          <tbody>{data?.entries.map(entry => (
            <tr key={entry.id}>
              <td style={cellStyle}>{new Date(entry.postedAt).toLocaleDateString('ar-EG')}</td>
              <td style={cellStyle}>{entry.description}</td>
              <td style={cellStyle}>{accountLabel(entry.debit, projects)}</td>
              <td style={cellStyle}>{accountLabel(entry.credit, projects)}</td>
              <td style={cellStyle}><bdi>{displayMoney(entry.amountMinor, entry.currency)}</bdi></td>
              <td style={cellStyle}>{entry.reversal ? 'تم العكس' : entry.reversesId ? 'قيد عكسي' : <button disabled={busy} onClick={() => setReversal(entry)}>عكس</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}
