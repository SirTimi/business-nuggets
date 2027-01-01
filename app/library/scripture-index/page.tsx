import { redirect } from "next/navigation";

export const metadata = { title: "Scripture Index" };

export default function ScriptureIndexPage() {
  redirect("/library?tab=Scripture+Matrix");
}