// Answers are told apart by colour and by shape, so they work for colour-blind players and in
// black-and-white screenshots too.

const SHAPES = [
  <circle key="c" cx="12" cy="12" r="8" />,
  <path key="d" d="M12 3.5 20.5 12 12 20.5 3.5 12Z" />,
  <path key="t" d="M12 4 21 19.5H3Z" />,
  <rect key="s" x="4.5" y="4.5" width="15" height="15" rx="2" />,
];

export const CHOICE_NAMES = ['circle', 'diamond', 'triangle', 'square'];

export function Shape({ index, size = 24 }: { index: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shape">
      {SHAPES[index % 4]}
    </svg>
  );
}
