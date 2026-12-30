import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { linkHandler, navigate } from '../lib/router';
import { Back, Check, Plus, Trash } from '../ui/Icons';
import { Shape } from '../ui/Shapes';
import { useToast } from '../ui/Toast';
import { Chrome } from './Chrome';
const blank = () => ({ text: '', choices: ['', '', '', ''], correct: 0, seconds: 20 });
const TIMES = [5, 10, 15, 20, 30, 45, 60, 90, 120];
export function Editor({ id }) {
    const toast = useToast();
    const [title, setTitle] = useState('');
    const [questions, setQuestions] = useState(id ? [] : [blank()]);
    const [loaded, setLoaded] = useState(id === null);
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (!id)
            return;
        api(`/v1/quizzes/${id}`)
            .then((quiz) => {
            setTitle(quiz.title);
            // Empty slots up to four, so a choice can be added in place.
            setQuestions(quiz.questions.map((q) => ({ ...q, choices: [...q.choices, '', '', ''].slice(0, Math.max(4, q.choices.length)) })));
            setLoaded(true);
        })
            .catch(() => navigate('/host', true));
    }, [id]);
    const change = (index, patch) => setQuestions((all) => all.map((q, i) => (i === index ? { ...q, ...patch } : q)));
    const save = async () => {
        setError(null);
        // Unused choice slots are dropped; the right answer keeps pointing at the same text.
        const cleaned = questions.map((q) => {
            const kept = q.choices.map((text, i) => ({ text: text.trim(), i })).filter((c) => c.text);
            return { text: q.text.trim(), choices: kept.map((c) => c.text), correct: Math.max(0, kept.findIndex((c) => c.i === q.correct)), seconds: q.seconds };
        });
        const bad = cleaned.findIndex((q, i) => !q.text || q.choices.length < 2 || !questions[i].choices[questions[i].correct]?.trim());
        if (!title.trim())
            return setError('Give the quiz a title.');
        if (bad >= 0)
            return setError(`Question ${bad + 1} needs text, at least two answers, and a right answer that is filled in.`);
        setSaving(true);
        try {
            const body = JSON.stringify({ title: title.trim(), questions: cleaned });
            await (id ? api(`/v1/quizzes/${id}`, { method: 'PUT', body }) : api('/v1/quizzes', { method: 'POST', body }));
            toast('Quiz saved');
            navigate('/host');
        }
        catch (e) {
            setError(e instanceof ApiError ? e.message : 'Could not save the quiz.');
            setSaving(false);
        }
    };
    if (!loaded)
        return _jsx(Chrome, { current: "quizzes", children: _jsx("p", { className: "muted", children: "Loading\u2026" }) });
    return (_jsx(Chrome, { current: "quizzes", children: _jsxs("div", { className: "stack", style: { '--gap': '20px', maxWidth: 780, margin: '0 auto' }, children: [_jsxs("a", { className: "btn ghost small", style: { justifySelf: 'start' }, href: "/host", onClick: linkHandler('/host'), children: [_jsx(Back, {}), " Your quizzes"] }), _jsx("h1", { children: id ? 'Edit quiz' : 'New quiz' }), _jsxs("label", { className: "field", children: ["Title", _jsx("input", { className: "input", maxLength: 100, value: title, onChange: (e) => setTitle(e.target.value), placeholder: "Friday team quiz" })] }), questions.map((q, index) => (_jsxs("section", { className: "card question-card", "aria-label": `Question ${index + 1}`, children: [_jsxs("div", { className: "row spread", children: [_jsxs("strong", { children: ["Question ", index + 1] }), _jsxs("div", { className: "row", style: { '--gap': '6px' }, children: [_jsxs("label", { className: "small muted row", style: { '--gap': '6px' }, children: ["Time", _jsx("select", { className: "input", style: { height: 34, width: 'auto' }, value: q.seconds, onChange: (e) => change(index, { seconds: Number(e.target.value) }), children: TIMES.map((t) => _jsxs("option", { value: t, children: [t, " s"] }, t)) })] }), _jsx("button", { type: "button", className: "btn icon-btn ghost danger", disabled: questions.length === 1, "aria-label": `Remove question ${index + 1}`, onClick: () => setQuestions((all) => all.filter((_, i) => i !== index)), children: _jsx(Trash, {}) })] })] }), _jsx("textarea", { className: "input", rows: 2, maxLength: 200, placeholder: "Ask something", "aria-label": "Question text", value: q.text, onChange: (e) => change(index, { text: e.target.value }) }), q.choices.map((choice, c) => (_jsxs("div", { className: "choice-row", children: [_jsx("span", { className: `choice-dot a${c}`, children: _jsx(Shape, { index: c, size: 18 }) }), _jsx("input", { className: "input", maxLength: 80, placeholder: c < 2 ? `Answer ${c + 1}` : `Answer ${c + 1} (optional)`, "aria-label": `Answer ${c + 1}`, value: choice, onChange: (e) => change(index, { choices: q.choices.map((x, i) => (i === c ? e.target.value : x)) }) }), _jsxs("button", { type: "button", className: "right-toggle", "aria-pressed": q.correct === c, onClick: () => change(index, { correct: c }), children: [_jsx(Check, {}), " ", q.correct === c ? 'Right' : 'Mark right'] })] }, c)))] }, index))), _jsxs("button", { type: "button", className: "btn", style: { justifySelf: 'start' }, disabled: questions.length >= 50, onClick: () => setQuestions((all) => [...all, blank()]), children: [_jsx(Plus, {}), " Add a question"] }), _jsxs("div", { className: "editor-bar row spread", children: [_jsx("span", { className: "error-text", role: "alert", children: error }), _jsxs("div", { className: "row", children: [_jsx("button", { type: "button", className: "btn", onClick: () => navigate('/host'), children: "Cancel" }), _jsx("button", { type: "button", className: "btn primary", disabled: saving, onClick: save, children: saving ? 'Saving…' : 'Save quiz' })] })] })] }) }));
}
