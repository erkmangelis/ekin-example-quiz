import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { linkHandler, navigate } from '../lib/router';
import type { Question, QuizDetail } from '../lib/types';
import { Back, Check, Plus, Trash } from '../ui/Icons';
import { Shape } from '../ui/Shapes';
import { useToast } from '../ui/Toast';
import { Chrome } from './Chrome';

const blank = (): Question => ({ text: '', choices: ['', '', '', ''], correct: 0, seconds: 20 });
const TIMES = [5, 10, 15, 20, 30, 45, 60, 90, 120];

export function Editor({ id }: { id: string | null }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [questions, setQuestions] = useState<Question[]>(id ? [] : [blank()]);
  const [loaded, setLoaded] = useState(id === null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    api<QuizDetail>(`/v1/quizzes/${id}`)
      .then((quiz) => {
        setTitle(quiz.title);
        // Empty slots up to four, so a choice can be added in place.
        setQuestions(quiz.questions.map((q) => ({ ...q, choices: [...q.choices, '', '', ''].slice(0, Math.max(4, q.choices.length)) })));
        setLoaded(true);
      })
      .catch(() => navigate('/host', true));
  }, [id]);

  const change = (index: number, patch: Partial<Question>) =>
    setQuestions((all) => all.map((q, i) => (i === index ? { ...q, ...patch } : q)));

  const save = async () => {
    setError(null);
    // Unused choice slots are dropped; the right answer keeps pointing at the same text.
    const cleaned = questions.map((q) => {
      const kept = q.choices.map((text, i) => ({ text: text.trim(), i })).filter((c) => c.text);
      return { text: q.text.trim(), choices: kept.map((c) => c.text), correct: Math.max(0, kept.findIndex((c) => c.i === q.correct)), seconds: q.seconds };
    });
    const bad = cleaned.findIndex((q, i) => !q.text || q.choices.length < 2 || !questions[i]!.choices[questions[i]!.correct]?.trim());
    if (!title.trim()) return setError('Give the quiz a title.');
    if (bad >= 0) return setError(`Question ${bad + 1} needs text, at least two answers, and a right answer that is filled in.`);
    setSaving(true);
    try {
      const body = JSON.stringify({ title: title.trim(), questions: cleaned });
      await (id ? api(`/v1/quizzes/${id}`, { method: 'PUT', body }) : api('/v1/quizzes', { method: 'POST', body }));
      toast('Quiz saved');
      navigate('/host');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the quiz.');
      setSaving(false);
    }
  };

  if (!loaded) return <Chrome current="quizzes"><p className="muted">Loading…</p></Chrome>;

  return (
    <Chrome current="quizzes">
      <div className="stack" style={{ '--gap': '20px', maxWidth: 780, margin: '0 auto' } as React.CSSProperties}>
        <a className="btn ghost small" style={{ justifySelf: 'start' }} href="/host" onClick={linkHandler('/host')}><Back /> Your quizzes</a>
        <h1>{id ? 'Edit quiz' : 'New quiz'}</h1>
        <label className="field">Title
          <input className="input" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Friday team quiz" />
        </label>

        {questions.map((q, index) => (
          <section key={index} className="card question-card" aria-label={`Question ${index + 1}`}>
            <div className="row spread">
              <strong>Question {index + 1}</strong>
              <div className="row" style={{ '--gap': '6px' } as React.CSSProperties}>
                <label className="small muted row" style={{ '--gap': '6px' } as React.CSSProperties}>Time
                  <select className="input" style={{ height: 34, width: 'auto' }} value={q.seconds} onChange={(e) => change(index, { seconds: Number(e.target.value) })}>
                    {TIMES.map((t) => <option key={t} value={t}>{t} s</option>)}
                  </select>
                </label>
                <button type="button" className="btn icon-btn ghost danger" disabled={questions.length === 1} aria-label={`Remove question ${index + 1}`} onClick={() => setQuestions((all) => all.filter((_, i) => i !== index))}><Trash /></button>
              </div>
            </div>
            <textarea className="input" rows={2} maxLength={200} placeholder="Ask something" aria-label="Question text" value={q.text} onChange={(e) => change(index, { text: e.target.value })} />
            {q.choices.map((choice, c) => (
              <div key={c} className="choice-row">
                <span className={`choice-dot a${c}`}><Shape index={c} size={18} /></span>
                <input className="input" maxLength={80} placeholder={c < 2 ? `Answer ${c + 1}` : `Answer ${c + 1} (optional)`} aria-label={`Answer ${c + 1}`} value={choice}
                  onChange={(e) => change(index, { choices: q.choices.map((x, i) => (i === c ? e.target.value : x)) })} />
                <button type="button" className="right-toggle" aria-pressed={q.correct === c} onClick={() => change(index, { correct: c })}>
                  <Check /> {q.correct === c ? 'Right' : 'Mark right'}
                </button>
              </div>
            ))}
          </section>
        ))}

        <button type="button" className="btn" style={{ justifySelf: 'start' }} disabled={questions.length >= 50} onClick={() => setQuestions((all) => [...all, blank()])}><Plus /> Add a question</button>

        <div className="editor-bar row spread">
          <span className="error-text" role="alert">{error}</span>
          <div className="row">
            <button type="button" className="btn" onClick={() => navigate('/host')}>Cancel</button>
            <button type="button" className="btn primary" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save quiz'}</button>
          </div>
        </div>
      </div>
    </Chrome>
  );
}
