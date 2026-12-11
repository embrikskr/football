import { TopNav } from "@/ui/hub/TopNav";

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <TopNav />
      {children}
    </div>
  );
}
