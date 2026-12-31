import type { SkillCategory } from "@careerpilot/shared-types";

type CatalogueSkill = {
  slug: string;
  name: string;
  category: SkillCategory;
  /** Ways the skill is written in a resume, matched without regard to case. */
  aliases: string[];
  /** Matched with exact case, for names that are also everyday words. */
  exactAliases?: string[];
};

/** Reference data. `npm run db:seed` copies it to the database, in this order. */
export const SKILL_CATALOGUE: CatalogueSkill[] = [
  { slug: "javascript", name: "JavaScript", category: "PROGRAMMING_LANGUAGES", aliases: ["javascript", "es6"], exactAliases: ["JS"] },
  { slug: "typescript", name: "TypeScript", category: "PROGRAMMING_LANGUAGES", aliases: ["typescript"] },
  { slug: "python", name: "Python", category: "PROGRAMMING_LANGUAGES", aliases: ["python"] },
  { slug: "html-css", name: "HTML and CSS", category: "FRONTEND", aliases: ["html", "html5", "css", "css3"] },
  { slug: "react", name: "React", category: "FRONTEND", aliases: ["react.js", "reactjs"], exactAliases: ["React", "MERN"] },
  { slug: "nextjs", name: "Next.js", category: "FRONTEND", aliases: ["next.js", "nextjs"] },
  { slug: "nodejs", name: "Node.js", category: "BACKEND", aliases: ["node.js", "nodejs"], exactAliases: ["Node", "MERN"] },
  { slug: "express", name: "Express", category: "BACKEND", aliases: ["express.js", "expressjs"], exactAliases: ["Express", "MERN"] },
  { slug: "rest-apis", name: "REST APIs", category: "BACKEND", aliases: ["rest api", "rest apis", "restful"] },
  { slug: "postgresql", name: "PostgreSQL", category: "DATABASES", aliases: ["postgresql", "postgres"] },
  { slug: "mongodb", name: "MongoDB", category: "DATABASES", aliases: ["mongodb", "mongoose"], exactAliases: ["MERN"] },
  { slug: "database-design", name: "Database design", category: "DATABASES", aliases: ["database design", "schema design", "data modeling", "data modelling"] },
  { slug: "redis", name: "Redis", category: "DATABASES", aliases: ["redis"] },
  { slug: "docker", name: "Docker", category: "CLOUD_DEVOPS", aliases: ["docker"] },
  { slug: "aws", name: "AWS", category: "CLOUD_DEVOPS", aliases: ["aws", "amazon web services", "ec2"] },
  { slug: "ci-cd", name: "CI/CD", category: "CLOUD_DEVOPS", aliases: ["ci/cd", "github actions", "jenkins", "continuous integration"] },
  { slug: "git", name: "Git", category: "CLOUD_DEVOPS", aliases: ["git"] },
  { slug: "llm-apis", name: "LLM APIs", category: "AI_ML", aliases: ["llm", "llms", "openai api", "openai"] },
  { slug: "prompt-engineering", name: "Prompt engineering", category: "AI_ML", aliases: ["prompt engineering"] },
  { slug: "structured-outputs", name: "Structured outputs", category: "AI_ML", aliases: ["structured outputs", "structured output"] },
  { slug: "tool-calling", name: "Function and tool calling", category: "AI_ML", aliases: ["function calling", "tool calling"] },
  { slug: "embeddings", name: "Embeddings", category: "AI_ML", aliases: ["embeddings"] },
  { slug: "vector-databases", name: "Vector databases", category: "AI_ML", aliases: ["vector database", "vector databases", "pgvector", "pinecone", "weaviate", "qdrant"] },
  { slug: "rag", name: "RAG", category: "AI_ML", aliases: ["retrieval-augmented generation", "retrieval augmented generation"], exactAliases: ["RAG"] },
  { slug: "ai-agents", name: "AI agents", category: "AI_ML", aliases: ["ai agents", "ai agent", "langgraph"] },
  { slug: "ai-evaluation", name: "AI evaluation", category: "AI_ML", aliases: ["ai evaluation", "llm evaluation"] },
  { slug: "system-design", name: "System design", category: "FUNDAMENTALS", aliases: ["system design"] },
  { slug: "dsa", name: "Data structures and algorithms", category: "FUNDAMENTALS", aliases: ["data structures", "algorithms"], exactAliases: ["DSA"] },
];

type CatalogueRole = {
  slug: string;
  title: string;
  /** Skill slug to [required level out of 100, importance out of 5]. */
  skills: Record<string, [requiredLevel: number, importance: number]>;
};

/** Requirements are editorial judgements about a mid-level hire, not measured from job adverts. */
export const ROLE_CATALOGUE: CatalogueRole[] = [
  {
    slug: "ai-full-stack-engineer",
    title: "AI Full Stack Engineer",
    skills: {
      javascript: [80, 4], typescript: [80, 5], python: [65, 4],
      react: [75, 4], nextjs: [75, 4], nodejs: [75, 4], express: [65, 3], "rest-apis": [80, 4],
      postgresql: [70, 4], "database-design": [70, 4], redis: [55, 2],
      docker: [60, 3], aws: [60, 3], "ci-cd": [55, 2],
      "llm-apis": [80, 5], "prompt-engineering": [75, 4], "structured-outputs": [75, 4], "tool-calling": [75, 5],
      embeddings: [70, 4], "vector-databases": [70, 4], rag: [80, 5], "ai-agents": [70, 4], "ai-evaluation": [65, 4],
      "system-design": [65, 4], dsa: [65, 3],
    },
  },
  {
    slug: "full-stack-engineer",
    title: "Full Stack Engineer",
    skills: {
      javascript: [80, 5], typescript: [80, 5], "html-css": [70, 3],
      react: [80, 5], nextjs: [70, 4], nodejs: [75, 5], express: [70, 3], "rest-apis": [80, 5],
      postgresql: [70, 4], "database-design": [70, 4], redis: [50, 2],
      docker: [60, 3], aws: [55, 3], "ci-cd": [55, 3], git: [70, 3],
      "system-design": [65, 4], dsa: [65, 4],
    },
  },
  {
    slug: "backend-engineer",
    title: "Backend Engineer",
    skills: {
      javascript: [75, 4], typescript: [80, 5], nodejs: [85, 5], express: [75, 4], "rest-apis": [85, 5],
      postgresql: [80, 5], "database-design": [80, 5], redis: [65, 3],
      docker: [70, 4], aws: [65, 4], "ci-cd": [65, 3], git: [70, 3],
      "system-design": [75, 5], dsa: [70, 4],
    },
  },
];
