import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { CoupleDashboard } from "@/components/couple-dashboard";

export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY) {
    const { userId } = await auth();
    if (!userId) redirect(`/${locale}/sign-in?redirect_url=/${locale}/dashboard`);
  }
  return <CoupleDashboard />;
}
