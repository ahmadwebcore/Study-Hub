import { useEffect, useState } from 'react';
import { BookItem } from '../../types';
import { bookService } from '../../services/bookService';

export function LibraryDocumentPreview({ book, onClose }: { book: BookItem; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void bookService.getSignedDownloadUrl(book.fileUrl).then(result => {
      if (!active) return;
      setUrl(result.signedUrl);
      setError(result.error?.message || '');
    });
    return () => { active = false; };
  }, [book.fileUrl]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  return <div role="dialog" aria-modal="true" aria-label={book.title} className="fixed inset-0 z-[100] bg-black/70 p-4 flex items-center justify-center">
    <section className="bg-white rounded-xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden">
      <header className="p-4 flex gap-4 items-center border-b">
        <h2 className="font-bold flex-1">{book.title}</h2>
        {url && <a href={url} target="_blank" rel="noopener noreferrer" className="text-emerald-700">Open PDF</a>}
        <button onClick={onClose} className="border rounded-lg px-3 py-2">Close</button>
      </header>
      {error ? <p role="alert" className="p-6">{error}</p> : url ? <iframe title={book.title} src={url} className="w-full flex-1 border-0" /> : <p role="status" className="p-6">Loading document…</p>}
    </section>
  </div>;
}
