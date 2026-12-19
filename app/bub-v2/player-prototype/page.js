import { notFound } from "next/navigation";
import BubV2PlayerPrototype from "@/components/BubV2PlayerPrototype";
import "./prototype.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "VOW · Player journey prototype", robots: { index: false, follow: false } };

export default function Page() {
  if (process.env.NODE_ENV === "production" && process.env.VOW_PLAYER_PROTOTYPE !== "1") notFound();
  return <BubV2PlayerPrototype />;
}
