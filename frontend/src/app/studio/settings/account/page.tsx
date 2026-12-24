import { redirect } from "next/navigation";

export default function SettingsAccountPage() {
  redirect("/studio?settings=account");
}
