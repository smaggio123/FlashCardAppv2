import { Plus } from "lucide-react";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { NewFolderButton } from "@/components/library/folder-dialogs";
import { FolderNav } from "@/components/library/folder-nav";
import {
  LibrarySearchInput,
  LibrarySearchProvider,
} from "@/components/library/library-search";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { listFolders } from "@/lib/db/folders";

// Library shell from the wireframe: folder sidebar on the left, search and
// "Create" in a top bar, and the page's set list in the main area. The frame
// is static; only the parts that need the signed-in user stream in.
export default function LibraryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1">
      <aside className="flex w-60 shrink-0 flex-col gap-4 border-r bg-muted/30 p-3">
        <p className="px-2 pt-1 text-lg font-semibold">Flashcards</p>
        <Suspense fallback={<SidebarSkeleton />}>
          <Sidebar />
        </Suspense>
      </aside>

      <LibrarySearchProvider>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-3 border-b px-6 py-3">
            <LibrarySearchInput />
            {/* The create-set page arrives in step 4.1. */}
            <Button className="ml-auto" disabled>
              <Plus aria-hidden /> Create set
            </Button>
          </header>
          <main className="flex-1 p-6">{children}</main>
        </div>
      </LibrarySearchProvider>
    </div>
  );
}

async function Sidebar() {
  const user = await requireUser("/library");
  const folders = await listFolders(user.id);
  const items = folders.map((folder) => ({
    id: folder.id,
    name: folder.name,
    setCount: folder._count.sets,
  }));
  const totalSets = items.reduce((sum, folder) => sum + folder.setCount, 0);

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
        <p className="min-w-0 flex-1 px-2 text-sm">
          <span className="block text-xs text-muted-foreground">
            Signed in as
          </span>
          <span className="block truncate font-medium">
            {user.name ?? user.email}
          </span>
        </p>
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
