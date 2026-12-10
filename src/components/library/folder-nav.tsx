"use client";

import { Folder, Layers } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { FolderActions } from "./folder-dialogs";

export type FolderNavItem = {
  id: string;
  name: string;
  isDefault: boolean;
  sets: { id: string; title: string }[];
};

/**
 * The sidebar's "All" link and one link per folder, with the current one
 * highlighted. Each folder has its "…" menu to the right of its set count.
 */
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
        // Keeps the counts in line with the rows that have a menu.
        menu={<span aria-hidden className="size-7 shrink-0" />}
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
            count={folder.sets.length}
            menu={
              <FolderActions
                folder={folder}
                otherFolders={folders.filter((other) => other.id !== folder.id)}
                label={`Folder options for ${folder.name}`}
                size="icon-sm"
                // Deleting another folder shouldn't move you off this page.
                leaveOnDelete={pathname === href}
              />
            }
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
  menu,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
  menu: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-md pr-1",
        active
          ? "bg-accent font-medium text-accent-foreground"
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm [&_svg]:size-4 [&_svg]:shrink-0"
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {count}
        </span>
      </Link>
      {menu}
    </div>
  );
}
