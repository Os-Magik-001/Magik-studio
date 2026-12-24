import { SegmentedNav } from "@/components/segmented";
import type { T } from "@/lib/i18n";

// The managers' two sides of the Shoots app.
export function ShootsNav({ active, t }: { active: "shoots" | "ratings"; t: T }) {
  return (
    <div className="mb-6">
      <SegmentedNav
        active={active}
        items={[
          { key: "shoots", href: "/shoots", label: t("Shoots", "Tournages") },
          { key: "ratings", href: "/shoots/ratings", label: t("Ratings", "Évaluations") },
        ]}
      />
    </div>
  );
}
