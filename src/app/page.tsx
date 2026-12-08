"use client";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

// Placeholder home page. Confirms shadcn/ui is wired up (plan step 0.2).
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">Flashcards</h1>
      <Button
        onClick={() =>
          toast.add({
            title: "shadcn/ui works",
            description: "Button and toast are wired up.",
          })
        }
      >
        Test button
      </Button>
    </main>
  );
}
