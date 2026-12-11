import { connection } from "next/server";
import { Suspense } from "react";

/**
 * Tells Next the page is meant to wait for a request. Without it, a page whose
 * title comes from the database logs an error in development
 * (node_modules/next/dist/docs/messages/blocking-prerender-metadata-dynamic.md).
 */
export function DynamicMarker() {
  return (
    <Suspense fallback={null}>
      <Marker />
    </Suspense>
  );
}

async function Marker() {
  await connection();
  return null;
}
