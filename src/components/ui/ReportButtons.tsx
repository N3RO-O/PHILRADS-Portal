import { useState } from 'react';
import { FileText, Loader2, Printer } from 'lucide-react';
import type { Report } from '../../lib/report/types';
import { saveAsPdf } from '../../lib/report/pdf';

/**
 * "Word" downloads the report as a .docx to edit; "PDF" opens the print dialog to save it as a PDF
 * or print it. The report is put together only when a button is pressed.
 */
export function ReportButtons({ build, className = '' }: { build: () => Report; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const word = async () => {
    setBusy(true);
    setError('');
    try {
      const { downloadWord } = await import('../../lib/report/word');
      await downloadWord(build());
    } catch (e) {
      console.error('[report] word', e);
      setError('The Word file could not be made. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1 gap-2 sm:flex-none" onClick={word} disabled={busy} title="Download a report to edit in Word, with charts">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />}
          Word
        </button>
        <button type="button" className="btn-ghost flex-1 gap-2 sm:flex-none" onClick={() => saveAsPdf(build())} title="Print the report or save it as a PDF">
          <Printer className="h-4 w-4" aria-hidden />
          PDF
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-status-out">
          {error}
        </p>
      )}
    </div>
  );
}
