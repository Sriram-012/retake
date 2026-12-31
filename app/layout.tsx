import { GeistSans } from "geist/font/sans";
import "./globals.css";
export const metadata = {
  title: "Retake — Creative workspace",
  description: "One product. Multiple campaigns.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={GeistSans.className}>{children}</body>
    </html>
  );
}
