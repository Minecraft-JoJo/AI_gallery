import { Suspense } from "react";
import { SearchView } from "@/components/SearchView";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SearchView />
    </Suspense>
  );
}
