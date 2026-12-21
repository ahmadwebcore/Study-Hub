import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import type { TestItem } from '../../types';
import './printPaper.css';

// Keep the print sheet outside scroll containers and fixed dashboard overlays.
// This also handles Ctrl+P while the paper is open.
export function PrintPaper({ title, meta, children }: {
  title: string;
  meta: ReactNode;
  children: ReactNode;
}) {
  return createPortal(
    <article className="exam-print">
      <header>
        <strong>Global Science Academy · Fatehpur</strong>
        <h1 dir="auto">{title}</h1>
        <div>{meta}</div>
        <div>Name ________________________________ &emsp; Roll No. ______________</div>
      </header>
      {children}
    </article>,
    document.body
  );
}

export function TestPrintPaper({ test }: { test: TestItem }) {
  return <PrintPaper title={test.title} meta={<>
    {test.subjectName} · {test.date} · {test.durationMinutes} min · Total marks {test.totalMarks}
    {test.passingMarks != null && <> · Pass {test.passingMarks}</>}
  </>}>
    {test.syllabusCoverage && <p dir="auto">{test.syllabusCoverage}</p>}
    {test.instructions && <p dir="auto">{test.instructions}</p>}
    {test.questions?.map((question, index) => (
      <section key={question.id}>
        <b>Q{index + 1}. </b><bdi>{question.questionText}</bdi> <small>({question.marks} marks)</small>
        {!!question.options?.length && <div className="exam-options">
          {question.options.map((option, i) => (
            <span key={option.id}>{String.fromCharCode(65 + i)}. <bdi>{option.optionText}</bdi></span>
          ))}
        </div>}
      </section>
    ))}
  </PrintPaper>;
}
