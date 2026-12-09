"use client";

// Only shown when the root layout itself fails, so it brings its own page
// and can't rely on the app's styles or components.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          maxWidth: "28rem",
          margin: "4rem auto",
          padding: "0 1rem",
          textAlign: "center",
        }}
      >
        <h1>Something went wrong</h1>
        <p>The app could not be loaded. Check your connection and try again.</p>
        <button onClick={() => retry()}>Try again</button>
      </body>
    </html>
  );
}
