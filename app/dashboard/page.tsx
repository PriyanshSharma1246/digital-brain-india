import DashboardLayout from "@/components/dashboard/DashboardLayout";
import WelcomeBanner from "@/components/dashboard/WelcomeBanner";
import QuickStats from "@/components/dashboard/QuickStats";
import ModuleCard from "@/components/dashboard/ModuleCard";

const modules = [
  {
    title: "AI Chat",
    description: "Talk with India Digital Brain",
    icon: "🤖",
    href: "/chat",
  },
  {
    title: "Agriculture",
    description: "Farming, irrigation, crop & weather intelligence",
    icon: "🌾",
    href: "/agriculture",
  },
  {
    title: "Healthcare",
    description: "Diseases, public health, schemes & emergency guidance",
    icon: "🏥",
    href: "/healthcare",
  },
  {
    title: "Education",
    description: "Career guidance, skills, courses & scholarships",
    icon: "📚",
    href: "/education",
  },
  {
    title: "Transport",
    description: "Routes, public transport & road safety",
    icon: "🚦",
    href: "/transport",
  },
  {
    title: "Energy",
    description: "Electricity, renewables, EV & energy schemes",
    icon: "⚡",
    href: "/energy",
  },
  {
    title: "Government",
    description: "Government Services",
    icon: "🏛️",
    href: "/government",
  },
  {
    title: "Finance",
    description: "Financial AI",
    icon: "💰",
    href: "/finance",
  },
  {
    title: "Workflow Builder",
    description: "Visual AI workflow automation",
    icon: "⚙️",
    href: "/workflows/builder",
  },
];

export default function DashboardPage() {
  return (
    <DashboardLayout>
      <WelcomeBanner />
      <QuickStats />

      <h2 className="text-3xl font-bold mb-6">
        AI Modules
      </h2>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {modules.map((module) => (
          <ModuleCard
            key={module.title}
            title={module.title}
            description={module.description}
            icon={module.icon}
            href={module.href}
          />
        ))}
      </div>
    </DashboardLayout>
  );
}