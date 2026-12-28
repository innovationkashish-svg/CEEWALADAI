import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ExternalLink, Mail, MessageCircle, Phone, Users } from "lucide-react";
import { BackBar, Leaderboard, List, Row, Section, Segmented, useCeeNav } from "./ui";

const WHATSAPP = "9823415625";
const EMAIL = "contact.pranamsoftware@gmail.com";
const wa = (text: string) => `https://wa.me/977${WHATSAPP}?text=${encodeURIComponent(text)}`;
const ico = "h-[18px] w-[18px]";
const ext = <ExternalLink className="h-4 w-4 shrink-0 text-slate-300" />;

export function ContactTab() {
  const navigate = useNavigate();
  return (
    <div className="space-y-8">
      <BackBar title="Help" subtitle="Questions about CEE or the app? Message us." onBack={() => navigate({ to: "/profile" })} />

      <Section title="Contact">
        <List>
          <Row tint="emerald" icon={<MessageCircle className={ico} />} title="WhatsApp" meta={`+977 ${WHATSAPP}`} href={wa("Hello, I need help with CEE preparation")} right={ext} />
          <Row tint="sky" icon={<Phone className={ico} />} title="Talk to a counsellor" meta="CEE and admission guidance" href={wa("Hello, I need CEE counselling")} right={ext} />
          <Row tint="brand" icon={<Mail className={ico} />} title="Email" meta={EMAIL} href={`mailto:${EMAIL}?subject=${encodeURIComponent("CEE Wala Dai support")}`} right={ext} />
        </List>
      </Section>

      <Section title="Study with others">
        <List>
          <Row tint="emerald" icon={<Users className={ico} />} title="CEE study group" meta="Ask to join on WhatsApp" href={wa("Hello, please add me to the CEE study group")} right={ext} />
        </List>
      </Section>
    </div>
  );
}

export function LeadersView() {
  const { back } = useCeeNav();
  const [range, setRange] = useState<"week" | "all">("week");
  return (
    <div className="mx-auto max-w-2xl">
      <BackBar title="Leaderboard" subtitle="1 point for every correct answer in a finished test" onBack={() => back({})} />
      <div className="mb-4 flex justify-center">
        <Segmented value={range} onChange={setRange} options={[{ id: "week", label: "This week" }, { id: "all", label: "All time" }]} />
      </div>
      <Leaderboard key={range} range={range} limit={50} title={range === "week" ? "Weekly Leaders" : "All-time Leaders"} />
    </div>
  );
}
