export function AboutContent() {
  return <div className="space-y-4 text-sm leading-relaxed">
    <h2 className="text-xl font-semibold">About</h2>
    <p>AI Cost Intelligence and Prompt Optimization Platform for Large Language Models. A final-year project that shows what a prompt will cost and how to shorten it.</p>
    <p><b>Features:</b> prompt analysis, optimized prompts, cost prediction, usage dashboard, projects, API keys, team access, model price comparison.</p>
    <p><b>Stack:</b> Next.js, TypeScript, Tailwind CSS, Recharts, FastAPI.</p>
    <p><b>Team:</b> NLP, ML cost intelligence, backend and database, frontend.</p></div>;
}

export default function About() {
  return <main className="mx-auto max-w-3xl p-4 lg:p-8"><AboutContent /></main>;
}
