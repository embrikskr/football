import { Suspense } from "react";
import { MatchScreen } from "@/ui/match/MatchScreen";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MatchScreen />
    </Suspense>
  );
}
