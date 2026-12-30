import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
/** A QR code drawn as SVG paths: no image, no canvas, nothing for the CSP to refuse. */
export function Qr({ text, size = 220, label }) {
    const { count, path } = useMemo(() => {
        const code = qrcode(0, 'M');
        code.addData(text);
        code.make();
        const n = code.getModuleCount();
        let d = '';
        for (let row = 0; row < n; row++) {
            for (let col = 0; col < n; col++) {
                if (code.isDark(row, col))
                    d += `M${col + 2} ${row + 2}h1v1h-1z`;
            }
        }
        return { count: n + 4, path: d };
    }, [text]);
    return (_jsxs("svg", { width: size, height: size, viewBox: `0 0 ${count} ${count}`, role: "img", "aria-label": label, className: "qr", shapeRendering: "crispEdges", children: [_jsx("rect", { width: count, height: count, fill: "#fff" }), _jsx("path", { d: path, fill: "#16112e" })] }));
}
