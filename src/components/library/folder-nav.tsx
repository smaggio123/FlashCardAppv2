"use client";

import { Folder, Layers } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type FolderNavItem = { id: string; name: string; setCount: number };

/** The sidebar's "All" link and one link per folder, with the current one highlighted. */
export function FolderNav({
  folders,
  totalSets,
}: {
  folders: FolderNavItem[];
  totalSets: number;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Folders" className="grid grid-cols-1 gap-0.5">
      <NavLink
        href="/library"
        active={pathname === "/library"}
        icon={<Layers aria-hidden />}
        label="All"
        count={totalSets}
      />
      {folders.map((folder) => {
        const href = `/library/folders/${folder.id}`;
        return (
          <NavLink
            key={folder.id}
            href={href}
            active={pathname === href}
            icon={<Folder aria-hidden />}
            label={folder.name}
            count={folder.setCount}
          />
        );
      })}
    </nav>
  );
}

function NavLink({
  href,
  active,
  icon,
  label,
  count,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm [&_svg]:size-4 [&_svg]:shrink-0",
        active
          ? "bg-accent font-medium text-accent-foreground"
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {count}
      </span>
    </Link>
  );
}
