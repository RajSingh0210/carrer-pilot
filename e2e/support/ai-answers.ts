/** Valid answers in the shape each prompt asks for. They test the app, not the model. */

/** A question that the stand-in answers with "usage limit reached". */
export const LIMIT_MESSAGE = "Trigger the usage limit";

export const MENTOR_ANSWER = [
  "## Simple explanation\n\nVectors turn meaning into ",
  "numbers. <script>window.hacked = true</script>\n\n",
  "![pixel](https://evil.example/pixel.png)\n\n",
  "```ts\nconst nearest = rows.sort(byDistance)[0]; // a long line that has to scroll sideways on a phone\n```\n\n",
  "| Metric | Use |\n|---|---|\n| cosine | text |\n\n",
  "## Knowledge check\n\nWhy compare angles?",
];

type WeekInput = { week: number; modules: { id: string; name: string }[]; tasks: { id: string; kind: string; topics: string[] }[] };
const writeWeek = ({ week, modules, tasks }: WeekInput) => ({
  milestone: `Show a working piece by the end of week ${week}.`,
  modules: modules.map(({ id, name }) => ({ id, objectives: [`Use ${name} without a tutorial`], completionCriteria: ["You can explain each part aloud"] })),
  tasks: tasks.map(({ id, kind, topics }) => ({
    id,
    title: `${topics[0] ?? "Capstone"}: ${kind.toLowerCase()} session`,
    objective: "Solve a realistic problem on your own.",
    instructions: "Read the documentation. Build the smallest version that works.",
    completionCriteria: "Your example runs, and you can explain it.",
    difficulty: "MEDIUM",
  })),
});

type QuizInput = { count: { choiceQuestions: number; SHORT_ANSWER: number; CODING: number } };
const writeQuiz = ({ count }: QuizInput) => ({
  choiceQuestions: Array.from({ length: count.choiceQuestions }, (_, index) => ({
    topic: `Topic ${index + 1}`,
    prompt: `Question ${index + 1}: what does \`chunk\` do?`,
    code: null,
    explanation: "It splits text.",
    correct: "Splits text into parts",
    wrong: ["Deletes the text", "Encrypts the text", "Ranks the text"],
  })),
  writtenQuestions: [...Array<string>(count.SHORT_ANSWER).fill("SHORT_ANSWER"), ...Array<string>(count.CODING).fill("CODING")].map((type, index) => ({
    type,
    topic: `Written ${index + 1}`,
    prompt: `Explain part ${index + 1}.`,
    code: null,
    rubric: ["Names overlap", "Mentions context size"],
    explanation: "Overlap keeps context.",
  })),
});

type GradeInput = { id: string; rubric: { index: number }[] }[];
const grade = (items: GradeInput) => ({
  grades: items.map(({ id, rubric }) => ({ id, points: rubric.map(({ index }) => ({ index, met: index === 0 })), feedback: "Say why size matters." })),
});

const RESUME = {
  currentRole: "Full Stack Developer",
  yearsExperience: 4,
  skills: [{ slug: "react", evidence: "invoice screens in React" }],
  otherSkills: ["GraphQL"],
  projects: [{ name: "Invoice generator", description: "Generates invoices", technologies: ["React"], responsibilities: "Built it", url: null }],
};

export const writeAnswer = (name: string, input: string): object => {
  switch (name) {
    case "study_week":
      return writeWeek(JSON.parse(input) as WeekInput);
    case "practice_quiz":
      return writeQuiz(JSON.parse(input) as QuizInput);
    case "answer_grades":
      return grade(JSON.parse(input) as GradeInput);
    case "resume_analysis":
      return RESUME;
    default:
      throw new Error(`No stand-in answer for "${name}"`);
  }
};
