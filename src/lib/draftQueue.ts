// Serialize full answer snapshots. While a write is pending, keep only the
// newest edit to each question. Final submission sends a complete snapshot.
export function draftQueue<T extends { questionId: string }>(
  write: (answer: T) => Promise<{success:boolean}>,
  report: (pending: boolean, failed: boolean) => void
) {
  const waiting = new Map<string,T>();
  const failed = new Set<string>();
  let running: Promise<void> | undefined;
  async function drain() {
    while (waiting.size) {
      const answer = waiting.values().next().value!;
      waiting.delete(answer.questionId);
      try {
        if ((await Promise.resolve().then(() => write(answer))).success) failed.delete(answer.questionId);
        else failed.add(answer.questionId);
      } catch {
        failed.add(answer.questionId);
      }
    }
    running = undefined;
    report(false, failed.size > 0);
  }
  return {
    enqueue(answer: T) {
      waiting.set(answer.questionId, answer);
      report(true, failed.size > 0);
      running ??= drain();
    },
    async flush() { while (running) await running; },
  };
}
