import { preload } from "react-dom";

import { Stage } from "@/components/site/stage";
import { StructuredData } from "@/components/site/structured-data";

export default function Home() {
  preload("/video/bg1.webp", { as: "image", fetchPriority: "high" });
  return (
    <>
      <StructuredData />
      <Stage />
    </>
  );
}
