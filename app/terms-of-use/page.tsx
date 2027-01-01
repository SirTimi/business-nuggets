import LegalPage from "@/components/LegalPage";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("Terms of Use", "The terms for using Business Nuggets: accounts, membership, payments and acceptable use.", "/terms-of-use");
export const dynamic = "force-dynamic";
export default function Page() { return <LegalPage slug="terms-of-use" />; }
