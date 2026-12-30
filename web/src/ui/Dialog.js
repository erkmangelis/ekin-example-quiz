import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef } from 'react';
import { Close } from './Icons';
/** A modal that traps focus, closes on Escape and on a click outside, and gives focus back on close. */
export function Dialog({ title, onClose, children, footer, drawer }) {
    const panel = useRef(null);
    useEffect(() => {
        const opener = document.activeElement;
        const first = panel.current?.querySelector('input, select, textarea, button:not([data-close])');
        (first ?? panel.current)?.focus();
        const onKey = (event) => {
            if (event.key === 'Escape')
                onClose();
            if (event.key !== 'Tab' || !panel.current)
                return;
            const items = [...panel.current.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')];
            const [head, tail] = [items[0], items[items.length - 1]];
            if (event.shiftKey && document.activeElement === head) {
                tail?.focus();
                event.preventDefault();
            }
            else if (!event.shiftKey && document.activeElement === tail) {
                head?.focus();
                event.preventDefault();
            }
        };
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
            opener?.focus?.();
        };
    }, [onClose]);
    return (_jsx("div", { className: drawer ? 'overlay drawer-overlay' : 'overlay', onMouseDown: (event) => event.target === event.currentTarget && onClose(), children: _jsxs("div", { ref: panel, className: drawer ? 'drawer' : 'dialog', role: "dialog", "aria-modal": "true", "aria-label": title, tabIndex: -1, children: [_jsxs("header", { children: [_jsx("h2", { children: title }), _jsx("button", { type: "button", className: "btn ghost icon-btn", onClick: onClose, "aria-label": "Close", "data-close": true, children: _jsx(Close, {}) })] }), _jsx("div", { className: "body", children: children }), footer && _jsx("footer", { children: footer })] }) }));
}
