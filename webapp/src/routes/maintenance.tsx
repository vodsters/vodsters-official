import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/maintenance")({
  component: MaintenancePage,
});

function MaintenancePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-black px-6 text-center text-white">
      <section className="max-w-xl">
        <img
          src="/images/website-logo-mvp.png"
          alt="Vodsters"
          className="mx-auto mb-10 h-12 w-auto"
        />
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          We’ll be back soon
        </h1>
        <p className="mt-4 text-base leading-7 text-white/70">
          Vodsters is temporarily unavailable while we make some improvements.
          Please check back shortly.
        </p>
      </section>
    </main>
  );
}
