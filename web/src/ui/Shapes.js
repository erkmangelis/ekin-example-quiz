import { jsx as _jsx } from "react/jsx-runtime";
// Answers are told apart by colour and by shape, so they work for colour-blind players and in
// black-and-white screenshots too.
const SHAPES = [
    _jsx("circle", { cx: "12", cy: "12", r: "8" }, "c"),
    _jsx("path", { d: "M12 3.5 20.5 12 12 20.5 3.5 12Z" }, "d"),
    _jsx("path", { d: "M12 4 21 19.5H3Z" }, "t"),
    _jsx("rect", { x: "4.5", y: "4.5", width: "15", height: "15", rx: "2" }, "s"),
];
export const CHOICE_NAMES = ['circle', 'diamond', 'triangle', 'square'];
export function Shape({ index, size = 24 }) {
    return (_jsx("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true", className: "shape", children: SHAPES[index % 4] }));
}
