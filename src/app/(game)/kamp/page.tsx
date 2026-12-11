import { Suspense } from "react";
import { KampRoute } from "@/ui/match/KampRoute";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <KampRoute />
    </Suspense>
  );
}
