import { redirect } from "next/navigation";

export default function SettingsLanguagePage() {
  redirect("/studio?settings=language");
}
