import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
function Icon({ children, ...props }) {
    return (_jsx("svg", { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", ...props, children: children }));
}
export const Close = () => _jsx(Icon, { children: _jsx("path", { d: "M6 6l12 12M18 6 6 18" }) });
export const Check = () => _jsx(Icon, { children: _jsx("path", { d: "m5 12.5 4.5 4.5L19 7.5" }) });
export const Plus = () => _jsx(Icon, { children: _jsx("path", { d: "M12 5v14M5 12h14" }) });
export const Play = () => _jsx(Icon, { children: _jsx("path", { d: "M8 5.5v13l10-6.5-10-6.5Z" }) });
export const Edit = () => _jsx(Icon, { children: _jsx("path", { d: "M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" }) });
export const Copy = () => _jsxs(Icon, { children: [_jsx("rect", { x: "8", y: "8", width: "12", height: "12", rx: "2" }), _jsx("path", { d: "M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" })] });
export const Trash = () => _jsx(Icon, { children: _jsx("path", { d: "M4.5 7h15M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8l1-12M9 7V4.8A.8.8 0 0 1 9.8 4h4.4a.8.8 0 0 1 .8.8V7" }) });
export const Lock = () => _jsxs(Icon, { children: [_jsx("rect", { x: "5", y: "10.5", width: "14", height: "9.5", rx: "2" }), _jsx("path", { d: "M8 10.5V8a4 4 0 0 1 8 0v2.5" })] });
export const Unlock = () => _jsxs(Icon, { children: [_jsx("rect", { x: "5", y: "10.5", width: "14", height: "9.5", rx: "2" }), _jsx("path", { d: "M8 10.5V8a4 4 0 0 1 7.7-1.5" })] });
export const Next = () => _jsx(Icon, { children: _jsx("path", { d: "M5 12h13M13 6l6 6-6 6" }) });
export const Back = () => _jsx(Icon, { children: _jsx("path", { d: "M19 12H6M11 6l-6 6 6 6" }) });
export const Users = () => _jsxs(Icon, { children: [_jsx("circle", { cx: "9", cy: "9", r: "3.4" }), _jsx("path", { d: "M2.8 19.5c1-3 3.4-4.6 6.2-4.6s5.2 1.6 6.2 4.6" }), _jsx("path", { d: "M15.5 5.8a3.3 3.3 0 0 1 0 6.4M17.5 14.9c1.8.6 3.1 2 3.7 4.6" })] });
export const Trophy = () => _jsx(Icon, { children: _jsx("path", { d: "M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" }) });
export const External = () => _jsx(Icon, { children: _jsx("path", { d: "M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" }) });
export const Info = () => _jsxs(Icon, { children: [_jsx("circle", { cx: "12", cy: "12", r: "8.5" }), _jsx("path", { d: "M12 11v5M12 8h.01" })] });
export const Refresh = () => _jsx(Icon, { children: _jsx("path", { d: "M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" }) });
export const Bot = () => _jsxs(Icon, { children: [_jsx("rect", { x: "5", y: "8", width: "14", height: "11", rx: "3" }), _jsx("path", { d: "M12 4v4M9.5 13h.01M14.5 13h.01M9.5 16h5" })] });
export const Phone = () => _jsxs(Icon, { children: [_jsx("rect", { x: "7", y: "2.8", width: "10", height: "18.4", rx: "2.2" }), _jsx("path", { d: "M11 18h2" })] });
export const Stop = () => _jsx(Icon, { children: _jsx("rect", { x: "6", y: "6", width: "12", height: "12", rx: "2" }) });
export const Wifi = () => _jsx(Icon, { children: _jsx("path", { d: "M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 15.8a4.8 4.8 0 0 1 6.4 0M12 19.5h.01" }) });
