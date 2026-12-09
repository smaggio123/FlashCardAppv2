"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Top-bar link to the create page, preselecting the folder being viewed.
 * The URL is only known per request, so the prerendered shell shows a plain
 * link until the folder-aware one streams in.
 */
export function CreateSetLink({ className }: { className?: string }) {
  return (
    <Suspense fallback={<CreateLink href="/sets/new" className={className} />}>
      <FolderAwareCreateLink className={className} />
    </Suspense>
  );
}

function CreateLink({ href, className }: { href: string; className?: string }) {
  return (
    <Link href={href} className={cn(buttonVariants(), className)}>
      <Plus aria-hidden /> Create set
    </Link>
  );
}

function FolderAwareCreateLink({ className }: { className?: string }) {
  const folderId = usePathname().match(/^\/library\/folders\/([^/]+)/)?.[1];
  const href = folderId
    ? `/sets/new?${new URLSearchParams({ folder: decodeURIComponent(folderId) })}`
    : "/sets/new";
  return <CreateLink href={href} className={className} />;
}
