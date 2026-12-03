import Link from "next/link";
import { FilterMenu } from "./FilterMenu";
import type { Lang } from "@/lib/i18n";

export const REPORTS = ["overview", "profiles", "audience", "posts", "times", "inbox", "tags"] as const;
export type ReportKey = (typeof REPORTS)[number];
const NAMES: Record<ReportKey, [string, string]> = {
  overview: ["نظرة عامة", "Overview"], profiles: ["أداء الحسابات", "Profile performance"], audience: ["نمو الجمهور", "Audience growth"],
  posts: ["أداء المنشورات", "Post performance"], times: ["أفضل وقت للنشر", "Best times to post"], inbox: ["الرسائل والفريق", "Inbox & team"], tags: ["الوسوم والحملات", "Tags & campaigns"],
};
export const reportName = (k: ReportKey, lang: Lang) => NAMES[k][lang === "ar" ? 0 : 1];

/** Report switcher shared by /overview and /reports: a tab row on wide screens, our own dropdown on phones. */
export function ReportsNav({ active, lang, qs }: { active: ReportKey; lang: Lang; qs: string }) {
  return (
    <nav className="rtabs" aria-label={lang === "ar" ? "التقارير" : "Reports"}>
      <FilterMenu label={lang === "ar" ? "التقرير" : "Report"} summary={reportName(active, lang)}>
        {REPORTS.map((k) => (
          <Link key={k} scroll={false} href={k === "overview" ? `/overview?${qs}` : `/reports?r=${k}&${qs}`} aria-current={active === k ? "page" : undefined}>{reportName(k, lang)}</Link>
        ))}
      </FilterMenu>
    </nav>
  );
}
