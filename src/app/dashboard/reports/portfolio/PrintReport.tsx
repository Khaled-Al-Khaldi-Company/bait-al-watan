'use client';

export default function PrintReport({ className }: { className?: string }) {
  return <button type="button" className={className} onClick={() => window.print()}>طباعة / حفظ PDF</button>;
}
