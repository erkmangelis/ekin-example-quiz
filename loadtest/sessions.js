// k6 load test for the quiz server: docs/load-testing.md.
// setup() makes a library, a long quiz and ROOMS games through the HTTP API. One host per game
// claims it, starts it and moves it on every second and a half. Players open a session, join a
// game by its PIN, take a place with a nickname, answer every question they see, then leave and
// start again as someone new. It measures how long taking a place takes to show in the room's
// state, and counts any reliable message that went missing and any error that is not part of play.
import http from "k6/http";
import exec from "k6/execution";
import { WebSocket } from "k6/websockets";
import { setInterval, setTimeout, clearInterval } from "k6/timers";
import { Counter, Rate, Trend } from "k6/metrics";

const base = __ENV.BASE_URL || "ws://localhost:8080";
const httpBase = base.replace(/^ws/, "http");
const rooms = Number(__ENV.ROOMS || 5);
const seconds = Number(__ENV.SESSION_SECONDS || 10);
const duration = __ENV.DURATION || "30s";

const joinLatency = new Trend("join_latency", true);
const welcomed = new Rate("sessions_welcomed");
const gaps = new Counter("reliable_gaps");
const errors = new Counter("protocol_errors");
const answers = new Counter("answers_sent");
const states = new Counter("state_messages");

// Refusals a real game produces too: an answer that arrives as the question closes, say.
const partOfPlay = new Set(["too-late", "already-answered", "wrong-phase", "game-over"]);

export const options = {
  scenarios: {
    hosts: { executor: "per-vu-iterations", exec: "host", vus: rooms, iterations: 1, maxDuration: duration },
    players: { executor: "constant-vus", exec: "player", vus: Number(__ENV.VUS || 20), duration, startTime: "1s" },
  },
  thresholds: {
    sessions_welcomed: ["rate>0.99"],
    join_latency: ["p(95)<250"],
    reliable_gaps: ["count==0"],
    protocol_errors: ["count==0"],
  },
};

export function setup() {
  const library = http.post(`${httpBase}/v1/libraries`).json();
  const headers = { "X-Library-Key": library.key, "Content-Type": "application/json" };
  const questions = [];
  for (let i = 0; i < 50; i++) {
    questions.push({ text: `Question ${i + 1}?`, choices: ["A", "B", "C", "D"], correct: i % 4, seconds: 5 });
  }
  const quiz = http.post(`${httpBase}/v1/quizzes`, JSON.stringify({ title: "Load test", questions }), { headers }).json();
  const games = [];
  for (let i = 0; i < rooms; i++) {
    games.push(http.post(`${httpBase}/v1/games`, JSON.stringify({ quizId: quiz.id }), { headers }).json());
  }
  return { games };
}

function connect(onWelcome, onMessage) {
  const ws = new WebSocket(`${base}/ws`);
  let lastSeq = 0;
  ws.onopen = () => ws.send(JSON.stringify({ type: "hello", versions: [1], name: `vu-${__VU}` }));
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.seq) {
      if (message.seq !== lastSeq + 1) gaps.add(1);
      lastSeq = message.seq;
    }
    if (message.type === "welcome") {
      welcomed.add(true);
      onWelcome(message);
    } else if (message.type === "error" && !partOfPlay.has(message.code)) {
      errors.add(1);
      console.warn(`error ${message.code}: ${message.message}`);
    } else {
      if (message.type === "state") states.add(1);
      onMessage(message);
    }
  };
  return ws;
}

export function host(data) {
  // One host per game. Not by __VU: k6 hands out VU numbers across both scenarios in no fixed order,
  // so two hosts could take the same game (the second takes over, the first is refused as not-host).
  const game = data.games[exec.scenario.iterationInTest % data.games.length];
  const ws = connect(() => ws.send(JSON.stringify({ type: "join", room: game.pin })), (message) => {
    if (message.type !== "joined") return;
    const input = (d) => ws.send(JSON.stringify({ type: "input", room: game.pin, data: d }));
    input({ action: "host", key: game.hostKey });
    // Start once someone is in, then keep the game moving.
    const timer = setInterval(() => { input({ action: "start" }); input({ action: "next" }); }, 1500);
    setTimeout(() => { clearInterval(timer); ws.close(1000); }, 3_600_000);
  });
}

export function player(data) {
  const game = data.games[__VU % data.games.length];
  const name = `p${__VU}-${__ITER}`;
  let playerId = null;
  let sentAt = 0;
  let placed = false;
  let answered = -1;
  const timers = [];
  const ws = connect(() => {
    ws.send(JSON.stringify({ type: "join", room: game.pin }));
  }, (message) => {
    // The game tells this phone alone which player it is (a direct message); the state never does.
    if (message.type === "direct" && message.data.kind === "you" && message.data.player) playerId = message.data.player;
    const state = message.type === "state" ? message.data : message.type === "joined" ? message.state : null;
    if (message.type === "joined" && !placed && sentAt === 0) {
      sentAt = Date.now();
      ws.send(JSON.stringify({ type: "input", room: game.pin, data: { action: "play", name, rejoin: `rejoin-${name}-0000000000` } }));
      timers.push(setTimeout(() => { timers.forEach(clearInterval); ws.close(1000); }, seconds * 1000));
    }
    if (!state) return;
    if (!placed && playerId && state.players.some((p) => p.id === playerId)) {
      placed = true;
      joinLatency.add(Date.now() - sentAt);
    }
    if (placed && state.phase === "question" && answered !== state.index && state.question.choices) {
      answered = state.index;
      answers.add(1);
      const index = state.index;
      timers.push(setTimeout(() => ws.send(JSON.stringify({ type: "input", room: game.pin, data: { action: "answer", question: index, choice: Math.floor(Math.random() * 4) } })), Math.random() * 2000));
    }
  });
}
