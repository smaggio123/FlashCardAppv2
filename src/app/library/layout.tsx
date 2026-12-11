import Link from "next/link";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { CreateSetLink } from "@/components/library/create-set-link";
import { ThemeSwitch } from "@/components/theme";
import { NewFolderButton } from "@/components/library/folder-dialogs";
import { FolderNav } from "@/components/library/folder-nav";
import {
  LibraryShell,
  SidebarToggle,
} from "@/components/library/library-shell";
import {
  LibrarySearchInput,
  LibrarySearchProvider,
} from "@/components/library/library-search";
import { requireUser } from "@/lib/auth/session";
import { listFolders } from "@/lib/db/folders";

// Library shell from the wireframe: folder sidebar on the left (a drawer on
// small screens), search and "Create" in a top bar, and the page's set list
// in the main area. The frame is static; only the parts that need the
// signed-in user stream in.
export default function LibraryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <LibraryShell
      sidebar={
        <Suspense fallback={<SidebarSkeleton />}>
          <Sidebar />
        </Suspense>
      }
    >
      <LibrarySearchProvider>
        <header className="flex items-center gap-2 border-b px-4 py-3 sm:gap-3 sm:px-6">
          <SidebarToggle />
          <LibrarySearchInput />
          <CreateSetLink className="ml-auto shrink-0" />
          <ThemeSwitch className="shrink-0" />
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </LibrarySearchProvider>
    </LibraryShell>
  );
}

async function Sidebar() {
  const user = await requireUser("/library");
  const folders = await listFolders(user.id);
  const items = folders.map((folder) => ({
    id: folder.id,
    name: folder.name,
    sets: folder.sets,
    isDefault: folder.isDefault,
  }));
  const totalSets = items.reduce((sum, folder) => sum + folder.sets.length, 0);

  return (
    <>
      <div className="flex-1">
        <FolderNav folders={items} totalSets={totalSets} />
        {items.length === 0 ? (
          <p className="px-2 pt-2 text-sm text-muted-foreground">
            No folders yet.
          </p>
        ) : null}
      </div>
      <NewFolderButton />
      <div className="flex items-center gap-2 border-t pt-3">
        <Link
          href="/account"
          title="Account settings"
          className="min-w-0 flex-1 rounded-md px-2 py-1 text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="block text-xs text-muted-foreground">
            Signed in as
          </span>
          <span className="block truncate font-medium">
            {user.name ?? user.email}
          </span>
        </Link>
        <LogoutButton />
      </div>
    </>
  );
}

function SidebarSkeleton() {
  return (
    <div className="grid flex-1 content-start gap-1" aria-hidden>
      {[0, 1, 2].map((row) => (
        <div key={row} className="h-8 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}
