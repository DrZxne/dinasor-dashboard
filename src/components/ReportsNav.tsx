import Link from "next/link";
import type { Lang } from "@/lib/i18n";

export const REPORTS = ["overview", "profiles", "audience", "posts", "times", "inbox", "tags"] as const;
export type ReportKey = (typeof REPORTS)[number];
const NAMES: Record<ReportKey, [string, string]> = {
  overview: ["نظرة عامة", "Overview"], profiles: ["أداء الحسابات", "Profile performance"], audience: ["نمو الجمهور", "Audience growth"],
  posts: ["أداء المنشورات", "Post performance"], times: ["أفضل وقت للنشر", "Best times to post"], inbox: ["الرسائل والفريق", "Inbox & team"], tags: ["الوسوم والحملات", "Tags & campaigns"],
};
export const reportName = (k: ReportKey, lang: Lang) => NAMES[k][lang === "ar" ? 0 : 1];

/** Report switcher shared by /overview and /reports (Sprout's report library, as a scrollable tab row). */
export function ReportsNav({ active, lang, period }: { active: ReportKey; lang: Lang; period: number }) {
  return (
    <nav className="rtabs" aria-label={lang === "ar" ? "التقارير" : "Reports"}>
      {REPORTS.map((k) => (
        <Link key={k} scroll={false} href={k === "overview" ? `/overview?p=${period === 90 ? 30 : period}` : `/reports?r=${k}&p=${period}`} aria-current={active === k ? "page" : undefined}>{reportName(k, lang)}</Link>
      ))}
    </nav>
  );
}
