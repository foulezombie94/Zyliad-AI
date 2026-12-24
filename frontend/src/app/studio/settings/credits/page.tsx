import { redirect } from "next/navigation";

export default function SettingsCreditsPage() {
  redirect("/studio?settings=credits");
}
