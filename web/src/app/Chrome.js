import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { linkHandler } from '../lib/router';
/** The host's workspace frame: brand and tabs. Games and phones use the stage instead. */
export function Chrome({ children, current }) {
    return (_jsxs(_Fragment, { children: [_jsx("header", { className: "topbar", children: _jsxs("div", { className: "topbar-inner", children: [_jsxs("a", { className: "brand", href: "/", onClick: linkHandler('/'), children: [_jsx("img", { src: "/favicon.svg", alt: "", width: "28", height: "28" }), " Quizroom"] }), _jsxs("nav", { className: "tabs", "aria-label": "Host", children: [_jsx("a", { href: "/host", onClick: linkHandler('/host'), "aria-current": current === 'quizzes' ? 'page' : undefined, children: "Quizzes" }), _jsx("a", { href: "/host/results", onClick: linkHandler('/host/results'), "aria-current": current === 'results' ? 'page' : undefined, children: "Results" })] })] }) }), _jsx("main", { className: "page", children: children })] }));
}
