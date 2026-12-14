export const DISCLAIMER_TEXT = "AI-generated estimates are not a medical diagnosis.";

export const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Dashboard",
    description: "Application overview",
    icon: "LayoutDashboard",
  },
  {
    href: "/assessment",
    label: "Risk Assessment",
    description: "Structured health input",
    icon: "ClipboardList",
  },
  {
    href: "/results",
    label: "Results",
    description: "Prediction output",
    icon: "Activity",
  },
  {
    href: "/history",
    label: "History",
    description: "Past assessments",
    icon: "History",
  },
  {
    href: "/about",
    label: "About CardioAI",
    description: "Project & methodology",
    icon: "Info",
  },
  {
    href: "/privacy",
    label: "Privacy & Safety",
    description: "Data handling",
    icon: "ShieldCheck",
  },
] as const;

export const STORAGE_KEYS = {
  lastPrediction: "cardioai:last-prediction",
  lastAssessmentInput: "cardioai:last-assessment-input",
  assessmentHistory: "cardioai:assessment-history",
} as const;
