export const ONBOARDING_STEPS = [
  { id: "resume", label: "Resume", title: "Start with your resume", intro: "It saves typing. Skip this if you'd rather fill things in yourself." },
  { id: "personal", label: "About you", title: "About you", intro: "Where you are today." },
  { id: "skills", label: "Skills", title: "Your skills", intro: "Your own estimate of each skill. The assessment then measures your actual level." },
  { id: "projects", label: "Projects", title: "Your projects", intro: "Work you could talk about in an interview." },
  { id: "objective", label: "Goal", title: "Your goal", intro: "The job you want, and the time you have to prepare." },
] as const;

export type OnboardingStepId = (typeof ONBOARDING_STEPS)[number]["id"];

export const parseStep = (value: string | string[] | undefined): OnboardingStepId =>
  ONBOARDING_STEPS.find((step) => step.id === value)?.id ?? "resume";
