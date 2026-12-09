import type { Metadata } from "next";
import { EdgeTemplate } from "@/components/templates/EdgeTemplate";

export const metadata: Metadata = {
  title: "33M Thai + English ASR — Side demo",
  description:
    "A 33M-parameter Thai + English speech recognition model that runs on a CPU and can be steered with a keyword list at decode time. Research preview.",
};

export default function EdgePage() {
  return <EdgeTemplate />;
}
