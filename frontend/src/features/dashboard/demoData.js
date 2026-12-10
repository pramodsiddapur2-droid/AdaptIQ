export const demoMetrics = [
  {
    title: "Learning hours",
    value: "12.5",
    detail: "of 16 hrs this week",
    change: "+18%",
    icon: "Clock3",
    tone: "bg-violet-500/[0.12] text-violet-300",
  },
  {
    title: "Courses in progress",
    value: "04",
    detail: "across 3 skill areas",
    change: "+1",
    icon: "BookOpenCheck",
    tone: "bg-blue-500/[0.12] text-blue-300",
  },
  {
    title: "Topics mastered",
    value: "12",
    detail: "this learning journey",
    change: "+3",
    icon: "BadgeCheck",
    tone: "bg-emerald-500/[0.12] text-emerald-300",
  },
  {
    title: "Current streak",
    value: "08",
    detail: "days in a row",
    change: "On track",
    icon: "Flame",
    tone: "bg-orange-500/[0.12] text-orange-300",
  },
];

export const weeklyActivity = [
  { day: "Mon", hours: 1.4 },
  { day: "Tue", hours: 2.2 },
  { day: "Wed", hours: 1.1 },
  { day: "Thu", hours: 2.8 },
  { day: "Fri", hours: 1.8 },
  { day: "Sat", hours: 2.4 },
  { day: "Sun", hours: 0.8 },
];

export const learningTracks = [
  {
    title: "Backend Engineering Foundations",
    category: "CORE PATH",
    progress: 72,
    next: "Database indexing",
    color: "bg-violet-400",
    icon: "Database",
    eta: "2 topics left",
  },
  {
    title: "Reliable API Design",
    category: "PRODUCTION-CRITICAL",
    progress: 48,
    next: "Error handling patterns",
    color: "bg-blue-400",
    icon: "Network",
    eta: "4 topics left",
  },
  {
    title: "Cloud Deployment Essentials",
    category: "IN PROGRESS",
    progress: 31,
    next: "Container fundamentals",
    color: "bg-fuchsia-400",
    icon: "Cloud",
    eta: "5 topics left",
  },
];

export const learningStrategy = [
  {
    label: "Build your foundation",
    description: "Strengthen core concepts before moving to advanced systems.",
    icon: "Layers3",
    badge: "FOUNDATION FIRST",
    tone: "text-violet-300 bg-violet-400/10",
  },
  {
    label: "Practice in context",
    description: "Apply each concept through a small, realistic exercise.",
    icon: "Workflow",
    badge: "HANDS-ON",
    tone: "text-blue-300 bg-blue-400/10",
  },
  {
    label: "Prepare for production",
    description: "Prioritize reliability, security, and operational readiness.",
    icon: "ShieldCheck",
    badge: "PRODUCTION-READY",
    tone: "text-emerald-300 bg-emerald-400/10",
  },
];
