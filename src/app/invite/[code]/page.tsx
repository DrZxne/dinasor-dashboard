// Styled in Task 11 with the design system.
import InviteForm from "./InviteForm";
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <InviteForm code={code} />;
}
