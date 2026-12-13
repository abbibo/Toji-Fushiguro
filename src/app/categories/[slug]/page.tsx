import { notFound } from "next/navigation";
import { CategoryDetailView } from "@/components/CategoryDetailView";
import {
  CATEGORY_BY_SLUG,
  PUSHUP_CATEGORIES,
  PushUpCategorySlug,
} from "@/lib/pushup/categories";

export function generateStaticParams() {
  return PUSHUP_CATEGORIES.map((cat) => ({ slug: cat.slug }));
}

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!(slug in CATEGORY_BY_SLUG)) {
    notFound();
  }
  return <CategoryDetailView slug={slug as PushUpCategorySlug} />;
}
