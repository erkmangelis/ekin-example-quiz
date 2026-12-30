import { QuizSocket } from '../lib/session';
// Demo only: practice players, so one person can try a game alone. Each is a real WebSocket
// client of its own, speaking the same protocol as a phone. They cannot know the right answer
// (no phone can before the reveal), so they guess, some fast and some slow.
const NAMES = ['Mira', 'Tomas', 'Aiko', 'Femi', 'Lena', 'Ravi', 'Noor', 'Jonas', 'Sofia', 'Kenji'];
const bots = [];
export const Practice = {
    count: () => bots.length,
    add(pin, how) {
        for (let i = 0; i < how && bots.length < NAMES.length; i++) {
            const name = NAMES[bots.length];
            const key = `practice-${pin}-${name}-${Math.random().toString(36).slice(2, 10)}`;
            let answeredIndex = -1;
            const socket = new QuizSocket({
                pin,
                name,
                storageKey: null,
                onJoined: (s) => s.input({ action: 'play', name, rejoin: key }),
                onError: () => { },
                onState: (state) => {
                    if (state.phase !== 'question' || answeredIndex === state.index || !state.question?.choices)
                        return;
                    answeredIndex = state.index;
                    const choices = state.question.choices.length;
                    const delay = 1500 + Math.random() * Math.min(9000, (state.remainingMs ?? 10_000) * 0.8);
                    window.setTimeout(() => socket.input({ action: 'answer', question: state.index, choice: Math.floor(Math.random() * choices) }), delay);
                },
            });
            bots.push(socket);
        }
    },
    removeAll() {
        bots.splice(0).forEach((bot) => bot.close());
    },
};
