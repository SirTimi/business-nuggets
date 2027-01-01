import LegalPage from "@/components/LegalPage";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("Privacy Policy", "How Business Nuggets collects, uses and protects your personal information.", "/privacy-policy");
export const dynamic = "force-dynamic";
export default function Page() { return <LegalPage slug="privacy-policy" />; }
