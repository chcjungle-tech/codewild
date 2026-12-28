import { notFound } from "next/navigation";
import BubV2ForestPrototype from "@/components/BubV2ForestPrototype";
import "./forest.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "VOW · Forest journey prototype", robots: { index: false, follow: false } };

export default function Page() {
  if (process.env.NODE_ENV === "production" && process.env.VOW_PLAYER_PROTOTYPE !== "1") notFound();
  return <BubV2ForestPrototype />;
}
