import { MarketingHome } from "@/components/marketing-home";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <MarketingHome locale={locale} />;
}
