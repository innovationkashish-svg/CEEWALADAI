import { Building2, FileText, HelpCircle, MessagesSquare, Settings, Smartphone, Swords, Target, Users } from "lucide-react";

export type SectionId = "cee" | "community" | "people" | "system";
export type ToolId = "papers" | "subject-quizzes" | "institute-tests" | "battle" | "community" | "users" | "app-control";

export type ToolDef = { id: ToolId; label: string; icon: React.ElementType; hint: string };
export type SectionDef = { id: SectionId; title: string; tagline: string; icon: React.ElementType; tools: ToolDef[] };

export const SECTIONS: SectionDef[] = [
  {
    id: "cee", title: "CEE content", tagline: "Questions, mock tests and past papers", icon: Target,
    tools: [
      { id: "subject-quizzes", label: "Subject quizzes", icon: HelpCircle, hint: "Add questions by subject, with LaTeX import" },
      { id: "institute-tests", label: "Institute tests", icon: Building2, hint: "Mock tests from coaching institutes" },
      { id: "papers", label: "Past papers", icon: FileText, hint: "Question papers as PDFs" },
      { id: "battle", label: "Battle questions", icon: Swords, hint: "Choose what comes up in battles" },
    ],
  },
  {
    id: "community", title: "Community", tagline: "Posts and replies from students", icon: MessagesSquare,
    tools: [{ id: "community", label: "Posts", icon: MessagesSquare, hint: "Reply, check reports, hide or remove posts" }],
  },
  {
    id: "people", title: "Students", tagline: "Accounts and devices", icon: Users,
    tools: [{ id: "users", label: "Students", icon: Users, hint: "Search, block, or reset a device" }],
  },
  {
    id: "system", title: "App", tagline: "Maintenance, updates and notifications", icon: Settings,
    tools: [{ id: "app-control", label: "App control", icon: Smartphone, hint: "Maintenance, updates and push" }],
  },
];

export const sectionById = (id: SectionId) => SECTIONS.find((s) => s.id === id)!;
