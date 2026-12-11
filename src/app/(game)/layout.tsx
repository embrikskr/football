import { GameShell } from "@/ui/shell/GameShell";

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return <GameShell>{children}</GameShell>;
}
