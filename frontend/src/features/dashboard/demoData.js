export const demoMetrics = [
  {
    title: "Learning hours",
    value: "12.5",
    detail: "of 16 hrs this week",
    change: "+18%",
    icon: "Clock3",
    tone: "bg-primary-container text-on-primary-container",
  },
  {
    title: "Courses in progress",
    value: "04",
    detail: "across 3 skill areas",
    change: "+1",
    icon: "BookOpenCheck",
    tone: "bg-secondary-container text-on-secondary-container",
  },
  {
    title: "Topics mastered",
    value: "12",
    detail: "this learning journey",
    change: "+3",
    icon: "BadgeCheck",
    tone: "bg-success-container text-on-success-container",
  },
  {
    title: "Current streak",
    value: "08",
    detail: "days in a row",
    change: "On track",
    icon: "Flame",
    tone: "bg-warning-container text-on-warning-container",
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
    color: "bg-primary",
    icon: "Database",
    eta: "2 topics left",
  },
  {
    title: "Reliable API Design",
    category: "PRODUCTION-CRITICAL",
    progress: 48,
    next: "Error handling patterns",
    color: "bg-primary",
    icon: "Network",
    eta: "4 topics left",
  },
  {
    title: "Cloud Deployment Essentials",
    category: "IN PROGRESS",
    progress: 31,
    next: "Container fundamentals",
    color: "bg-primary",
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
    tone: "text-on-primary-container bg-primary-container",
  },
  {
    label: "Practice in context",
    description: "Apply each concept through a small, realistic exercise.",
    icon: "Workflow",
    badge: "HANDS-ON",
    tone: "text-on-secondary-container bg-secondary-container",
  },
  {
    label: "Prepare for production",
    description: "Prioritize reliability, security, and operational readiness.",
    icon: "ShieldCheck",
    badge: "PRODUCTION-READY",
    tone: "text-on-success-container bg-success-container",
  },
];
