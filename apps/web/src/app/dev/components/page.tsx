import type { Metadata } from "next";
import { ComponentGallery } from "./component-gallery";

export const metadata: Metadata = {
  title: "Component gallery",
  robots: { index: false, follow: false },
};

export default function ComponentGalleryPage() {
  return <ComponentGallery />;
}
