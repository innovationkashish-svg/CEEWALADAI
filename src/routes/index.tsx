import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { TABS, type CeeSearch, type CeeTab } from "@/components/cee/ui";
import { HomeTab } from "@/components/cee/HomeTab";
import { BookmarksView, ModuleView, PapersView, SubjectView, SubjectsView, TestsTab } from "@/components/cee/TestsTab";
import { HistoryView, PerformanceTab, StreakView } from "@/components/cee/PerformanceTab";
import { ContactTab, LeadersView } from "@/components/cee/CommunityContact";
import { PlayerView, ResultView, StartView } from "@/components/cee/Player";
import { InstituteTestsView } from "@/components/cee/InstituteTests";
import { useInstituteTests } from "@/lib/instituteTests";

const VIEWS = ["institutes", "papers", "subjects", "subject", "module", "bookmarks", "streak", "history", "leaders"] as const;
const str = (v: unknown, max = 200) => (typeof v === "string" && v ? v.slice(0, max) : undefined);

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "CEE Wala Dai" }] }),
  validateSearch: (s: Record<string, unknown>): CeeSearch => ({
    tab: TABS.includes(s.tab as CeeTab) ? (s.tab as CeeTab) : undefined,
    view: VIEWS.includes(s.view as never) ? (s.view as CeeSearch["view"]) : undefined,
    subject: str(s.subject, 40),
    module: str(s.module, 80),
    test: str(s.test),
    play: s.play === 1 || s.play === "1" ? 1 : undefined,
    result: str(s.result, 64),
  }),
  component: CeeApp,
});

function CeeApp() {
  const search = Route.useSearch();
  useInstituteTests(); // loads institute mocks so their tests, sessions and results resolve
  const playing = Boolean(search.test && search.play);
  const screenKey = JSON.stringify({ ...search, play: undefined });

  return (
    <AppShell>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={screenKey} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          <Screen search={search} />
        </motion.div>
      </AnimatePresence>
      {playing && <PlayerView key={search.test} testKey={search.test!} />}
    </AppShell>
  );
}

function Screen({ search }: { search: CeeSearch }) {
  if (search.result) return <ResultView attemptId={search.result} />;
  if (search.test) return <StartView testKey={search.test} />;
  switch (search.view) {
    case "institutes": return <InstituteTestsView />;
    case "papers": return <PapersView />;
    case "subjects": return <SubjectsView />;
    case "subject": return <SubjectView subject={search.subject ?? ""} />;
    case "module": return <ModuleView subject={search.subject ?? ""} module={search.module ?? ""} />;
    case "bookmarks": return <BookmarksView />;
    case "streak": return <StreakView />;
    case "history": return <HistoryView />;
    case "leaders": return <LeadersView />;
  }
  switch (search.tab) {
    case "tests": return <TestsTab />;
    case "performance": return <PerformanceTab />;
    case "contact": return <ContactTab />;
    default: return <HomeTab />;
  }
}
