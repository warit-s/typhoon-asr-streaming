import { Legend } from "@/components/molecules/Legend";

/** Colour key for the transcript token highlights. */
export function Footer() {
  return (
    <footer>
      <div className="glass rounded-2xl px-6 py-4">
        <Legend />
      </div>
    </footer>
  );
}
