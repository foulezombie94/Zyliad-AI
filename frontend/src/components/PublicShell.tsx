import { TopBar } from "@/components/TopBar";

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="zy-auth">
      <TopBar />
      {children}
    </div>
  );
}
