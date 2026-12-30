import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useState } from 'react';
const ToastContext = createContext(() => { });
export function ToastProvider({ children }) {
    const [message, setMessage] = useState(null);
    const show = useCallback((text) => {
        setMessage(text);
        window.setTimeout(() => setMessage((current) => (current === text ? null : current)), 3200);
    }, []);
    return (_jsxs(ToastContext.Provider, { value: show, children: [children, _jsx("div", { "aria-live": "polite", className: "sr-only", children: message }), message && _jsx("div", { className: "toast", role: "status", children: message })] }));
}
export const useToast = () => useContext(ToastContext);
